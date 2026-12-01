import React, { useState, useMemo, useEffect } from 'react'
import type { Account, AccountTreeNode, JournalEntry, JournalLineType } from '../../types'
import { formatOreToSek, parsePositiveSekToOre } from '../../utils/currency'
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

    // If selectedAccount changes to another leaf account, optionally update line 1 if empty
    useEffect(() => {
        if (selectedAccount && selectedAccount.subAccounts.length === 0 && !selectedAccount.archivedAt) {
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

    // Live validation & totals calculation
    const summary = useMemo(() => {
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

    const handleSubmit = async (e: React.FormEvent) => {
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

            <form onSubmit={handleSubmit} noValidate>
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
                            <span className="balance-stat-val">{formatOreToSek(summary.totalDebits)}</span>
                        </div>
                        <div className="balance-stat-item">
                            <span className="balance-stat-label">Total Credits:</span>
                            <span className="balance-stat-val">{formatOreToSek(summary.totalCredits)}</span>
                        </div>
                    </div>

                    <div>
                        {summary.isBalanced ? (
                            <span className="balance-status-badge badge-balanced">
                                ✓ Balanced
                            </span>
                        ) : (
                            <span className="balance-status-badge badge-unbalanced">
                                ⚠ Diff: {formatOreToSek(summary.difference)}
                            </span>
                        )}
                    </div>
                </div>

                <div className="form-actions-right">
                    <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={submitting || !summary.isBalanced}
                    >
                        {submitting ? 'Posting...' : 'Post Journal Entry'}
                    </button>
                </div>
            </form>
        </div>
    )
}
