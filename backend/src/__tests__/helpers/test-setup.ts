import { Server } from 'http'
import app from '../../app'
import prisma from '../../config/prisma'

let server: Server | null = null
let baseUrl = ''

export const clearDatabase = async (): Promise<void> => {
    await prisma.journalLine.deleteMany()
    await prisma.journalEntry.deleteMany()
    await prisma.ledgerEntry.deleteMany()
    await prisma.account.updateMany({ data: { parentId: null } })
    await prisma.account.deleteMany()
}

export const startTestServer = async (): Promise<string> => {
    if (!server) {
        await new Promise<void>((resolve) => {
            server = app.listen(0, () => {
                const address = server!.address()
                if (address && typeof address === 'object') {
                    baseUrl = `http://localhost:${address.port}`
                }
                resolve()
            })
        })
    }
    return baseUrl
}

export const stopTestServer = async (): Promise<void> => {
    if (server) {
        await new Promise((resolve) => server!.close(resolve))
        server = null
    }
}
