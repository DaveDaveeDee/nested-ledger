import { describe, it, expect, beforeEach, beforeAll, afterAll } from 'vitest'
import prisma from '../config/prisma'
import { clearDatabase, startTestServer, stopTestServer } from './helpers/test-setup'

let baseUrl: string

beforeAll(async () => {
    baseUrl = await startTestServer()
})

beforeEach(async () => {
    await clearDatabase()
})

afterAll(async () => {
    await clearDatabase()
    await prisma.$disconnect()
    await stopTestServer()
})

describe('Ledger Entry API', () => {

    describe('POST /api/accounts/:id/entries', () => {
        it('should create valid positive and negative entries on a leaf account', async () => {
            const account = await prisma.account.create({
                data: {
                    code: '1000',
                    name: 'Cash',
                },
            })

            const posRes = await fetch(`${baseUrl}/api/accounts/${account.id}/entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: 5000,
                    description: 'Initial deposit',
                }),
            })
            const posJson = await posRes.json()
            expect(posRes.status).toBe(201)
            expect(posJson.status).toBe('success')
            expect(posJson.data.amount).toBe(5000)
            expect(posJson.data.description).toBe('Initial deposit')
            expect(posJson.data.accountId).toBe(account.id)
            expect(posJson.data.id).toBeDefined()

            const negRes = await fetch(`${baseUrl}/api/accounts/${account.id}/entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: -1500,
                    description: 'Office supplies expense',
                }),
            })
            const negJson = await negRes.json()
            expect(negRes.status).toBe(201)
            expect(negJson.status).toBe('success')
            expect(negJson.data.amount).toBe(-1500)
            expect(negJson.data.description).toBe('Office supplies expense')
            expect(negJson.data.accountId).toBe(account.id)
        })

        it('should reject amount: 0 or decimal amounts with 400', async () => {
            const account = await prisma.account.create({
                data: {
                    code: '1000',
                    name: 'Cash',
                },
            })

            const zeroRes = await fetch(`${baseUrl}/api/accounts/${account.id}/entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: 0,
                    description: 'Zero amount entry',
                }),
            })
            const zeroJson = await zeroRes.json()
            expect(zeroRes.status).toBe(400)
            expect(zeroJson.status).toBe('error')

            const decimalRes = await fetch(`${baseUrl}/api/accounts/${account.id}/entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: 12.34,
                    description: 'Decimal amount entry',
                }),
            })
            const decimalJson = await decimalRes.json()
            expect(decimalRes.status).toBe(400)
            expect(decimalJson.status).toBe('error')
        })

        it('should reject missing or empty description with 400', async () => {
            const account = await prisma.account.create({
                data: {
                    code: '1000',
                    name: 'Cash',
                },
            })

            const emptyDescRes = await fetch(`${baseUrl}/api/accounts/${account.id}/entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: 100,
                    description: '   ',
                }),
            })
            const emptyDescJson = await emptyDescRes.json()
            expect(emptyDescRes.status).toBe(400)
            expect(emptyDescJson.status).toBe('error')

            const missingDescRes = await fetch(`${baseUrl}/api/accounts/${account.id}/entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: 100,
                }),
            })
            const missingDescJson = await missingDescRes.json()
            expect(missingDescRes.status).toBe(400)
            expect(missingDescJson.status).toBe('error')
        })

        it('should reject entries on a non-existent account with 404', async () => {
            const res = await fetch(`${baseUrl}/api/accounts/non-existent-id/entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: 100,
                    description: 'Valid description',
                }),
            })
            const json = await res.json()
            expect(res.status).toBe(404)
            expect(json.status).toBe('error')
            expect(json.message).toContain('Account with ID')
        })

        it('should reject entries on a parent account that has child accounts with 400', async () => {
            const parent = await prisma.account.create({
                data: {
                    code: '1000',
                    name: 'Assets',
                },
            })

            await prisma.account.create({
                data: {
                    code: '1100',
                    name: 'Cash',
                    parentId: parent.id,
                },
            })

            const res = await fetch(`${baseUrl}/api/accounts/${parent.id}/entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: 100,
                    description: 'Attempt on parent account',
                }),
            })
            const json = await res.json()
            expect(res.status).toBe(400)
            expect(json.status).toBe('error')
            expect(json.message).toContain('child accounts')
        })

        it('should reject new ledger entries on an archived account with 400', async () => {
            const account = await prisma.account.create({
                data: {
                    code: '1000',
                    name: 'Old Equipment',
                    archivedAt: new Date(),
                },
            })

            const res = await fetch(`${baseUrl}/api/accounts/${account.id}/entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: 500,
                    description: 'Entry on archived account',
                }),
            })
            const json = await res.json()

            expect(res.status).toBe(400)
            expect(json.status).toBe('error')
            expect(json.message).toContain('archived')
        })

        it('should accept new ledger entries after restoring an archived account', async () => {
            const account = await prisma.account.create({
                data: {
                    code: '1000',
                    name: 'Reactivated Account',
                    archivedAt: new Date(),
                },
            })

            // Restore account
            const restoreRes = await fetch(`${baseUrl}/api/accounts/${account.id}/restore`, {
                method: 'POST',
            })
            expect(restoreRes.status).toBe(200)

            // Post entry
            const res = await fetch(`${baseUrl}/api/accounts/${account.id}/entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: 2500,
                    description: 'Entry after restoration',
                }),
            })
            const json = await res.json()

            expect(res.status).toBe(201)
            expect(json.status).toBe('success')
            expect(json.data.amount).toBe(2500)
        })
    })

    describe('GET /api/accounts/:id/entries', () => {
        it('should return 200 with entries in chronological order', async () => {
            const account = await prisma.account.create({
                data: {
                    code: '1000',
                    name: 'Cash',
                },
            })

            const entry1 = await prisma.ledgerEntry.create({
                data: {
                    accountId: account.id,
                    amount: 1000,
                    description: 'First entry',
                    createdAt: new Date('2026-01-01T10:00:00Z'),
                },
            })

            const entry2 = await prisma.ledgerEntry.create({
                data: {
                    accountId: account.id,
                    amount: -200,
                    description: 'Second entry',
                    createdAt: new Date('2026-01-02T10:00:00Z'),
                },
            })

            const res = await fetch(`${baseUrl}/api/accounts/${account.id}/entries`)
            const json = await res.json()

            expect(res.status).toBe(200)
            expect(json.status).toBe('success')
            expect(json.data).toHaveLength(2)
            expect(json.data[0].id).toBe(entry1.id)
            expect(json.data[1].id).toBe(entry2.id)
            expect(json.data[0].amount).toBe(1000)
            expect(json.data[1].amount).toBe(-200)
        })

        it('should return entries from all descendant accounts with account details in chronological order', async () => {
            const parent = await prisma.account.create({
                data: {
                    code: '1000',
                    name: 'Assets',
                },
            })

            const child = await prisma.account.create({
                data: {
                    code: '1100',
                    name: 'Current assets',
                    parentId: parent.id,
                },
            })

            const grandchild = await prisma.account.create({
                data: {
                    code: '1110',
                    name: 'Cash',
                    parentId: child.id,
                },
            })

            const anotherChild = await prisma.account.create({
                data: {
                    code: '1200',
                    name: 'Receivables',
                    parentId: parent.id,
                },
            })

            const entry1 = await prisma.ledgerEntry.create({
                data: {
                    accountId: grandchild.id,
                    amount: 1000,
                    description: 'Cash deposit',
                    createdAt: new Date('2026-01-01T10:00:00Z'),
                },
            })

            const entry2 = await prisma.ledgerEntry.create({
                data: {
                    accountId: anotherChild.id,
                    amount: -200,
                    description: 'Customer payment',
                    createdAt: new Date('2026-01-02T10:00:00Z'),
                },
            })

            const res = await fetch(`${baseUrl}/api/accounts/${parent.id}/entries`)
            const json = await res.json()

            expect(res.status).toBe(200)
            expect(json.status).toBe('success')
            expect(json.data).toHaveLength(2)

            expect(json.data[0].id).toBe(entry1.id)
            expect(json.data[1].id).toBe(entry2.id)

            expect(json.data[0].account).toMatchObject({
                id: grandchild.id,
                code: '1110',
                name: 'Cash',
            })

            expect(json.data[1].account).toMatchObject({
                id: anotherChild.id,
                code: '1200',
                name: 'Receivables',
            })
        })

        it('should preserve and display historical entries for archived accounts and their parent aggregation', async () => {
            const parent = await prisma.account.create({
                data: {
                    code: '1000',
                    name: 'Assets',
                },
            })

            const child = await prisma.account.create({
                data: {
                    code: '1100',
                    name: 'Archived Branch',
                    parentId: parent.id,
                    archivedAt: new Date(),
                },
            })

            const entry = await prisma.ledgerEntry.create({
                data: {
                    accountId: child.id,
                    amount: 8000,
                    description: 'Historical equipment purchase',
                },
            })

            // Query child entries directly
            const childEntriesRes = await fetch(`${baseUrl}/api/accounts/${child.id}/entries`)
            const childJson = await childEntriesRes.json()
            expect(childEntriesRes.status).toBe(200)
            expect(childJson.data).toHaveLength(1)
            expect(childJson.data[0].id).toBe(entry.id)

            // Query parent entries
            const parentEntriesRes = await fetch(`${baseUrl}/api/accounts/${parent.id}/entries`)
            const parentJson = await parentEntriesRes.json()
            expect(parentEntriesRes.status).toBe(200)
            expect(parentJson.data).toHaveLength(1)
            expect(parentJson.data[0].id).toBe(entry.id)
            expect(parentJson.data[0].account.id).toBe(child.id)
        })

        it('should dynamically update parent transaction histories when an account is moved', async () => {
            const parentA = await prisma.account.create({
                data: { code: '1000', name: 'Division A' },
            })
            const parentB = await prisma.account.create({
                data: { code: '2000', name: 'Division B' },
            })
            const child = await prisma.account.create({
                data: { code: '1100', name: 'Operations Cash', parentId: parentA.id },
            })

            await prisma.ledgerEntry.create({
                data: {
                    accountId: child.id,
                    amount: 5000,
                    description: 'Operations float',
                },
            })

            // Initially parent A has 1 entry, parent B has 0 entries
            const aBefore = await (await fetch(`${baseUrl}/api/accounts/${parentA.id}/entries`)).json()
            const bBefore = await (await fetch(`${baseUrl}/api/accounts/${parentB.id}/entries`)).json()
            expect(aBefore.data).toHaveLength(1)
            expect(bBefore.data).toHaveLength(0)

            // Move child from parent A to parent B
            const moveRes = await fetch(`${baseUrl}/api/accounts/${child.id}/move`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ parentId: parentB.id }),
            })
            expect(moveRes.status).toBe(200)

            // Now parent A has 0 entries, parent B has 1 entry
            const aAfter = await (await fetch(`${baseUrl}/api/accounts/${parentA.id}/entries`)).json()
            const bAfter = await (await fetch(`${baseUrl}/api/accounts/${parentB.id}/entries`)).json()
            expect(aAfter.data).toHaveLength(0)
            expect(bAfter.data).toHaveLength(1)
            expect(bAfter.data[0].account.id).toBe(child.id)
        })

        it('should return 404 when retrieving entries for non-existent account', async () => {
            const res = await fetch(`${baseUrl}/api/accounts/non-existent-id/entries`)
            const json = await res.json()

            expect(res.status).toBe(404)
            expect(json.status).toBe('error')
            expect(json.message).toContain('Account with ID')
        })
    })
})
