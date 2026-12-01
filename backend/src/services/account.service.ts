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

export const archiveAccount = async (id: string) => {
    const account = await prisma.account.findUnique({
        where: { id },
    })

    if (!account) {
        throw new NotFoundError(`Account with ID '${id}' not found`)
    }

    await prisma.account.update({
        where: { id },
        data: {
            archivedAt: new Date(),
        },
    })

    return getAccountById(id)
}

export const restoreAccount = async (id: string) => {
    const account = await prisma.account.findUnique({
        where: { id },
    })

    if (!account) {
        throw new NotFoundError(`Account with ID '${id}' not found`)
    }

    await prisma.account.update({
        where: { id },
        data: {
            archivedAt: null,
        },
    })

    return getAccountById(id)
}

export const moveAccount = async (id: string, parentId: string | null) => {
    const account = await prisma.account.findUnique({
        where: { id },
    })

    if (!account) {
        throw new NotFoundError(`Account with ID '${id}' not found`)
    }

    if (parentId === id) {
        throw new BadRequestError('Cannot move account under itself or one of its descendants')
    }

    if (parentId !== null) {
        const targetParent = await prisma.account.findUnique({
            where: { id: parentId },
        })

        if (!targetParent) {
            throw new BadRequestError(`Parent account with ID '${parentId}' not found`)
        }

        const allAccounts = await prisma.account.findMany({
            select: {
                id: true,
                parentId: true,
            },
        })

        const childrenByParent = new Map<string, string[]>()
        for (const item of allAccounts) {
            if (item.parentId) {
                const children = childrenByParent.get(item.parentId) || []
                children.push(item.id)
                childrenByParent.set(item.parentId, children)
            }
        }

        const descendantIds = new Set<string>()
        const queue = [id]
        while (queue.length > 0) {
            const currentId = queue.shift()!
            const children = childrenByParent.get(currentId) || []
            for (const childId of children) {
                descendantIds.add(childId)
                queue.push(childId)
            }
        }

        if (descendantIds.has(parentId)) {
            throw new BadRequestError('Cannot move account under itself or one of its descendants')
        }
    }

    await prisma.account.update({
        where: { id },
        data: {
            parentId,
        },
    })

    return getAccountById(id)
}
