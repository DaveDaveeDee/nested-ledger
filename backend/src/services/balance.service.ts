import prisma from '../config/prisma'
import { NotFoundError } from '../errors/app-error'

/**
 * Calculates aggregated balances for all accounts dynamically from LedgerEntry records.
 * Uses 2 minimal queries (accounts hierarchy + grouped ledger entry sums) to compute
 * the aggregated balance (own entries + sum of all descendant entries) in integer cents (öre).
 *
 * @returns Map where key is accountId and value is the aggregated integer balance.
 */
export const calculateAllAccountBalances = async (): Promise<Map<string, number>> => {
    const [accounts, entrySums] = await Promise.all([
        prisma.account.findMany({
            select: {
                id: true,
                parentId: true,
            },
        }),
        prisma.ledgerEntry.groupBy({
            by: ['accountId'],
            _sum: {
                amount: true,
            },
        }),
    ])

    const directSums = new Map<string, number>()
    for (const entry of entrySums) {
        directSums.set(entry.accountId, entry._sum.amount ?? 0)
    }

    const childrenMap = new Map<string, string[]>()
    for (const account of accounts) {
        if (account.parentId) {
            const children = childrenMap.get(account.parentId) || []
            children.push(account.id)
            childrenMap.set(account.parentId, children)
        }
    }

    const balanceMap = new Map<string, number>()

    const computeBalance = (accountId: string, visited = new Set<string>()): number => {
        if (balanceMap.has(accountId)) {
            return balanceMap.get(accountId)!
        }

        if (visited.has(accountId)) {
            // Guard against circular references in tree
            return 0
        }
        visited.add(accountId)

        const ownSum = directSums.get(accountId) ?? 0
        const children = childrenMap.get(accountId) || []

        let total = ownSum
        for (const childId of children) {
            total += computeBalance(childId, visited)
        }

        balanceMap.set(accountId, total)
        return total
    }

    for (const account of accounts) {
        computeBalance(account.id)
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
