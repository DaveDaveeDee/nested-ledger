import { describe, it, expect } from 'vitest'
import { generateCounterPostingLines } from './journal'

describe('generateCounterPostingLines', () => {
    it('generates counter CREDIT when primary is DEBIT', () => {
        const lines = generateCounterPostingLines('acc-1', 'acc-2', 50000, 'DEBIT')

        expect(lines).toHaveLength(2)
        expect(lines[0].type).toBe('DEBIT')
        expect(lines[1].type).toBe('CREDIT')
    })

    it('generates counter DEBIT when primary is CREDIT', () => {
        const lines = generateCounterPostingLines('acc-1', 'acc-2', 75000, 'CREDIT')

        expect(lines).toHaveLength(2)
        expect(lines[0].type).toBe('CREDIT')
        expect(lines[1].type).toBe('DEBIT')
    })

    it('ensures both lines always have identical amounts', () => {
        const amounts = [1, 100, 50000, 12345678]

        for (const amount of amounts) {
            const debitFirst = generateCounterPostingLines('acc-primary', 'acc-counter', amount, 'DEBIT')
            expect(debitFirst[0].amount).toBe(amount)
            expect(debitFirst[1].amount).toBe(amount)
            expect(debitFirst[0].amount).toBe(debitFirst[1].amount)

            const creditFirst = generateCounterPostingLines('acc-primary', 'acc-counter', amount, 'CREDIT')
            expect(creditFirst[0].amount).toBe(amount)
            expect(creditFirst[1].amount).toBe(amount)
            expect(creditFirst[0].amount).toBe(creditFirst[1].amount)
        }
    })

    it('preserves both account IDs correctly', () => {
        const primaryId = 'account-1930'
        const counterId = 'account-4000'

        const lines = generateCounterPostingLines(primaryId, counterId, 10000, 'DEBIT')

        expect(lines[0].accountId).toBe(primaryId)
        expect(lines[1].accountId).toBe(counterId)
    })
})
