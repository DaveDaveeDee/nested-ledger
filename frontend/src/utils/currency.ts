/**
 * Formats an amount in integer öre to a user-friendly SEK string (e.g. 12345 öre -> "123,45 SEK").
 */
export const formatOreToSek = (amountInOre: number): string => {
    const isNegative = amountInOre < 0
    const absOre = Math.abs(amountInOre)
    const whole = Math.floor(absOre / 100)
    const fraction = (absOre % 100).toString().padStart(2, '0')

    const formattedWhole = whole.toLocaleString('sv-SE')
    const formatted = `${formattedWhole},${fraction} SEK`

    return isNegative ? `-${formatted}` : formatted
}

/**
 * Parses user input in SEK (e.g., "150.50", "150,50", "-25", "0.99") into integer öre.
 * Throws an Error with a helpful message if invalid.
 */
export const parseSekToOre = (input: string): number => {
    const trimmed = input.trim()
    if (!trimmed) {
        throw new Error('Please enter an amount.')
    }

    // Match optional minus, digits, optional decimal comma or period, and 1-2 decimal digits
    const regex = /^-?\d+([.,]\d{1,2})?$/
    if (!regex.test(trimmed)) {
        throw new Error('Invalid amount format. Use e.g. 100, 100.50, or -50.00 (maximum 2 decimals).')
    }

    const isNegative = trimmed.startsWith('-')
    const cleanNumber = isNegative ? trimmed.slice(1) : trimmed

    const [wholePart, fracPart = ''] = cleanNumber.split(/[.,]/)

    const whole = parseInt(wholePart, 10)
    const fraction = parseInt(fracPart.padEnd(2, '0'), 10)

    if (!Number.isSafeInteger(whole)) {
        throw new Error('Amount is too large.')
    }

    const totalOre = whole * 100 + fraction
    const signedOre = isNegative ? -totalOre : totalOre

    if (!Number.isSafeInteger(signedOre)) {
        throw new Error('Amount is too large.')
    }

    if (signedOre === 0) {
        throw new Error('Amount cannot be zero.')
    }

    return signedOre
}

/**
 * Parses user input in SEK into positive integer öre.
 * Throws an Error if invalid, negative, or zero.
 */
export const parsePositiveSekToOre = (input: string): number => {
    const trimmed = input.trim()
    if (!trimmed) {
        throw new Error('Please enter an amount.')
    }

    const regex = /^\d+([.,]\d{1,2})?$/
    if (!regex.test(trimmed)) {
        throw new Error('Invalid amount format. Must be a positive amount (e.g. 100 or 100.50).')
    }

    const [wholePart, fracPart = ''] = trimmed.split(/[.,]/)
    const whole = parseInt(wholePart, 10)
    const fraction = parseInt(fracPart.padEnd(2, '0'), 10)

    if (!Number.isSafeInteger(whole)) {
        throw new Error('Amount is too large.')
    }

    const totalOre = whole * 100 + fraction

    if (!Number.isSafeInteger(totalOre)) {
        throw new Error('Amount is too large.')
    }

    if (totalOre === 0) {
        throw new Error('Amount must be greater than zero.')
    }

    return totalOre
}
