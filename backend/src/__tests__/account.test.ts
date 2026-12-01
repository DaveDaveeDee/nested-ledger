import { describe, it, expect, beforeEach, beforeAll, afterAll } from 'vitest'
import prisma from '../config/prisma'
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

describe('Account API', () => {

    describe('POST /api/accounts', () => {
        it('should create a root account successfully', async () => {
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
            expect(json.data.code).toBe('1000')
            expect(json.data.name).toBe('Assets')
            expect(json.data.parentId).toBeNull()
            expect(json.data.archivedAt).toBeNull()
            expect(json.data.id).toBeDefined()
        })

        it('should create a child account with valid parentId', async () => {
            const parentRes = await fetch(`${baseUrl}/api/accounts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    code: '1000',
                    name: 'Assets',
                }),
            })
            const parent = (await parentRes.json()).data

            const childRes = await fetch(`${baseUrl}/api/accounts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    code: '1100',
                    name: 'Current Assets',
                    parentId: parent.id,
                }),
            })

            const childJson = await childRes.json()
            expect(childRes.status).toBe(201)
            expect(childJson.status).toBe('success')
            expect(childJson.data.code).toBe('1100')
            expect(childJson.data.parentId).toBe(parent.id)
            expect(childJson.data.parent.id).toBe(parent.id)
        })

        it('should return 400 when code is missing or empty', async () => {
            const res = await fetch(`${baseUrl}/api/accounts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    code: '',
                    name: 'Assets',
                }),
            })

            const json = await res.json()
            expect(res.status).toBe(400)
            expect(json.status).toBe('error')
            expect(json.message).toBe('Validation failed')
            expect(json.errors).toEqual(
                expect.arrayContaining([
                    expect.objectContaining({ field: 'code' }),
                ])
            )
        })

        it('should return 400 when name is missing', async () => {
            const res = await fetch(`${baseUrl}/api/accounts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    code: '1000',
                }),
            })

            const json = await res.json()
            expect(res.status).toBe(400)
            expect(json.status).toBe('error')
            expect(json.message).toBe('Validation failed')
        })

        it('should return 400 when parentId does not exist', async () => {
            const res = await fetch(`${baseUrl}/api/accounts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    code: '1100',
                    name: 'Child Asset',
                    parentId: 'c123456789012345678901234',
                }),
            })

            const json = await res.json()
            expect(res.status).toBe(400)
            expect(json.status).toBe('error')
            expect(json.message).toContain('Parent account with ID')
        })

        it('should return 409 when account code already exists', async () => {
            await fetch(`${baseUrl}/api/accounts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    code: '1000',
                    name: 'Assets',
                }),
            })

            const duplicateRes = await fetch(`${baseUrl}/api/accounts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    code: '1000',
                    name: 'Duplicate Assets',
                }),
            })

            const duplicateJson = await duplicateRes.json()
            expect(duplicateRes.status).toBe(409)
            expect(duplicateJson.status).toBe('error')
            expect(duplicateJson.message).toBe('An account with this code already exists')
        })
    })

    describe('GET /api/accounts', () => {
        it('should return all accounts', async () => {
            await fetch(`${baseUrl}/api/accounts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: '1000', name: 'Assets' }),
            })
            await fetch(`${baseUrl}/api/accounts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: '2000', name: 'Liabilities' }),
            })

            const res = await fetch(`${baseUrl}/api/accounts`)
            const json = await res.json()

            expect(res.status).toBe(200)
            expect(json.status).toBe('success')
            expect(json.data.length).toBe(2)
            expect(json.data[0].code).toBe('1000')
            expect(json.data[1].code).toBe('2000')
        })
    })

    describe('GET /api/accounts/:id', () => {
        it('should return account by ID', async () => {
            const createRes = await fetch(`${baseUrl}/api/accounts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: '1000', name: 'Assets' }),
            })
            const created = (await createRes.json()).data

            const res = await fetch(`${baseUrl}/api/accounts/${created.id}`)
            const json = await res.json()

            expect(res.status).toBe(200)
            expect(json.status).toBe('success')
            expect(json.data.id).toBe(created.id)
            expect(json.data.code).toBe('1000')
        })

        it('should return 404 when account is not found', async () => {
            const res = await fetch(`${baseUrl}/api/accounts/non-existent-id`)
            const json = await res.json()

            expect(res.status).toBe(404)
            expect(json.status).toBe('error')
            expect(json.message).toContain('not found')
        })
    })

    describe('POST /api/accounts/:id/archive & /restore', () => {
        it('should archive an active account successfully', async () => {
            const account = await prisma.account.create({
                data: {
                    code: '1000',
                    name: 'Petty Cash',
                },
            })

            const res = await fetch(`${baseUrl}/api/accounts/${account.id}/archive`, {
                method: 'POST',
            })
            const json = await res.json()

            expect(res.status).toBe(200)
            expect(json.status).toBe('success')
            expect(json.data.id).toBe(account.id)
            expect(json.data.archivedAt).not.toBeNull()

            const inDb = await prisma.account.findUnique({ where: { id: account.id } })
            expect(inDb?.archivedAt).not.toBeNull()
        })

        it('should return 404 when archiving a non-existent account', async () => {
            const res = await fetch(`${baseUrl}/api/accounts/non-existent-id/archive`, {
                method: 'POST',
            })
            const json = await res.json()

            expect(res.status).toBe(404)
            expect(json.status).toBe('error')
        })

        it('should restore an archived account successfully', async () => {
            const account = await prisma.account.create({
                data: {
                    code: '1000',
                    name: 'Petty Cash',
                    archivedAt: new Date(),
                },
            })

            const res = await fetch(`${baseUrl}/api/accounts/${account.id}/restore`, {
                method: 'POST',
            })
            const json = await res.json()

            expect(res.status).toBe(200)
            expect(json.status).toBe('success')
            expect(json.data.id).toBe(account.id)
            expect(json.data.archivedAt).toBeNull()

            const inDb = await prisma.account.findUnique({ where: { id: account.id } })
            expect(inDb?.archivedAt).toBeNull()
        })

        it('should return 404 when restoring a non-existent account', async () => {
            const res = await fetch(`${baseUrl}/api/accounts/non-existent-id/restore`, {
                method: 'POST',
            })
            const json = await res.json()

            expect(res.status).toBe(404)
            expect(json.status).toBe('error')
        })
    })

    describe('PATCH /api/accounts/:id/move', () => {
        it('should move an account to a new parent successfully', async () => {
            const parent1 = await prisma.account.create({
                data: { code: '1000', name: 'Assets' },
            })
            const parent2 = await prisma.account.create({
                data: { code: '2000', name: 'Liabilities' },
            })
            const child = await prisma.account.create({
                data: { code: '1100', name: 'Cash', parentId: parent1.id },
            })

            const res = await fetch(`${baseUrl}/api/accounts/${child.id}/move`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ parentId: parent2.id }),
            })
            const json = await res.json()

            expect(res.status).toBe(200)
            expect(json.status).toBe('success')
            expect(json.data.parentId).toBe(parent2.id)

            const updated = await prisma.account.findUnique({ where: { id: child.id } })
            expect(updated?.parentId).toBe(parent2.id)
        })

        it('should move an account to root when parentId is null', async () => {
            const parent = await prisma.account.create({
                data: { code: '1000', name: 'Assets' },
            })
            const child = await prisma.account.create({
                data: { code: '1100', name: 'Cash', parentId: parent.id },
            })

            const res = await fetch(`${baseUrl}/api/accounts/${child.id}/move`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ parentId: null }),
            })
            const json = await res.json()

            expect(res.status).toBe(200)
            expect(json.status).toBe('success')
            expect(json.data.parentId).toBeNull()

            const updated = await prisma.account.findUnique({ where: { id: child.id } })
            expect(updated?.parentId).toBeNull()
        })

        it('should preserve descendants when moving an account', async () => {
            const rootA = await prisma.account.create({
                data: { code: '1000', name: 'Root A' },
            })
            const rootB = await prisma.account.create({
                data: { code: '2000', name: 'Root B' },
            })
            const middle = await prisma.account.create({
                data: { code: '1100', name: 'Middle Account', parentId: rootA.id },
            })
            const leaf = await prisma.account.create({
                data: { code: '1110', name: 'Leaf Account', parentId: middle.id },
            })

            const res = await fetch(`${baseUrl}/api/accounts/${middle.id}/move`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ parentId: rootB.id }),
            })
            const json = await res.json()

            expect(res.status).toBe(200)
            expect(json.status).toBe('success')
            expect(json.data.parentId).toBe(rootB.id)

            // Leaf descendant must still have middle as parent
            const leafInDb = await prisma.account.findUnique({ where: { id: leaf.id } })
            expect(leafInDb?.parentId).toBe(middle.id)
        })

        it('should reject moving an account under itself with 400', async () => {
            const account = await prisma.account.create({
                data: { code: '1000', name: 'Assets' },
            })

            const res = await fetch(`${baseUrl}/api/accounts/${account.id}/move`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ parentId: account.id }),
            })
            const json = await res.json()

            expect(res.status).toBe(400)
            expect(json.status).toBe('error')
            expect(json.message).toContain('Cannot move account under itself or one of its descendants')
        })

        it('should reject moving an account under one of its descendants (prevent circular hierarchies) with 400', async () => {
            const root = await prisma.account.create({
                data: { code: '1000', name: 'Assets' },
            })
            const child = await prisma.account.create({
                data: { code: '1100', name: 'Current Assets', parentId: root.id },
            })
            const grandchild = await prisma.account.create({
                data: { code: '1110', name: 'Cash', parentId: child.id },
            })

            // Attempt to move root under its grandchild
            const res = await fetch(`${baseUrl}/api/accounts/${root.id}/move`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ parentId: grandchild.id }),
            })
            const json = await res.json()

            expect(res.status).toBe(400)
            expect(json.status).toBe('error')
            expect(json.message).toContain('Cannot move account under itself or one of its descendants')
        })

        it('should return 400 when moving to a non-existent parent account', async () => {
            const account = await prisma.account.create({
                data: { code: '1000', name: 'Assets' },
            })

            const res = await fetch(`${baseUrl}/api/accounts/${account.id}/move`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ parentId: 'c123456789012345678901234' }),
            })
            const json = await res.json()

            expect(res.status).toBe(400)
            expect(json.status).toBe('error')
            expect(json.message).toContain('Parent account with ID')
        })

        it('should return 404 when moving a non-existent account', async () => {
            const res = await fetch(`${baseUrl}/api/accounts/non-existent-id/move`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ parentId: null }),
            })
            const json = await res.json()

            expect(res.status).toBe(404)
            expect(json.status).toBe('error')
        })
    })
})
