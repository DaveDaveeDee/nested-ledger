import express from 'express'
import cors from 'cors'
import healthRouter from './routes/health.routes'

const app = express()

// Middleware
app.use(cors())
app.use(express.json())

// API routes
app.use('/api', healthRouter)

// Handle unknown routes
app.use((_req, res) => {
    res.status(404).json({
        status: 'error',
        message: 'Route not found',
    })
})

// Global error handler
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(error)

    res.status(500).json({
        status: 'error',
        message: 'Internal server error',
    })
})

export default app
