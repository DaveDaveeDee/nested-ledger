import React, { useState, useMemo, useEffect } from 'react'
import type { Account, AccountTreeNode, JournalEntry, JournalLineType } from '../../types'
import { formatOreToSek, parsePositiveSekToOre } from '../../utils/currency'
import { generateCounterPostingLines } from '../../utils/journal'
import { createJournalEntry, ApiError } from '../../services/api'

interface JournalEntryFormProps {
    accounts: Account[]
    selectedAccount: AccountTreeNode | null
    onEntryCreated: (entry: JournalEntry) => void
}

interface FormLine {
    id: string
    accountId: string
    type: JournalLineType
    amountStr: string
}

let nextLineId = 1

export const JournalEntryForm: React.FC<JournalEntryFormProps> = ({
    accounts,
    selectedAccount,
    onEntryCreated,
}) => {
    const todayStr = useMemo(() => new Date().toISOString().split('T')[0], [])
    const [entryMode, setEntryMode] = useState<'simple' | 'multiline'>('simple')

    const [description, setDescription] = useState('')
    const [transactionDate, setTransactionDate] = useState(todayStr)
    const [submitting, setSubmitting] = useState(false)
    const [clientError, setClientError] = useState<string | null>(null)
    const [apiError, setApiError] = useState<string | null>(null)
    const [successMsg, setSuccessMsg] = useState<string | null>(null)

    // Calculate active leaf accounts
    const activeLeafAccounts = useMemo(() => {
        const parentIdSet = new Set(accounts.map((a) => a.parentId).filter(Boolean))
        return accounts
            .filter((a) => !parentIdSet.has(a.id) && !a.archivedAt)
            .sort((a, b) => a.code.localeCompare(b.code))
    }, [accounts])

    const isCurrentAccountLeaf = selectedAccount
        ? selectedAccount.subAccounts.length === 0 && !selectedAccount.archivedAt
        : false

    // Simple Form State (automatic counter-posting)
    const [primaryAccountId, setPrimaryAccountId] = useState<string>(() => {
        if (isCurrentAccountLeaf && selectedAccount) return selectedAccount.id
        return activeLeafAccounts[0]?.id || ''
    })
    const [counterAccountId, setCounterAccountId] = useState<string>(() => {
        const initialPrimary = (isCurrentAccountLeaf && selectedAccount)
            ? selectedAccount.id
            : activeLeafAccounts[0]?.id || ''
        return activeLeafAccounts.find((a) => a.id !== initialPrimary)?.id || ''
    })
    const [primaryType, setPrimaryType] = useState<JournalLineType>('DEBIT')
    const [simpleAmountStr, setSimpleAmountStr] = useState<string>('')

    // Multi-line Form State
    const [lines, setLines] = useState<FormLine[]>(() => {
        const firstAccountId = isCurrentAccountLeaf && selectedAccount
            ? selectedAccount.id
            : activeLeafAccounts[0]?.id || ''
        const secondAccountId = activeLeafAccounts.find((a) => a.id !== firstAccountId)?.id || ''

        return [
            { id: `line-${nextLineId++}`, accountId: firstAccountId, type: 'DEBIT', amountStr: '' },
            { id: `line-${nextLineId++}`, accountId: secondAccountId, type: 'CREDIT', amountStr: '' },
        ]
    })

    // Sync selected account with primary account / line 1 when selected account changes
    useEffect(() => {
        if (selectedAccount && selectedAccount.subAccounts.length === 0 && !selectedAccount.archivedAt) {
            setPrimaryAccountId(selectedAccount.id)
            setLines((prev) => {
                if (prev.length >= 2 && !prev[0].amountStr) {
                    return [
                        { ...prev[0], accountId: selectedAccount.id },
                        ...prev.slice(1),
                    ]
                }
                return prev
            })
        }
    }, [selectedAccount])

    // Adjust counterAccountId if it conflicts with primaryAccountId
    useEffect(() => {
        if (primaryAccountId && primaryAccountId === counterAccountId) {
            const alternate = activeLeafAccounts.find((a) => a.id !== primaryAccountId)
            if (alternate) {
                setCounterAccountId(alternate.id)
            }
        }
    }, [primaryAccountId, counterAccountId, activeLeafAccounts])

    const handleAddLine = () => {
        setLines((prev) => [
            ...prev,
            {
                id: `line-${nextLineId++}`,
                accountId: activeLeafAccounts[0]?.id || '',
                type: 'CREDIT',
                amountStr: '',
            },
        ])
    }

    const handleRemoveLine = (idToRemove: string) => {
        if (lines.length <= 2) return
        setLines((prev) => prev.filter((l) => l.id !== idToRemove))
    }

    const handleLineChange = (
        id: string,
        field: 'accountId' | 'type' | 'amountStr',
        value: string
    ) => {
        setLines((prev) =>
            prev.map((l) => (l.id === id ? { ...l, [field]: value } : l))
        )
    }

    // Live validation & totals calculation for multi-line form
    const multiLineSummary = useMemo(() => {
        let debits = 0
        let credits = 0
        let hasIncomplete = false
        let parseError: string | null = null

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i]
            if (!line.accountId) {
                hasIncomplete = true
                continue
            }
            if (!line.amountStr.trim()) {
                hasIncomplete = true
                continue
            }
            try {
                const ore = parsePositiveSekToOre(line.amountStr)
                if (line.type === 'DEBIT') {
                    debits += ore
                } else {
                    credits += ore
                }
            } catch (err: unknown) {
                hasIncomplete = true
                if (!parseError && err instanceof Error) {
                    parseError = `Line ${i + 1}: ${err.message}`
                }
            }
        }

        const diff = Math.abs(debits - credits)
        const isBalanced = debits > 0 && credits > 0 && debits === credits && !hasIncomplete && !parseError

        return {
            totalDebits: debits,
            totalCredits: credits,
            difference: diff,
            isBalanced,
            hasIncomplete,
            parseError,
        }
    }, [lines])

    // Live validation for simple form
    const simpleSummary = useMemo(() => {
        if (!simpleAmountStr.trim()) {
            return { parsedOre: null, isValid: false, error: null }
        }
        try {
            const ore = parsePositiveSekToOre(simpleAmountStr)
            const isValid = ore > 0 && Boolean(primaryAccountId) && Boolean(counterAccountId) && primaryAccountId !== counterAccountId
            return { parsedOre: ore, isValid, error: null }
        } catch (err: unknown) {
            return { parsedOre: null, isValid: false, error: err instanceof Error ? err.message : 'Invalid amount' }
        }
    }, [simpleAmountStr, primaryAccountId, counterAccountId])

    // Find account info for simple preview
    const primaryAccountObj = useMemo(
        () => activeLeafAccounts.find((a) => a.id === primaryAccountId),
        [activeLeafAccounts, primaryAccountId]
    )
    const counterAccountObj = useMemo(
        () => activeLeafAccounts.find((a) => a.id === counterAccountId),
        [activeLeafAccounts, counterAccountId]
    )

    const handleSimpleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (submitting) return

        setClientError(null)
        setApiError(null)
        setSuccessMsg(null)

        if (!description.trim()) {
            setClientError('Please enter a description for the journal entry.')
            return
        }

        if (!transactionDate) {
            setClientError('Please select a transaction date.')
            return
        }

        if (!primaryAccountId) {
            setClientError('Please select a primary account.')
            return
        }

        if (!counterAccountId) {
            setClientError('Please select a counter-account.')
            return
        }

        if (primaryAccountId === counterAccountId) {
            setClientError('Primary account and counter-account must be different accounts.')
            return
        }

        let amountOre: number
        try {
            amountOre = parsePositiveSekToOre(simpleAmountStr)
        } catch (err: unknown) {
            setClientError(err instanceof Error ? err.message : 'Invalid amount')
            return
        }

        const generatedLines = generateCounterPostingLines(
            primaryAccountId,
            counterAccountId,
            amountOre,
            primaryType
        )

        setSubmitting(true)

        try {
            const entry = await createJournalEntry({
                description: description.trim(),
                transactionDate,
                lines: generatedLines,
            })

            setDescription('')
            setSimpleAmountStr('')
            setSuccessMsg('Journal entry posted successfully with automatic counter-posting!')
            setTimeout(() => setSuccessMsg(null), 4000)
            onEntryCreated(entry)
        } catch (err) {
            if (err instanceof ApiError) {
                setApiError(err.message)
            } else {
                setApiError('Failed to record journal entry. Please try again.')
            }
        } finally {
            setSubmitting(false)
        }
    }

    const handleMultiLineSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (submitting) return

        setClientError(null)
        setApiError(null)
        setSuccessMsg(null)

        if (!description.trim()) {
            setClientError('Please enter a description for the journal entry.')
            return
        }

        if (!transactionDate) {
            setClientError('Please select a transaction date.')
            return
        }

        if (lines.length < 2) {
            setClientError('A journal entry must contain at least 2 lines.')
            return
        }

        // Validate each line
        const parsedLines: Array<{ accountId: string; amount: number; type: JournalLineType }> = []
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i]
            if (!line.accountId) {
                setClientError(`Line ${i + 1}: Please select an account.`)
                return
            }
            try {
                const amountOre = parsePositiveSekToOre(line.amountStr)
                parsedLines.push({
                    accountId: line.accountId,
                    amount: amountOre,
                    type: line.type,
                })
            } catch (err: unknown) {
                setClientError(`Line ${i + 1}: ${err instanceof Error ? err.message : 'Invalid amount'}`)
                return
            }
        }

        const totalD = parsedLines.filter((l) => l.type === 'DEBIT').reduce((sum, l) => sum + l.amount, 0)
        const totalC = parsedLines.filter((l) => l.type === 'CREDIT').reduce((sum, l) => sum + l.amount, 0)

        if (totalD !== totalC) {
            setClientError(
                `Entry is unbalanced! Total Debits (${formatOreToSek(totalD)}) must equal Total Credits (${formatOreToSek(totalC)}). Difference: ${formatOreToSek(Math.abs(totalD - totalC))}.`
            )
            return
        }

        setSubmitting(true)

        try {
            const entry = await createJournalEntry({
                description: description.trim(),
                transactionDate,
                lines: parsedLines,
            })

            setDescription('')
            setLines((prev) =>
                prev.map((l) => ({ ...l, amountStr: '' }))
            )
            setSuccessMsg('Journal entry posted successfully!')
            setTimeout(() => setSuccessMsg(null), 4000)
            onEntryCreated(entry)
        } catch (err) {
            if (err instanceof ApiError) {
                setApiError(err.message)
            } else {
                setApiError('Failed to record journal entry. Please try again.')
            }
        } finally {
            setSubmitting(false)
        }
    }

    if (activeLeafAccounts.length < 2) {
        return (
            <div className="card journal-form-card">
                <div className="card-header">
                    <h3>New Journal Entry</h3>
                </div>
                <div className="alert alert-info">
                    <strong>Notice:</strong> You need at least 2 active leaf accounts in your chart of accounts to post double-entry transactions.
                </div>
            </div>
        )
    }

    return (
        <div className="card journal-form-card">
            <div className="card-header">
                <h3>New Journal Entry (Verification)</h3>
            </div>

            <div style={{ padding: '16px 20px 0 20px' }}>
                <div className="form-mode-tabs" role="tablist">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={entryMode === 'simple'}
                        className={`form-mode-tab ${entryMode === 'simple' ? 'active' : ''}`}
                        onClick={() => {
                            setEntryMode('simple')
                            setClientError(null)
                        }}
                    >
                        ⚡ Simple Entry (Counter-posting)
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={entryMode === 'multiline'}
                        className={`form-mode-tab ${entryMode === 'multiline' ? 'active' : ''}`}
                        onClick={() => {
                            setEntryMode('multiline')
                            setClientError(null)
                        }}
                    >
                        📑 Multi-line Entry (Manual)
                    </button>
                </div>
            </div>

            {entryMode === 'simple' ? (
                <form onSubmit={handleSimpleSubmit} noValidate>
                    {apiError && (
                        <div className="alert alert-error">
                            <span>{apiError}</span>
                        </div>
                    )}
                    {clientError && (
                        <div className="alert alert-error">
                            <span>{clientError}</span>
                        </div>
                    )}
                    {successMsg && (
                        <div className="alert alert-success">
                            <span>{successMsg}</span>
                        </div>
                    )}

                    <div className="form-row">
                        <div className="form-group flex-2">
                            <label htmlFor="simple-journal-description">
                                Description <span className="required-star">*</span>
                            </label>
                            <input
                                id="simple-journal-description"
                                type="text"
                                className="form-control"
                                placeholder="e.g. Customer payment, Office stationery, Bank transfer"
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                disabled={submitting}
                            />
                        </div>

                        <div className="form-group flex-1">
                            <label htmlFor="simple-journal-date">
                                Transaction Date <span className="required-star">*</span>
                            </label>
                            <input
                                id="simple-journal-date"
                                type="date"
                                className="form-control"
                                value={transactionDate}
                                onChange={(e) => setTransactionDate(e.target.value)}
                                disabled={submitting}
                            />
                        </div>
                    </div>

                    <div className="form-row">
                        <div className="form-group flex-2">
                            <label htmlFor="primary-account-select">
                                Primary Account <span className="required-star">*</span>
                            </label>
                            <select
                                id="primary-account-select"
                                className="form-control"
                                value={primaryAccountId}
                                onChange={(e) => setPrimaryAccountId(e.target.value)}
                                disabled={submitting}
                            >
                                {activeLeafAccounts.map((acc) => (
                                    <option key={acc.id} value={acc.id}>
                                        {acc.code} - {acc.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="form-group flex-1">
                            <label>
                                Primary Account Action <span className="required-star">*</span>
                            </label>
                            <div className="type-radio-group">
                                <label className="type-radio-label">
                                    <input
                                        type="radio"
                                        name="primaryType"
                                        value="DEBIT"
                                        checked={primaryType === 'DEBIT'}
                                        onChange={() => setPrimaryType('DEBIT')}
                                        disabled={submitting}
                                    />
                                    <span>Debit</span>
                                </label>
                                <label className="type-radio-label">
                                    <input
                                        type="radio"
                                        name="primaryType"
                                        value="CREDIT"
                                        checked={primaryType === 'CREDIT'}
                                        onChange={() => setPrimaryType('CREDIT')}
                                        disabled={submitting}
                                    />
                                    <span>Credit</span>
                                </label>
                            </div>
                        </div>
                    </div>

                    <div className="form-row">
                        <div className="form-group flex-2">
                            <label htmlFor="counter-account-select">
                                Counter-Account <span className="required-star">*</span>
                            </label>
                            <select
                                id="counter-account-select"
                                className="form-control"
                                value={counterAccountId}
                                onChange={(e) => setCounterAccountId(e.target.value)}
                                disabled={submitting}
                            >
                                {activeLeafAccounts.map((acc) => (
                                    <option
                                        key={acc.id}
                                        value={acc.id}
                                        disabled={acc.id === primaryAccountId}
                                    >
                                        {acc.code} - {acc.name} {acc.id === primaryAccountId ? '(Selected as Primary)' : ''}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="form-group flex-1">
                            <label htmlFor="simple-amount-input">
                                Amount (SEK) <span className="required-star">*</span>
                            </label>
                            <input
                                id="simple-amount-input"
                                type="text"
                                className="form-control"
                                placeholder="e.g. 500.00"
                                value={simpleAmountStr}
                                onChange={(e) => setSimpleAmountStr(e.target.value)}
                                disabled={submitting}
                            />
                        </div>
                    </div>

                    {/* Automatic Preview Box */}
                    <div className="counter-posting-preview">
                        <div className="counter-posting-preview-title">
                            ⚡ Automatically Generated Journal Lines (Balanced)
                        </div>
                        <div className="counter-posting-preview-lines">
                            <div className="counter-posting-preview-line">
                                <span className="counter-posting-preview-account">
                                    1. Primary: {primaryAccountObj ? `${primaryAccountObj.code} - ${primaryAccountObj.name}` : 'Select account'}
                                </span>
                                <div>
                                    <span className={primaryType === 'DEBIT' ? 'type-badge-debit' : 'type-badge-credit'} style={{ marginRight: '8px' }}>
                                        {primaryType}
                                    </span>
                                    <strong>{simpleSummary.parsedOre ? formatOreToSek(simpleSummary.parsedOre) : '0.00 SEK'}</strong>
                                </div>
                            </div>
                            <div className="counter-posting-preview-line">
                                <span className="counter-posting-preview-account">
                                    2. Counter: {counterAccountObj ? `${counterAccountObj.code} - ${counterAccountObj.name}` : 'Select counter-account'}
                                </span>
                                <div>
                                    <span className={primaryType === 'DEBIT' ? 'type-badge-credit' : 'type-badge-debit'} style={{ marginRight: '8px' }}>
                                        {primaryType === 'DEBIT' ? 'CREDIT' : 'DEBIT'}
                                    </span>
                                    <strong>{simpleSummary.parsedOre ? formatOreToSek(simpleSummary.parsedOre) : '0.00 SEK'}</strong>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="form-actions-right">
                        <button
                            type="submit"
                            className="btn btn-primary"
                            disabled={submitting || !simpleSummary.isValid || !description.trim()}
                        >
                            {submitting ? 'Posting...' : 'Post Entry'}
                        </button>
                    </div>
                </form>
            ) : (
                <form onSubmit={handleMultiLineSubmit} noValidate>
                    {apiError && (
                        <div className="alert alert-error">
                            <span>{apiError}</span>
                        </div>
                    )}
                    {clientError && (
                        <div className="alert alert-error">
                            <span>{clientError}</span>
                        </div>
                    )}
                    {successMsg && (
                        <div className="alert alert-success">
                            <span>{successMsg}</span>
                        </div>
                    )}

                    <div className="form-row">
                        <div className="form-group flex-2">
                            <label htmlFor="journal-description">
                                Description <span className="required-star">*</span>
                            </label>
                            <input
                                id="journal-description"
                                type="text"
                                className="form-control"
                                placeholder="e.g. Customer payment for invoice #104, Office supplies"
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                disabled={submitting}
                            />
                        </div>

                        <div className="form-group flex-1">
                            <label htmlFor="journal-date">
                                Transaction Date <span className="required-star">*</span>
                            </label>
                            <input
                                id="journal-date"
                                type="date"
                                className="form-control"
                                value={transactionDate}
                                onChange={(e) => setTransactionDate(e.target.value)}
                                disabled={submitting}
                            />
                        </div>
                    </div>

                    <div className="journal-lines-container">
                        <div className="journal-lines-header">
                            <span className="journal-lines-title">Journal Lines (at least 2 required)</span>
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={handleAddLine}
                                disabled={submitting}
                            >
                                + Add Line
                            </button>
                        </div>

                        <div className="table-responsive">
                            <table className="journal-lines-table">
                                <thead>
                                    <tr>
                                        <th style={{ width: '45%' }}>Account</th>
                                        <th style={{ width: '25%' }}>Type</th>
                                        <th style={{ width: '25%' }}>Amount (SEK)</th>
                                        <th style={{ width: '5%' }}></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {lines.map((line, index) => (
                                        <tr key={line.id}>
                                            <td>
                                                <select
                                                    className="form-control"
                                                    value={line.accountId}
                                                    onChange={(e) =>
                                                        handleLineChange(line.id, 'accountId', e.target.value)
                                                    }
                                                    disabled={submitting}
                                                    aria-label={`Account for line ${index + 1}`}
                                                >
                                                    <option value="" disabled>Select leaf account...</option>
                                                    {activeLeafAccounts.map((acc) => (
                                                        <option key={acc.id} value={acc.id}>
                                                            {acc.code} - {acc.name}
                                                        </option>
                                                    ))}
                                                </select>
                                            </td>
                                            <td>
                                                <select
                                                    className="form-control"
                                                    value={line.type}
                                                    onChange={(e) =>
                                                        handleLineChange(line.id, 'type', e.target.value as JournalLineType)
                                                    }
                                                    disabled={submitting}
                                                    aria-label={`Type for line ${index + 1}`}
                                                >
                                                    <option value="DEBIT">Debit (Debet)</option>
                                                    <option value="CREDIT">Credit (Kredit)</option>
                                                </select>
                                            </td>
                                            <td>
                                                <input
                                                    type="text"
                                                    className="form-control"
                                                    placeholder="e.g. 500.00"
                                                    value={line.amountStr}
                                                    onChange={(e) =>
                                                        handleLineChange(line.id, 'amountStr', e.target.value)
                                                    }
                                                    disabled={submitting}
                                                    aria-label={`Amount for line ${index + 1}`}
                                                />
                                            </td>
                                            <td className="text-right">
                                                {lines.length > 2 && (
                                                    <button
                                                        type="button"
                                                        className="btn-remove-line"
                                                        onClick={() => handleRemoveLine(line.id)}
                                                        title="Remove line"
                                                        aria-label={`Remove line ${index + 1}`}
                                                        disabled={submitting}
                                                    >
                                                        ✕
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="journal-balance-bar">
                        <div className="balance-stats">
                            <div className="balance-stat-item">
                                <span className="balance-stat-label">Total Debits:</span>
                                <span className="balance-stat-val">{formatOreToSek(multiLineSummary.totalDebits)}</span>
                            </div>
                            <div className="balance-stat-item">
                                <span className="balance-stat-label">Total Credits:</span>
                                <span className="balance-stat-val">{formatOreToSek(multiLineSummary.totalCredits)}</span>
                            </div>
                        </div>

                        <div>
                            {multiLineSummary.isBalanced ? (
                                <span className="balance-status-badge badge-balanced">
                                    ✓ Balanced
                                </span>
                            ) : (
                                <span className="balance-status-badge badge-unbalanced">
                                    ⚠ Diff: {formatOreToSek(multiLineSummary.difference)}
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="form-actions-right">
                        <button
                            type="submit"
                            className="btn btn-primary"
                            disabled={submitting || !multiLineSummary.isBalanced}
                        >
                            {submitting ? 'Posting...' : 'Post Journal Entry'}
                        </button>
                    </div>
                </form>
            )}
        </div>
    )
}
