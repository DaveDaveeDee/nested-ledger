import { describe, it, expect, beforeEach, beforeAll, afterAll } from 'vitest'
import prisma from '../config/prisma'
import { getAccountBalance, calculateAllAccountBalances } from '../services/balance.service'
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

describe('Balance Aggregation', () => {

    describe('Service calculations', () => {
        it('should return balance 0 for an account with no entries and no children', async () => {
            const account = await prisma.account.create({
                data: { code: '1000', name: 'Assets' },
            })

            const balance = await getAccountBalance(account.id)
            expect(balance).toBe(0)

            const allBalances = await calculateAllAccountBalances()
            expect(allBalances.get(account.id)).toBe(0)
        })

        it('should return exact net sum for a leaf account with positive and negative ledger entries', async () => {
            const account = await prisma.account.create({
                data: { code: '1910', name: 'Bank' },
            })

            await prisma.ledgerEntry.createMany({
                data: [
                    { accountId: account.id, amount: 100000, description: 'Customer payment' }, // +1000.00
                    { accountId: account.id, amount: -25050, description: 'Supplier invoice' },  // -250.50
                    { accountId: account.id, amount: -4950, description: 'Bank fee' },          // -49.50
                ],
            })

            const balance = await getAccountBalance(account.id)
            expect(balance).toBe(70000) // 100000 - 25050 - 4950 = 70000 öre (700.00 kr)
        })

        it('should throw NotFoundError for non-existent account ID in getAccountBalance', async () => {
            await expect(getAccountBalance('non-existent-id')).rejects.toThrow(
                "Account with ID 'non-existent-id' not found"
            )
        })
    })

    describe('API endpoints integration', () => {
        it('should return balance: 0 when creating a new account via POST /api/accounts', async () => {
            const res = await fetch(`${baseUrl}/api/accounts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    code: '1000',
                    name: 'Assets',
                }),
            })

            const json = await res.json()
            expect(res.status).toBe(201)
            expect(json.status).toBe('success')
            expect(json.data.balance).toBe(0)
        })

        it('should aggregate all child balances accurately on a parent account with multiple leaf children', async () => {
            // Parent: 1000 Assets
            const parent = await prisma.account.create({
                data: { code: '1000', name: 'Assets' },
            })

            // Child 1: 1910 Bank (Leaf)
            const bank = await prisma.account.create({
                data: { code: '1910', name: 'Bank', parentId: parent.id },
            })
            // Child 2: 1920 Cash (Leaf)
            const cash = await prisma.account.create({
                data: { code: '1920', name: 'Cash', parentId: parent.id },
            })

            // Entries on Bank
            await prisma.ledgerEntry.createMany({
                data: [
                    { accountId: bank.id, amount: 50000, description: 'Bank deposit' },
                    { accountId: bank.id, amount: -12000, description: 'Bank withdrawal' },
                ],
            })

            // Entries on Cash
            await prisma.ledgerEntry.createMany({
                data: [
                    { accountId: cash.id, amount: 8500, description: 'Cash sale' },
                    { accountId: cash.id, amount: -1500, description: 'Cash expense' },
                ],
            })

            // Test GET /api/accounts/:id for Parent
            const parentRes = await fetch(`${baseUrl}/api/accounts/${parent.id}`)
            const parentJson = await parentRes.json()

            expect(parentRes.status).toBe(200)
            expect(parentJson.status).toBe('success')
            expect(parentJson.data.id).toBe(parent.id)
            expect(parentJson.data.balance).toBe(45000) // (50000 - 12000) + (8500 - 1500) = 38000 + 7000 = 45000

            // Check children array in GET /api/accounts/:id
            const bankChild = parentJson.data.children.find((c: any) => c.id === bank.id)
            const cashChild = parentJson.data.children.find((c: any) => c.id === cash.id)
            expect(bankChild.balance).toBe(38000)
            expect(cashChild.balance).toBe(7000)

            // Test GET /api/accounts/:id for Bank
            const bankRes = await fetch(`${baseUrl}/api/accounts/${bank.id}`)
            const bankJson = await bankRes.json()
            expect(bankRes.status).toBe(200)
            expect(bankJson.data.balance).toBe(38000)

            // Test GET /api/accounts (all accounts list)
            const allRes = await fetch(`${baseUrl}/api/accounts`)
            const allJson = await allRes.json()
            expect(allRes.status).toBe(200)
            expect(allJson.data).toHaveLength(3)

            const parentInList = allJson.data.find((a: any) => a.id === parent.id)
            const bankInList = allJson.data.find((a: any) => a.id === bank.id)
            const cashInList = allJson.data.find((a: any) => a.id === cash.id)

            expect(parentInList.balance).toBe(45000)
            expect(bankInList.balance).toBe(38000)
            expect(cashInList.balance).toBe(7000)
        })

        it('should aggregate descendant entries up through every level of a deep hierarchy (4 levels)', async () => {
            // Level 1 (Root): 1000 Total Assets
            const root = await prisma.account.create({
                data: { code: '1000', name: 'Total Assets' },
            })

            // Level 2 (Child): 1100 Current Assets
            const child = await prisma.account.create({
                data: { code: '1100', name: 'Current Assets', parentId: root.id },
            })

            // Level 3 (Grandchild): 1110 Liquid Assets
            const grandchild = await prisma.account.create({
                data: { code: '1110', name: 'Liquid Assets', parentId: child.id },
            })

            // Level 4 (Great-grandchild A - Leaf): 1111 Checking Account
            const leafA = await prisma.account.create({
                data: { code: '1111', name: 'Checking Account', parentId: grandchild.id },
            })

            // Level 4 (Great-grandchild B - Leaf): 1112 Savings Account
            const leafB = await prisma.account.create({
                data: { code: '1112', name: 'Savings Account', parentId: grandchild.id },
            })

            // Post entries to Leaf A
            await prisma.ledgerEntry.createMany({
                data: [
                    { accountId: leafA.id, amount: 200000, description: 'Deposit' },
                    { accountId: leafA.id, amount: -50000, description: 'Payment' },
                ],
            }) // Leaf A total = 150000

            // Post entries to Leaf B
            await prisma.ledgerEntry.createMany({
                data: [
                    { accountId: leafB.id, amount: 300000, description: 'Interest' },
                ],
            }) // Leaf B total = 300000

            // Grandchild total = 150000 + 300000 = 450000
            // Child total = 450000
            // Root total = 450000

            // Verify Root via GET /api/accounts/:id
            const rootRes = await fetch(`${baseUrl}/api/accounts/${root.id}`)
            const rootJson = await rootRes.json()
            expect(rootRes.status).toBe(200)
            expect(rootJson.data.balance).toBe(450000)
            expect(rootJson.data.children[0].balance).toBe(450000)

            // Verify Child via GET /api/accounts/:id
            const childRes = await fetch(`${baseUrl}/api/accounts/${child.id}`)
            const childJson = await childRes.json()
            expect(childRes.status).toBe(200)
            expect(childJson.data.balance).toBe(450000)
            expect(childJson.data.children[0].balance).toBe(450000)

            // Verify Grandchild via GET /api/accounts/:id
            const grandchildRes = await fetch(`${baseUrl}/api/accounts/${grandchild.id}`)
            const grandchildJson = await grandchildRes.json()
            expect(grandchildRes.status).toBe(200)
            expect(grandchildJson.data.balance).toBe(450000)
            expect(grandchildJson.data.children).toHaveLength(2)

            const childA = grandchildJson.data.children.find((c: any) => c.id === leafA.id)
            const childB = grandchildJson.data.children.find((c: any) => c.id === leafB.id)
            expect(childA.balance).toBe(150000)
            expect(childB.balance).toBe(300000)

            // Verify GET /api/accounts list
            const allRes = await fetch(`${baseUrl}/api/accounts`)
            const allJson = await allRes.json()
            expect(allRes.status).toBe(200)
            expect(allJson.data).toHaveLength(5)

            const mapByCode = new Map(allJson.data.map((a: any) => [a.code, a.balance]))
            expect(mapByCode.get('1000')).toBe(450000)
            expect(mapByCode.get('1100')).toBe(450000)
            expect(mapByCode.get('1110')).toBe(450000)
            expect(mapByCode.get('1111')).toBe(150000)
            expect(mapByCode.get('1112')).toBe(300000)
        })

        it('should continue to aggregate balances from archived accounts into parent accounts', async () => {
            const parent = await prisma.account.create({
                data: { code: '1000', name: 'Assets' },
            })
            const archivedChild = await prisma.account.create({
                data: { code: '1100', name: 'Archived Branch', parentId: parent.id, archivedAt: new Date() },
            })
            const activeChild = await prisma.account.create({
                data: { code: '1200', name: 'Active Branch', parentId: parent.id },
            })

            await prisma.ledgerEntry.create({
                data: { accountId: archivedChild.id, amount: 25000, description: 'Past revenue' },
            })
            await prisma.ledgerEntry.create({
                data: { accountId: activeChild.id, amount: 15000, description: 'Current revenue' },
            })

            const parentRes = await fetch(`${baseUrl}/api/accounts/${parent.id}`)
            const parentJson = await parentRes.json()

            expect(parentRes.status).toBe(200)
            expect(parentJson.data.balance).toBe(40000) // 25000 + 15000
        })

        it('should recalculate parent balances dynamically when an account is moved', async () => {
            const parentA = await prisma.account.create({
                data: { code: '1000', name: 'Division A' },
            })
            const parentB = await prisma.account.create({
                data: { code: '1200', name: 'Division B' },
            })
            const child = await prisma.account.create({
                data: { code: '1100', name: 'Projects', parentId: parentA.id },
            })

            await prisma.ledgerEntry.create({
                data: { accountId: child.id, amount: 90000, description: 'Project funding' },
            })

            // Initial balances
            const resA1 = await (await fetch(`${baseUrl}/api/accounts/${parentA.id}`)).json()
            const resB1 = await (await fetch(`${baseUrl}/api/accounts/${parentB.id}`)).json()
            expect(resA1.data.balance).toBe(90000)
            expect(resB1.data.balance).toBe(0)

            // Move child from parent A to parent B
            await fetch(`${baseUrl}/api/accounts/${child.id}/move`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ parentId: parentB.id }),
            })

            // Updated balances
            const resA2 = await (await fetch(`${baseUrl}/api/accounts/${parentA.id}`)).json()
            const resB2 = await (await fetch(`${baseUrl}/api/accounts/${parentB.id}`)).json()
            expect(resA2.data.balance).toBe(0)
            expect(resB2.data.balance).toBe(90000)
        })
    })
})
