import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import app from '../app'
import prisma from '../config/prisma'
import { Server } from 'http'

let server: Server
let baseUrl: string

const clearDatabase = async () => {
    await prisma.ledgerEntry.deleteMany()
    await prisma.account.updateMany({ data: { parentId: null } })
    await prisma.account.deleteMany()
}

beforeEach(async () => {
    await clearDatabase()
})

afterAll(async () => {
    await clearDatabase()
    await prisma.$disconnect()
    if (server) {
        await new Promise((resolve) => server.close(resolve))
    }
})

describe('Ledger Entry API', () => {
    beforeEach(async () => {
        if (!server) {
            await new Promise<void>((resolve) => {
                server = app.listen(0, () => {
                    const address = server.address()
                    if (address && typeof address === 'object') {
                        baseUrl = `http://localhost:${address.port}`
                    }
                    resolve()
                })
            })
        }
    })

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

        it('should return 404 when retrieving entries for non-existent account', async () => {
            const res = await fetch(`${baseUrl}/api/accounts/non-existent-id/entries`)
            const json = await res.json()

            expect(res.status).toBe(404)
            expect(json.status).toBe('error')
            expect(json.message).toContain('Account with ID')
        })
    })
})
