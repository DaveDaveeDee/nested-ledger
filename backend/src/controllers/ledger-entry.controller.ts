import { Request, Response, NextFunction } from 'express'
import * as ledgerEntryService from '../services/ledger-entry.service'

export const getEntriesByAccountId = async (
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const { id } = req.params
        const entries = await ledgerEntryService.getEntriesByAccountId(id)
        res.status(200).json({
            status: 'success',
            data: entries,
        })
    } catch (error) {
        next(error)
    }
}

export const createLedgerEntry = async (
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const { id } = req.params
        const entry = await ledgerEntryService.createLedgerEntry(id, req.body)
        res.status(201).json({
            status: 'success',
            data: entry,
        })
    } catch (error) {
        next(error)
    }
}
