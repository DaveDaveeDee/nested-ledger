import type { CreateJournalLineInput, JournalLineType } from '../types'

/**
 * Generates two balanced journal lines for an automatic counter-posting transaction.
 * - Primary account gets the selected debit/credit type.
 * - Counter-account gets the opposite type with the identical amount.
 */
export function generateCounterPostingLines(
    primaryAccountId: string,
    counterAccountId: string,
    amountOre: number,
    primaryType: JournalLineType
): CreateJournalLineInput[] {
    const counterType: JournalLineType = primaryType === 'DEBIT' ? 'CREDIT' : 'DEBIT'

    return [
        {
            accountId: primaryAccountId,
            type: primaryType,
            amount: amountOre,
        },
        {
            accountId: counterAccountId,
            type: counterType,
            amount: amountOre,
        },
    ]
}
