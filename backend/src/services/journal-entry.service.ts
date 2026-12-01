import prisma from '../config/prisma'
import { NotFoundError, BadRequestError } from '../errors/app-error'

export interface CreateJournalLineInput {
    accountId: string
    amount: number
    type: 'DEBIT' | 'CREDIT'
}

export interface CreateJournalEntryInput {
    description: string
    transactionDate?: string | Date
    lines: CreateJournalLineInput[]
}

export const getJournalEntries = async (accountId?: string) => {
    let whereClause = {}

    if (accountId) {
        const account = await prisma.account.findUnique({
            where: { id: accountId },
        })

        if (!account) {
            throw new NotFoundError(`Account with ID '${accountId}' not found`)
        }

        const allAccounts = await prisma.account.findMany({
            select: { id: true, parentId: true },
        })

        const childrenByParent = new Map<string, string[]>()
        for (const item of allAccounts) {
            if (item.parentId) {
                const children = childrenByParent.get(item.parentId) ?? []
                children.push(item.id)
                childrenByParent.set(item.parentId, children)
            }
        }

        const targetIds = [accountId]
        for (let i = 0; i < targetIds.length; i++) {
            const children = childrenByParent.get(targetIds[i]) ?? []
            targetIds.push(...children)
        }

        whereClause = {
            lines: {
                some: {
                    accountId: {
                        in: targetIds,
                    },
                },
            },
        }
    }

    return prisma.journalEntry.findMany({
        where: whereClause,
        include: {
            lines: {
                include: {
                    account: {
                        select: {
                            id: true,
                            code: true,
                            name: true,
                        },
                    },
                },
            },
        },
        orderBy: [
            { transactionDate: 'desc' },
            { createdAt: 'desc' },
        ],
    })
}

export const getJournalEntryById = async (id: string) => {
    const entry = await prisma.journalEntry.findUnique({
        where: { id },
        include: {
            lines: {
                include: {
                    account: {
                        select: {
                            id: true,
                            code: true,
                            name: true,
                        },
                    },
                },
            },
        },
    })

    if (!entry) {
        throw new NotFoundError(`Journal entry with ID '${id}' not found`)
    }

    return entry
}

export const createJournalEntry = async (data: CreateJournalEntryInput) => {
    if (!data.lines || data.lines.length < 2) {
        throw new BadRequestError('A journal entry must contain at least 2 lines')
    }

    let totalDebits = 0
    let totalCredits = 0

    for (const line of data.lines) {
        if (!Number.isInteger(line.amount) || line.amount <= 0) {
            throw new BadRequestError('Line amount must be a positive integer in öre')
        }
        if (line.type !== 'DEBIT' && line.type !== 'CREDIT') {
            throw new BadRequestError("Line type must be 'DEBIT' or 'CREDIT'")
        }
        if (line.type === 'DEBIT') {
            totalDebits += line.amount
        } else {
            totalCredits += line.amount
        }
    }

    if (totalDebits !== totalCredits) {
        throw new BadRequestError(`Total debits (${totalDebits}) must equal total credits (${totalCredits})`)
    }

    let parsedDate = new Date()
    if (data.transactionDate) {
        parsedDate = new Date(data.transactionDate)
        if (isNaN(parsedDate.getTime())) {
            throw new BadRequestError('Invalid transaction date')
        }
    }

    return prisma.$transaction(async (tx) => {
        const uniqueAccountIds = Array.from(new Set(data.lines.map((l) => l.accountId)))

        const accounts = await tx.account.findMany({
            where: {
                id: {
                    in: uniqueAccountIds,
                },
            },
            include: {
                children: true,
            },
        })

        const accountMap = new Map(accounts.map((a) => [a.id, a]))

        for (const accountId of uniqueAccountIds) {
            const account = accountMap.get(accountId)
            if (!account) {
                throw new NotFoundError(`Account with ID '${accountId}' not found`)
            }
            if (account.archivedAt) {
                throw new BadRequestError(`Cannot add journal lines to account '${account.code}' because it is archived`)
            }
            if (account.children.length > 0) {
                throw new BadRequestError(`Cannot add journal lines to account '${account.code}' because it has child accounts`)
            }
        }

        return tx.journalEntry.create({
            data: {
                description: data.description.trim(),
                transactionDate: parsedDate,
                lines: {
                    create: data.lines.map((line) => ({
                        accountId: line.accountId,
                        amount: line.amount,
                        type: line.type,
                    })),
                },
            },
            include: {
                lines: {
                    include: {
                        account: {
                            select: {
                                id: true,
                                code: true,
                                name: true,
                            },
                        },
                    },
                },
            },
        })
    })
}
