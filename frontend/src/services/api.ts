import type { Account, CreateAccountInput, CreateLedgerEntryInput, LedgerEntry, ApiResponse, JournalEntry, CreateJournalEntryInput } from '../types'

export class ApiError extends Error {
    public status?: number
    public errors?: Array<{ field: string; message: string }>

    constructor(message: string, status?: number, errors?: Array<{ field: string; message: string }>) {
        super(message)
        this.name = 'ApiError'
        this.status = status
        this.errors = errors
    }
}

const handleResponse = async <T>(response: Response): Promise<T> => {
    let json: ApiResponse<T> | null = null

    try {
        json = await response.json()
    } catch {
        // Response is not JSON
    }

    if (!response.ok) {
        const errorMessage = json?.message || `Request failed with status ${response.status}`
        throw new ApiError(errorMessage, response.status, json?.errors)
    }

    if (json && json.data !== undefined) {
        return json.data
    }

    return json as unknown as T
}

export const fetchAccounts = async (): Promise<Account[]> => {
    try {
        const response = await fetch('/api/accounts')
        return await handleResponse<Account[]>(response)
    } catch (err) {
        if (err instanceof ApiError) {
            throw err
        }
        throw new ApiError('Unable to connect to the server. Please check your network connection.')
    }
}

export const fetchAccountById = async (id: string): Promise<Account> => {
    try {
        const response = await fetch(`/api/accounts/${encodeURIComponent(id)}`)
        return await handleResponse<Account>(response)
    } catch (err) {
        if (err instanceof ApiError) {
            throw err
        }
        throw new ApiError('Unable to connect to the server. Please check your network connection.')
    }
}

export const createAccount = async (input: CreateAccountInput): Promise<Account> => {
    try {
        const response = await fetch('/api/accounts', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                code: input.code.trim(),
                name: input.name.trim(),
                parentId: input.parentId || null,
            }),
        })
        return await handleResponse<Account>(response)
    } catch (err) {
        if (err instanceof ApiError) {
            throw err
        }
        throw new ApiError('Unable to connect to the server. Please check your network connection.')
    }
}

export const archiveAccount = async (id: string): Promise<Account> => {
    try {
        const response = await fetch(`/api/accounts/${encodeURIComponent(id)}/archive`, {
            method: 'POST',
        })
        return await handleResponse<Account>(response)
    } catch (err) {
        if (err instanceof ApiError) {
            throw err
        }
        throw new ApiError('Unable to connect to the server. Please check your network connection.')
    }
}

export const restoreAccount = async (id: string): Promise<Account> => {
    try {
        const response = await fetch(`/api/accounts/${encodeURIComponent(id)}/restore`, {
            method: 'POST',
        })
        return await handleResponse<Account>(response)
    } catch (err) {
        if (err instanceof ApiError) {
            throw err
        }
        throw new ApiError('Unable to connect to the server. Please check your network connection.')
    }
}

export const moveAccount = async (id: string, parentId: string | null): Promise<Account> => {
    try {
        const response = await fetch(`/api/accounts/${encodeURIComponent(id)}/move`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                parentId,
            }),
        })
        return await handleResponse<Account>(response)
    } catch (err) {
        if (err instanceof ApiError) {
            throw err
        }
        throw new ApiError('Unable to connect to the server. Please check your network connection.')
    }
}

export const fetchLedgerEntries = async (accountId: string): Promise<LedgerEntry[]> => {
    try {
        const response = await fetch(`/api/accounts/${encodeURIComponent(accountId)}/entries`)
        return await handleResponse<LedgerEntry[]>(response)
    } catch (err) {
        if (err instanceof ApiError) {
            throw err
        }
        throw new ApiError('Unable to connect to the server. Please check your network connection.')
    }
}

export const createLedgerEntry = async (
    accountId: string,
    input: CreateLedgerEntryInput
): Promise<LedgerEntry> => {
    try {
        const response = await fetch(`/api/accounts/${encodeURIComponent(accountId)}/entries`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                amount: input.amount,
                description: input.description.trim(),
            }),
        })
        return await handleResponse<LedgerEntry>(response)
    } catch (err) {
        if (err instanceof ApiError) {
            throw err
        }
        throw new ApiError('Unable to connect to the server. Please check your network connection.')
    }
}

export const fetchJournalEntries = async (accountId?: string): Promise<JournalEntry[]> => {
    try {
        const url = accountId
            ? `/api/journal-entries?accountId=${encodeURIComponent(accountId)}`
            : '/api/journal-entries'
        const response = await fetch(url)
        return await handleResponse<JournalEntry[]>(response)
    } catch (err) {
        if (err instanceof ApiError) {
            throw err
        }
        throw new ApiError('Unable to connect to the server. Please check your network connection.')
    }
}

export const fetchJournalEntryById = async (id: string): Promise<JournalEntry> => {
    try {
        const response = await fetch(`/api/journal-entries/${encodeURIComponent(id)}`)
        return await handleResponse<JournalEntry>(response)
    } catch (err) {
        if (err instanceof ApiError) {
            throw err
        }
        throw new ApiError('Unable to connect to the server. Please check your network connection.')
    }
}

export const createJournalEntry = async (
    input: CreateJournalEntryInput
): Promise<JournalEntry> => {
    try {
        const response = await fetch('/api/journal-entries', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(input),
        })
        return await handleResponse<JournalEntry>(response)
    } catch (err) {
        if (err instanceof ApiError) {
            throw err
        }
        throw new ApiError('Unable to connect to the server. Please check your network connection.')
    }
}
