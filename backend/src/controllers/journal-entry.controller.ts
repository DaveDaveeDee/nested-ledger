import { Request, Response, NextFunction } from 'express'
import * as journalEntryService from '../services/journal-entry.service'

export const getJournalEntries = async (
    req: Request<{}, {}, {}, { accountId?: string }>,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const { accountId } = req.query
        const entries = await journalEntryService.getJournalEntries(accountId)
        res.status(200).json({
            status: 'success',
            data: entries,
        })
    } catch (error) {
        next(error)
    }
}

export const getJournalEntryById = async (
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const { id } = req.params
        const entry = await journalEntryService.getJournalEntryById(id)
        res.status(200).json({
            status: 'success',
            data: entry,
        })
    } catch (error) {
        next(error)
    }
}

export const createJournalEntry = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const entry = await journalEntryService.createJournalEntry(req.body)
        res.status(201).json({
            status: 'success',
            data: entry,
        })
    } catch (error) {
        next(error)
    }
}
