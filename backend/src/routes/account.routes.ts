import { Router } from 'express'
import { z } from 'zod'
import { validate } from '../middleware/validate'
import * as accountController from '../controllers/account.controller'
import * as ledgerEntryController from '../controllers/ledger-entry.controller'

const router = Router()

export const createAccountSchema = z.object({
    code: z.string().min(1, 'Account code is required').trim(),
    name: z.string().min(1, 'Account name is required').trim(),
    parentId: z.string().cuid('Invalid parent account ID').nullable().optional(),
})

export const moveAccountSchema = z.object({
    parentId: z.string().cuid('Invalid parent account ID').nullable(),
})

export const accountParamsSchema = z.object({
    id: z.string().min(1, 'Account ID is required'),
})

export const createLedgerEntrySchema = z.object({
    amount: z
        .number()
        .int('Amount must be an integer')
        .refine((val) => val !== 0, {
            message: 'Amount must not be zero',
        }),
    description: z.string().trim().min(1, 'Description is required'),
})

router.get('/', accountController.getAllAccounts)
router.get(
    '/:id',
    validate({ params: accountParamsSchema }),
    accountController.getAccountById
)
router.post(
    '/',
    validate({ body: createAccountSchema }),
    accountController.createAccount
)

router.post(
    '/:id/archive',
    validate({ params: accountParamsSchema }),
    accountController.archiveAccount
)
router.post(
    '/:id/restore',
    validate({ params: accountParamsSchema }),
    accountController.restoreAccount
)

router.patch(
    '/:id/move',
    validate({
        params: accountParamsSchema,
        body: moveAccountSchema,
    }),
    accountController.moveAccount
)

router.patch(
    '/:id',
    validate({
        params: accountParamsSchema,
        body: moveAccountSchema,
    }),
    accountController.moveAccount
)

router.get(
    '/:id/entries',
    validate({ params: accountParamsSchema }),
    ledgerEntryController.getEntriesByAccountId
)
router.post(
    '/:id/entries',
    validate({
        params: accountParamsSchema,
        body: createLedgerEntrySchema,
    }),
    ledgerEntryController.createLedgerEntry
)

export default router
