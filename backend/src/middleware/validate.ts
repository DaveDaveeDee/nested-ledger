import { Request, Response, NextFunction } from 'express'
import { ZodType, ZodError } from 'zod'

export interface ValidationSchemas {
    body?: ZodType
    params?: ZodType
    query?: ZodType
}

export const validate = (schemas: ValidationSchemas) => {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            if (schemas.params) {
                const parsedParams = await schemas.params.parseAsync(req.params)
                req.params = parsedParams as Record<string, string>
            }
            if (schemas.query) {
                const parsedQuery = await schemas.query.parseAsync(req.query)
                req.query = parsedQuery as Record<string, string | string[] | undefined>
            }
            if (schemas.body) {
                req.body = await schemas.body.parseAsync(req.body)
            }
            next()
        } catch (error) {
            if (error instanceof ZodError) {
                res.status(400).json({
                    status: 'error',
                    message: 'Validation failed',
                    errors: error.issues.map((issue) => ({
                        field: issue.path.join('.'),
                        message: issue.message,
                    })),
                })
                return
            }
            next(error)
        }
    }
}
