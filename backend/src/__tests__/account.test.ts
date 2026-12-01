import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import app from '../app'
import prisma from '../config/prisma'
import { Server } from 'http'

let server: Server
let baseUrl: string

const clearDatabase = async () => {
    await prisma.ledgerEntry.deleteMany()
    await prisma.account.updateMany({ data: { parentId: null } })
    await prisma.account.deleteMany()
}

beforeEach(async () => {
    await clearDatabase()
})

afterAll(async () => {
    await clearDatabase()
    await prisma.$disconnect()
    if (server) {
        await new Promise((resolve) => server.close(resolve))
    }
})

describe('Account API', () => {
    beforeEach(async () => {
        if (!server) {
            await new Promise<void>((resolve) => {
                server = app.listen(0, () => {
                    const address = server.address()
                    if (address && typeof address === 'object') {
                        baseUrl = `http://localhost:${address.port}`
                    }
                    resolve()
                })
            })
        }
    })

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
})
