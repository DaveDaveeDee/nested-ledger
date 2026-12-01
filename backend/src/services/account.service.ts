import prisma from '../config/prisma'
import { NotFoundError, BadRequestError } from '../errors/app-error'
import { calculateAllAccountBalances } from './balance.service'

export interface CreateAccountInput {
    code: string
    name: string
    parentId?: string | null
}

export const getAllAccounts = async () => {
    const [accounts, balanceMap] = await Promise.all([
        prisma.account.findMany({
            include: {
                parent: true,
                children: true,
            },
            orderBy: {
                code: 'asc',
            },
        }),
        calculateAllAccountBalances(),
    ])

    return accounts.map((account) => ({
        ...account,
        balance: balanceMap.get(account.id) ?? 0,
        children: account.children.map((child) => ({
            ...child,
            balance: balanceMap.get(child.id) ?? 0,
        })),
    }))
}

export const getAccountById = async (id: string) => {
    const account = await prisma.account.findUnique({
        where: { id },
        include: {
            parent: true,
            children: true,
        },
    })

    if (!account) {
        throw new NotFoundError(`Account with ID '${id}' not found`)
    }

    const balanceMap = await calculateAllAccountBalances()

    return {
        ...account,
        balance: balanceMap.get(account.id) ?? 0,
        children: account.children.map((child) => ({
            ...child,
            balance: balanceMap.get(child.id) ?? 0,
        })),
    }
}

export const createAccount = async (data: CreateAccountInput) => {
    if (data.parentId) {
        const parentAccount = await prisma.account.findUnique({
            where: { id: data.parentId },
        })

        if (!parentAccount) {
            throw new BadRequestError(`Parent account with ID '${data.parentId}' not found`)
        }
    }

    const created = await prisma.account.create({
        data: {
            code: data.code,
            name: data.name,
            parentId: data.parentId ?? null,
        },
        include: {
            parent: true,
            children: true,
        },
    })

    return {
        ...created,
        balance: 0,
        children: created.children.map((child) => ({
            ...child,
            balance: 0,
        })),
    }
}
