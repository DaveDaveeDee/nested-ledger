import { describe, it, expect, beforeEach, beforeAll, afterAll } from 'vitest'
import prisma from '../config/prisma'
import { clearDatabase, startTestServer, stopTestServer } from './helpers/test-setup'
import { getAccountBalance } from '../services/balance.service'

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

describe('Double-Entry Bookkeeping - Journal Entries API', () => {

    describe('POST /api/journal-entries', () => {
        it('should create a successful balanced journal entry with two lines', async () => {
            const bank = await prisma.account.create({
                data: { code: '1910', name: 'Bank' },
            })
            const revenue = await prisma.account.create({
                data: { code: '3000', name: 'Sales Revenue' },
            })

            const res = await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Customer payment for consulting services',
                    transactionDate: '2026-12-01',
                    lines: [
                        { accountId: bank.id, amount: 50000, type: 'DEBIT' }, // 500.00 SEK
                        { accountId: revenue.id, amount: 50000, type: 'CREDIT' }, // 500.00 SEK
                    ],
                }),
            })

            const json = await res.json()
            expect(res.status).toBe(201)
            expect(json.status).toBe('success')
            expect(json.data.description).toBe('Customer payment for consulting services')
            expect(json.data.lines).toHaveLength(2)

            const debitLine = json.data.lines.find((l: any) => l.type === 'DEBIT')
            const creditLine = json.data.lines.find((l: any) => l.type === 'CREDIT')

            expect(debitLine.amount).toBe(50000)
            expect(debitLine.accountId).toBe(bank.id)
            expect(debitLine.account.code).toBe('1910')

            expect(creditLine.amount).toBe(50000)
            expect(creditLine.accountId).toBe(revenue.id)
            expect(creditLine.account.code).toBe('3000')

            // Verify balances
            const bankBal = await getAccountBalance(bank.id)
            const revBal = await getAccountBalance(revenue.id)
            expect(bankBal).toBe(50000) // Asset normal debit: +500.00 SEK
            expect(revBal).toBe(50000) // Revenue normal credit: +500.00 SEK
        })

        it('should create a multi-line balanced journal entry (compound transaction)', async () => {
            const bank = await prisma.account.create({
                data: { code: '1910', name: 'Bank' },
            })
            const supplies = await prisma.account.create({
                data: { code: '5410', name: 'Office Supplies' },
            })
            const coffee = await prisma.account.create({
                data: { code: '5420', name: 'Coffee & Refreshments' },
            })

            const res = await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Office expenses',
                    lines: [
                        { accountId: supplies.id, amount: 30000, type: 'DEBIT' },
                        { accountId: coffee.id, amount: 20000, type: 'DEBIT' },
                        { accountId: bank.id, amount: 50000, type: 'CREDIT' },
                    ],
                }),
            })

            const json = await res.json()
            expect(res.status).toBe(201)
            expect(json.status).toBe('success')
            expect(json.data.lines).toHaveLength(3)

            expect(await getAccountBalance(supplies.id)).toBe(30000)
            expect(await getAccountBalance(coffee.id)).toBe(20000)
            expect(await getAccountBalance(bank.id)).toBe(-50000)
        })

        it('should reject unbalanced entries with 400', async () => {
            const bank = await prisma.account.create({
                data: { code: '1910', name: 'Bank' },
            })
            const revenue = await prisma.account.create({
                data: { code: '3000', name: 'Sales Revenue' },
            })

            const res = await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Unbalanced transaction',
                    lines: [
                        { accountId: bank.id, amount: 50000, type: 'DEBIT' },
                        { accountId: revenue.id, amount: 45000, type: 'CREDIT' },
                    ],
                }),
            })

            const json = await res.json()
            expect(res.status).toBe(400)
            expect(json.status).toBe('error')
        })

        it('should reject entries with fewer than two lines with 400', async () => {
            const bank = await prisma.account.create({
                data: { code: '1910', name: 'Bank' },
            })

            const res = await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Single line entry',
                    lines: [
                        { accountId: bank.id, amount: 50000, type: 'DEBIT' },
                    ],
                }),
            })

            const json = await res.json()
            expect(res.status).toBe(400)
            expect(json.status).toBe('error')
        })

        it('should reject non-positive amounts with 400', async () => {
            const bank = await prisma.account.create({
                data: { code: '1910', name: 'Bank' },
            })
            const revenue = await prisma.account.create({
                data: { code: '3000', name: 'Sales Revenue' },
            })

            // Zero amount
            const resZero = await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Zero amount entry',
                    lines: [
                        { accountId: bank.id, amount: 0, type: 'DEBIT' },
                        { accountId: revenue.id, amount: 0, type: 'CREDIT' },
                    ],
                }),
            })
            expect(resZero.status).toBe(400)

            // Negative amount
            const resNeg = await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Negative amount entry',
                    lines: [
                        { accountId: bank.id, amount: -5000, type: 'DEBIT' },
                        { accountId: revenue.id, amount: -5000, type: 'CREDIT' },
                    ],
                }),
            })
            expect(resNeg.status).toBe(400)

            // Decimal amount
            const resDec = await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Decimal amount entry',
                    lines: [
                        { accountId: bank.id, amount: 50.5, type: 'DEBIT' },
                        { accountId: revenue.id, amount: 50.5, type: 'CREDIT' },
                    ],
                }),
            })
            expect(resDec.status).toBe(400)
        })

        it('should reject archived accounts with 400', async () => {
            const activeBank = await prisma.account.create({
                data: { code: '1910', name: 'Bank' },
            })
            const archivedAccount = await prisma.account.create({
                data: { code: '1920', name: 'Old Cash', archivedAt: new Date() },
            })

            const res = await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Transfer to archived cash',
                    lines: [
                        { accountId: archivedAccount.id, amount: 10000, type: 'DEBIT' },
                        { accountId: activeBank.id, amount: 10000, type: 'CREDIT' },
                    ],
                }),
            })

            const json = await res.json()
            expect(res.status).toBe(400)
            expect(json.status).toBe('error')
            expect(json.message).toContain('archived')
        })

        it('should reject parent accounts (non-leaf accounts) with 400', async () => {
            const parent = await prisma.account.create({
                data: { code: '1000', name: 'Total Assets' },
            })
            const childA = await prisma.account.create({
                data: { code: '1910', name: 'Bank A', parentId: parent.id },
            })
            const revenue = await prisma.account.create({
                data: { code: '3000', name: 'Sales Revenue' },
            })

            // Attempt to post directly to parent account '1000'
            const res = await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Post to parent account',
                    lines: [
                        { accountId: parent.id, amount: 20000, type: 'DEBIT' },
                        { accountId: revenue.id, amount: 20000, type: 'CREDIT' },
                    ],
                }),
            })

            const json = await res.json()
            expect(res.status).toBe(400)
            expect(json.status).toBe('error')
            expect(json.message).toContain('child accounts')
        })

        it('should reject nonexistent accounts with 404', async () => {
            const bank = await prisma.account.create({
                data: { code: '1910', name: 'Bank' },
            })

            const res = await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Referencing fake account',
                    lines: [
                        { accountId: bank.id, amount: 10000, type: 'DEBIT' },
                        { accountId: 'nonexistent-account-id', amount: 10000, type: 'CREDIT' },
                    ],
                }),
            })

            const json = await res.json()
            expect(res.status).toBe(404)
            expect(json.status).toBe('error')
        })

        it('should atomically rollback transaction if any line validation fails', async () => {
            const bank = await prisma.account.create({
                data: { code: '1910', name: 'Bank' },
            })
            const archivedAccount = await prisma.account.create({
                data: { code: '1920', name: 'Old Cash', archivedAt: new Date() },
            })

            const res = await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Will fail on archived account',
                    lines: [
                        { accountId: bank.id, amount: 10000, type: 'DEBIT' },
                        { accountId: archivedAccount.id, amount: 10000, type: 'CREDIT' },
                    ],
                }),
            })

            expect(res.status).toBe(400)

            // Verify no journal entries or lines were created in DB
            const journalEntryCount = await prisma.journalEntry.count()
            const journalLineCount = await prisma.journalLine.count()
            expect(journalEntryCount).toBe(0)
            expect(journalLineCount).toBe(0)
        })
    })

    describe('GET /api/journal-entries and GET /api/journal-entries/:id', () => {
        it('should list all journal entries and support filtering by account', async () => {
            const bank = await prisma.account.create({
                data: { code: '1910', name: 'Bank' },
            })
            const cash = await prisma.account.create({
                data: { code: '1920', name: 'Cash' },
            })
            const revenue = await prisma.account.create({
                data: { code: '3000', name: 'Revenue' },
            })

            // Entry 1: Bank & Revenue
            await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Bank payment from client',
                    lines: [
                        { accountId: bank.id, amount: 10000, type: 'DEBIT' },
                        { accountId: revenue.id, amount: 10000, type: 'CREDIT' },
                    ],
                }),
            })

            // Entry 2: Cash & Revenue
            await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Cash payment from client',
                    lines: [
                        { accountId: cash.id, amount: 5000, type: 'DEBIT' },
                        { accountId: revenue.id, amount: 5000, type: 'CREDIT' },
                    ],
                }),
            })

            // All entries
            const allRes = await fetch(`${baseUrl}/api/journal-entries`)
            const allJson = await allRes.json()
            expect(allRes.status).toBe(200)
            expect(allJson.data).toHaveLength(2)

            // Filtered by Bank
            const bankRes = await fetch(`${baseUrl}/api/journal-entries?accountId=${bank.id}`)
            const bankJson = await bankRes.json()
            expect(bankRes.status).toBe(200)
            expect(bankJson.data).toHaveLength(1)
            expect(bankJson.data[0].description).toBe('Bank payment from client')

            // Single entry fetch
            const singleRes = await fetch(`${baseUrl}/api/journal-entries/${bankJson.data[0].id}`)
            const singleJson = await singleRes.json()
            expect(singleRes.status).toBe(200)
            expect(singleJson.data.id).toBe(bankJson.data[0].id)
            expect(singleJson.data.lines).toHaveLength(2)
        })

        it('should return 404 for nonexistent journal entry ID', async () => {
            const res = await fetch(`${baseUrl}/api/journal-entries/nonexistent-id`)
            expect(res.status).toBe(404)
        })
    })

    describe('Double-entry balance calculations and account hierarchy', () => {
        it('should correctly calculate balances for asset (debit normal), liability (credit normal), revenue (credit normal), and expense (debit normal)', async () => {
            const asset = await prisma.account.create({
                data: { code: '1910', name: 'Bank' }, // Normal DEBIT
            })
            const liability = await prisma.account.create({
                data: { code: '2440', name: 'Accounts Payable' }, // Normal CREDIT
            })
            const revenue = await prisma.account.create({
                data: { code: '3000', name: 'Sales' }, // Normal CREDIT
            })
            const expense = await prisma.account.create({
                data: { code: '5010', name: 'Office Rent' }, // Normal DEBIT
            })

            // 1. Sales revenue received in bank: 1000 SEK
            await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Invoice sale',
                    lines: [
                        { accountId: asset.id, amount: 100000, type: 'DEBIT' },
                        { accountId: revenue.id, amount: 100000, type: 'CREDIT' },
                    ],
                }),
            })

            // 2. Rent expense on invoice (payable): 400 SEK
            await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Rent expense invoiced',
                    lines: [
                        { accountId: expense.id, amount: 40000, type: 'DEBIT' },
                        { accountId: liability.id, amount: 40000, type: 'CREDIT' },
                    ],
                }),
            })

            // 3. Paid half of payable from bank: 200 SEK
            await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Rent partial payment',
                    lines: [
                        { accountId: liability.id, amount: 20000, type: 'DEBIT' },
                        { accountId: asset.id, amount: 20000, type: 'CREDIT' },
                    ],
                }),
            })

            // Verify account balances
            // Asset: 100000 debit - 20000 credit = +80000 (+800.00 SEK)
            expect(await getAccountBalance(asset.id)).toBe(80000)

            // Liability: 40000 credit - 20000 debit = +20000 (+200.00 SEK)
            expect(await getAccountBalance(liability.id)).toBe(20000)

            // Revenue: 100000 credit - 0 debit = +100000 (+1000.00 SEK)
            expect(await getAccountBalance(revenue.id)).toBe(100000)

            // Expense: 40000 debit - 0 credit = +40000 (+400.00 SEK)
            expect(await getAccountBalance(expense.id)).toBe(40000)
        })

        it('should dynamically aggregate balances through parent accounts', async () => {
            const rootAssets = await prisma.account.create({
                data: { code: '1000', name: 'Total Assets' },
            })
            const currentAssets = await prisma.account.create({
                data: { code: '1100', name: 'Current Assets', parentId: rootAssets.id },
            })
            const bankA = await prisma.account.create({
                data: { code: '1110', name: 'Bank A', parentId: currentAssets.id },
            })
            const bankB = await prisma.account.create({
                data: { code: '1120', name: 'Bank B', parentId: currentAssets.id },
            })
            const equity = await prisma.account.create({
                data: { code: '2010', name: 'Owners Capital' },
            })

            // Capital contribution: 5000 SEK to Bank A and 3000 SEK to Bank B
            await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Initial capital funding',
                    lines: [
                        { accountId: bankA.id, amount: 500000, type: 'DEBIT' },
                        { accountId: bankB.id, amount: 300000, type: 'DEBIT' },
                        { accountId: equity.id, amount: 800000, type: 'CREDIT' },
                    ],
                }),
            })

            // Check leaf balances
            expect(await getAccountBalance(bankA.id)).toBe(500000)
            expect(await getAccountBalance(bankB.id)).toBe(300000)
            expect(await getAccountBalance(equity.id)).toBe(800000)

            // Check parent aggregated balances
            expect(await getAccountBalance(currentAssets.id)).toBe(800000)
            expect(await getAccountBalance(rootAssets.id)).toBe(800000)

            // Check API accounts list
            const res = await fetch(`${baseUrl}/api/accounts`)
            const json = await res.json()
            const map = new Map(json.data.map((a: any) => [a.code, a.balance]))

            expect(map.get('1000')).toBe(800000)
            expect(map.get('1100')).toBe(800000)
            expect(map.get('1110')).toBe(500000)
            expect(map.get('1120')).toBe(300000)
            expect(map.get('2010')).toBe(800000)
        })
    })

    describe('Automatic Counter-Posting', () => {
        it('should correctly generate and post counter-posting entry when primary is DEBIT', async () => {
            const bank = await prisma.account.create({
                data: { code: '1910', name: 'Bank' },
            })
            const revenue = await prisma.account.create({
                data: { code: '3000', name: 'Sales Revenue' },
            })

            // Simulate counter-posting logic: Primary DEBIT, Counter opposite CREDIT with identical amount
            const amount = 75000 // 750.00 SEK
            const lines = [
                { accountId: bank.id, amount, type: 'DEBIT' as const },
                { accountId: revenue.id, amount, type: 'CREDIT' as const },
            ]

            const res = await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Invoice payment received',
                    transactionDate: '2026-12-02',
                    lines,
                }),
            })

            const json = await res.json()
            expect(res.status).toBe(201)
            expect(json.status).toBe('success')
            expect(json.data.lines).toHaveLength(2)

            const primaryLine = json.data.lines.find((l: any) => l.accountId === bank.id)
            const counterLine = json.data.lines.find((l: any) => l.accountId === revenue.id)

            expect(primaryLine.type).toBe('DEBIT')
            expect(primaryLine.amount).toBe(75000)
            expect(counterLine.type).toBe('CREDIT')
            expect(counterLine.amount).toBe(75000)

            // Verify both amounts are identical and entry is balanced
            expect(primaryLine.amount).toBe(counterLine.amount)

            // Verify account balances
            expect(await getAccountBalance(bank.id)).toBe(75000)
            expect(await getAccountBalance(revenue.id)).toBe(75000)
        })

        it('should correctly generate and post counter-posting entry when primary is CREDIT', async () => {
            const bank = await prisma.account.create({
                data: { code: '1910', name: 'Bank' },
            })
            const expense = await prisma.account.create({
                data: { code: '5410', name: 'Office Supplies' },
            })

            // Simulate counter-posting: Primary Bank CREDIT, Counter Supplies DEBIT
            const amount = 25000 // 250.00 SEK
            const lines = [
                { accountId: bank.id, amount, type: 'CREDIT' as const },
                { accountId: expense.id, amount, type: 'DEBIT' as const },
            ]

            const res = await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Office stationery purchase',
                    lines,
                }),
            })

            const json = await res.json()
            expect(res.status).toBe(201)
            expect(json.status).toBe('success')
            expect(json.data.lines).toHaveLength(2)

            const bankLine = json.data.lines.find((l: any) => l.accountId === bank.id)
            const expenseLine = json.data.lines.find((l: any) => l.accountId === expense.id)

            expect(bankLine.type).toBe('CREDIT')
            expect(bankLine.amount).toBe(25000)
            expect(expenseLine.type).toBe('DEBIT')
            expect(expenseLine.amount).toBe(25000)

            // Balances
            expect(await getAccountBalance(bank.id)).toBe(-25000)
            expect(await getAccountBalance(expense.id)).toBe(25000)
        })

        it('should reject counter-posting if primary or counter account is archived', async () => {
            const activeBank = await prisma.account.create({
                data: { code: '1910', name: 'Bank' },
            })
            const archivedAcc = await prisma.account.create({
                data: { code: '9999', name: 'Old Account', archivedAt: new Date() },
            })

            const res = await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Transfer to archived',
                    lines: [
                        { accountId: activeBank.id, amount: 10000, type: 'DEBIT' },
                        { accountId: archivedAcc.id, amount: 10000, type: 'CREDIT' },
                    ],
                }),
            })

            expect(res.status).toBe(400)
            const json = await res.json()
            expect(json.message).toContain('archived')
        })

        it('should reject counter-posting if primary or counter account does not exist', async () => {
            const bank = await prisma.account.create({
                data: { code: '1910', name: 'Bank' },
            })

            const res = await fetch(`${baseUrl}/api/journal-entries`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    description: 'Invalid account transfer',
                    lines: [
                        { accountId: bank.id, amount: 10000, type: 'DEBIT' },
                        { accountId: 'non-existent-account-id', amount: 10000, type: 'CREDIT' },
                    ],
                }),
            })

            expect(res.status).toBe(404)
        })
    })
})
