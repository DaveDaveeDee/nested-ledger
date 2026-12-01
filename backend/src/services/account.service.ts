import prisma from '../config/prisma'
import { NotFoundError, BadRequestError } from '../errors/app-error'

export interface CreateAccountInput {
    code: string
    name: string
    parentId?: string | null
}

export const getAllAccounts = async () => {
    return prisma.account.findMany({
        include: {
            parent: true,
            children: true,
        },
        orderBy: {
            code: 'asc',
        },
    })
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

    return account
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

    return prisma.account.create({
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
}
