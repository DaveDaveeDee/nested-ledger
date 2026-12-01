import { Request, Response, NextFunction } from 'express'
import * as accountService from '../services/account.service'

export const getAllAccounts = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const accounts = await accountService.getAllAccounts()
        res.status(200).json({
            status: 'success',
            data: accounts,
        })
    } catch (error) {
        next(error)
    }
}

export const getAccountById = async (req: Request<{ id: string }>, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { id } = req.params
        const account = await accountService.getAccountById(id)
        res.status(200).json({
            status: 'success',
            data: account,
        })
    } catch (error) {
        next(error)
    }
}

export const createAccount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const account = await accountService.createAccount(req.body)
        res.status(201).json({
            status: 'success',
            data: account,
        })
    } catch (error) {
        next(error)
    }
}
