import prisma from '../config/prisma'
import { NotFoundError } from '../errors/app-error'

export type NormalBalance = 'DEBIT' | 'CREDIT'

/**
 * Determines normal balance (DEBIT or CREDIT) for an account based on standard chart of accounts rules (e.g. BAS):
 * - Class 1 (Assets) & Class 4-8 (Expenses) -> DEBIT
 * - Class 2 (Liabilities & Equity) & Class 3 (Revenues) -> CREDIT
 */
export const getNormalBalance = (code: string): NormalBalance => {
    const trimmed = code.trim()
    const firstChar = trimmed.charAt(0)
    if (firstChar === '2' || firstChar === '3') {
        return 'CREDIT'
    }
    return 'DEBIT'
}

/**
 * Calculates aggregated balances for all accounts dynamically from JournalLine records.
 * Debits and credits affect balances according to the account's normal balance:
 * - DEBIT normal balance accounts: Balance = Total Debits - Total Credits
 * - CREDIT normal balance accounts: Balance = Total Credits - Total Debits
 *
 * Recursively aggregates descendant balances for parent accounts dynamically.
 *
 * @returns Map where key is accountId and value is the aggregated integer balance in öre.
 */
export const calculateAllAccountBalances = async (): Promise<Map<string, number>> => {
    const [accounts, journalLineSums, legacyEntrySums] = await Promise.all([
        prisma.account.findMany({
            select: {
                id: true,
                code: true,
                parentId: true,
            },
        }),
        prisma.journalLine.groupBy({
            by: ['accountId', 'type'],
            _sum: {
                amount: true,
            },
        }),
        prisma.ledgerEntry.groupBy({
            by: ['accountId'],
            _sum: {
                amount: true,
            },
        }),
    ])

    const directDebits = new Map<string, number>()
    const directCredits = new Map<string, number>()

    for (const item of journalLineSums) {
        if (item.type === 'DEBIT') {
            directDebits.set(item.accountId, (directDebits.get(item.accountId) ?? 0) + (item._sum.amount ?? 0))
        } else if (item.type === 'CREDIT') {
            directCredits.set(item.accountId, (directCredits.get(item.accountId) ?? 0) + (item._sum.amount ?? 0))
        }
    }

    // Include legacy ledger entries if any exist
    for (const entry of legacyEntrySums) {
        const amount = entry._sum.amount ?? 0
        if (amount > 0) {
            directDebits.set(entry.accountId, (directDebits.get(entry.accountId) ?? 0) + amount)
        } else if (amount < 0) {
            directCredits.set(entry.accountId, (directCredits.get(entry.accountId) ?? 0) + Math.abs(amount))
        }
    }

    const accountMap = new Map<string, { id: string; code: string; parentId: string | null }>()
    const childrenMap = new Map<string, string[]>()

    for (const account of accounts) {
        accountMap.set(account.id, account)
        if (account.parentId) {
            const children = childrenMap.get(account.parentId) || []
            children.push(account.id)
            childrenMap.set(account.parentId, children)
        }
    }

    const resolveNormalBalance = (accountId: string): NormalBalance => {
        let curr = accountMap.get(accountId)
        if (!curr) return 'DEBIT'

        const firstChar = curr.code.trim().charAt(0)
        if (firstChar >= '1' && firstChar <= '8') {
            return (firstChar === '2' || firstChar === '3') ? 'CREDIT' : 'DEBIT'
        }

        const visited = new Set<string>()
        while (curr?.parentId && !visited.has(curr.id)) {
            visited.add(curr.id)
            curr = accountMap.get(curr.parentId)
            if (curr) {
                const char = curr.code.trim().charAt(0)
                if (char >= '1' && char <= '8') {
                    return (char === '2' || char === '3') ? 'CREDIT' : 'DEBIT'
                }
            }
        }

        return 'DEBIT'
    }

    const totalsCache = new Map<string, { debits: number; credits: number }>()

    const computeTotals = (accountId: string, visited = new Set<string>()): { debits: number; credits: number } => {
        if (totalsCache.has(accountId)) {
            return totalsCache.get(accountId)!
        }

        if (visited.has(accountId)) {
            return { debits: 0, credits: 0 }
        }
        visited.add(accountId)

        const ownDebits = directDebits.get(accountId) ?? 0
        const ownCredits = directCredits.get(accountId) ?? 0
        const children = childrenMap.get(accountId) || []

        let totalDebits = ownDebits
        let totalCredits = ownCredits

        for (const childId of children) {
            const childTotals = computeTotals(childId, visited)
            totalDebits += childTotals.debits
            totalCredits += childTotals.credits
        }

        const result = { debits: totalDebits, credits: totalCredits }
        totalsCache.set(accountId, result)
        return result
    }

    const balanceMap = new Map<string, number>()

    for (const account of accounts) {
        const totals = computeTotals(account.id)
        const normalBalance = resolveNormalBalance(account.id)
        const balance = normalBalance === 'CREDIT'
            ? totals.credits - totals.debits
            : totals.debits - totals.credits
        balanceMap.set(account.id, balance)
    }

    return balanceMap
}

/**
 * Calculates the total aggregated balance for a single account (own entries + all descendants).
 * Throws NotFoundError if the account does not exist.
 *
 * @param accountId ID of the account.
 * @returns The total aggregated balance in integer cents.
 */
export const getAccountBalance = async (accountId: string): Promise<number> => {
    const accountExists = await prisma.account.findUnique({
        where: { id: accountId },
        select: { id: true },
    })

    if (!accountExists) {
        throw new NotFoundError(`Account with ID '${accountId}' not found`)
    }

    const balanceMap = await calculateAllAccountBalances()
    return balanceMap.get(accountId) ?? 0
}
