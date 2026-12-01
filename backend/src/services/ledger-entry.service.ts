import prisma from '../config/prisma'
import { NotFoundError, BadRequestError } from '../errors/app-error'

export interface CreateLedgerEntryInput {
    amount: number
    description: string
}

export const getEntriesByAccountId = async (accountId: string) => {
    const account = await prisma.account.findUnique({
        where: { id: accountId },
    })

    if (!account) {
        throw new NotFoundError(`Account with ID '${accountId}' not found`)
    }

    // Fetch account hierarchy
    const accounts = await prisma.account.findMany({
        select: {
            id: true,
            parentId: true,
        },
    })

    // Build parent-to-children lookup
    const childrenByParent = new Map<string, string[]>()

    for (const item of accounts) {
        if (item.parentId) {
            const children = childrenByParent.get(item.parentId) ?? []
            children.push(item.id)
            childrenByParent.set(item.parentId, children)
        }
    }

    // Collect selected account and all descendants
    const accountIds = [accountId]

    for (let i = 0; i < accountIds.length; i++) {
        const children = childrenByParent.get(accountIds[i]) ?? []
        accountIds.push(...children)
    }

    // Fetch all entries with their originating account
    return prisma.ledgerEntry.findMany({
        where: {
            accountId: {
                in: accountIds,
            },
        },
        include: {
            account: {
                select: {
                    id: true,
                    code: true,
                    name: true,
                },
            },
        },
        orderBy: {
            createdAt: 'asc',
        },
    })
}

export const createLedgerEntry = async (accountId: string, data: CreateLedgerEntryInput) => {
    return prisma.$transaction(async (tx) => {
        const account = await tx.account.findUnique({
            where: { id: accountId },
            include: {
                children: true,
            },
        })

        if (!account) {
            throw new NotFoundError(`Account with ID '${accountId}' not found`)
        }

        if (account.archivedAt) {
            throw new BadRequestError(`Cannot add ledger entries to account '${accountId}' because it is archived`)
        }

        if (account.children.length > 0) {
            throw new BadRequestError(`Cannot add ledger entries to account '${accountId}' because it has child accounts`)
        }

        return tx.ledgerEntry.create({
            data: {
                accountId,
                amount: data.amount,
                description: data.description,
            },
        })
    })
}
