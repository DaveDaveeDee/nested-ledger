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

    return prisma.ledgerEntry.findMany({
        where: { accountId },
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
