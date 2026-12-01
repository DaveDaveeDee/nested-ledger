import express from 'express'
import cors from 'cors'
import healthRouter from './routes/health.routes'
import accountRouter from './routes/account.routes'
import journalEntryRouter from './routes/journal-entry.routes'
import { AppError } from './errors/app-error'
import { Prisma } from '@prisma/client'

const app = express()

// Middleware
app.use(cors())
app.use(express.json())

// API routes
app.use('/api', healthRouter)
app.use('/api/accounts', accountRouter)
app.use('/api/journal-entries', journalEntryRouter)

// Handle unknown routes
app.use((_req, res) => {
    res.status(404).json({
        status: 'error',
        message: 'Route not found',
    })
})

// Global error handler
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (error instanceof AppError) {
        res.status(error.statusCode).json({
            status: 'error',
            message: error.message,
        })
        return
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
            res.status(409).json({
                status: 'error',
                message: 'An account with this code already exists',
            })
            return
        }
    }

    console.error(error)

    res.status(500).json({
        status: 'error',
        message: 'Internal server error',
    })
})

export default app
