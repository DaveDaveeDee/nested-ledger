import { Router } from 'express'
import { z } from 'zod'
import { validate } from '../middleware/validate'
import * as accountController from '../controllers/account.controller'

const router = Router()

export const createAccountSchema = z.object({
    code: z.string().min(1, 'Account code is required').trim(),
    name: z.string().min(1, 'Account name is required').trim(),
    parentId: z.string().cuid('Invalid parent account ID').nullable().optional(),
})

export const accountParamsSchema = z.object({
    id: z.string().min(1, 'Account ID is required'),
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

export default router
