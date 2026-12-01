import { Router } from 'express'
import { z } from 'zod'
import { validate } from '../middleware/validate'
import * as journalEntryController from '../controllers/journal-entry.controller'

const router = Router()

export const createJournalLineSchema = z.object({
    accountId: z.string().min(1, 'Account ID is required'),
    amount: z
        .number()
        .int('Amount must be an integer')
        .positive('Amount must be a positive integer'),
    type: z.union([z.literal('DEBIT'), z.literal('CREDIT')]),
})

export const createJournalEntrySchema = z
    .object({
        description: z.string().trim().min(1, 'Description is required'),
        transactionDate: z.string().optional(),
        lines: z
            .array(createJournalLineSchema)
            .min(2, 'A journal entry must contain at least 2 lines'),
    })
    .refine(
        (data) => {
            const debits = data.lines
                .filter((l) => l.type === 'DEBIT')
                .reduce((sum, l) => sum + l.amount, 0)
            const credits = data.lines
                .filter((l) => l.type === 'CREDIT')
                .reduce((sum, l) => sum + l.amount, 0)
            return debits === credits
        },
        {
            message: 'Total debits must equal total credits',
            path: ['lines'],
        }
    )

export const journalEntryParamsSchema = z.object({
    id: z.string().min(1, 'Journal entry ID is required'),
})

router.get('/', journalEntryController.getJournalEntries)
router.get(
    '/:id',
    validate({ params: journalEntryParamsSchema }),
    journalEntryController.getJournalEntryById
)
router.post(
    '/',
    validate({ body: createJournalEntrySchema }),
    journalEntryController.createJournalEntry
)

export default router
