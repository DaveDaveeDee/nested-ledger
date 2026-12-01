import React, { useState } from 'react'
import type { AccountTreeNode, LedgerEntry } from '../../types'
import { parseSekToOre } from '../../utils/currency'
import { createLedgerEntry, ApiError } from '../../services/api'

interface LedgerEntryFormProps {
    account: AccountTreeNode
    onEntryCreated: (entry: LedgerEntry) => void
}

export const LedgerEntryForm: React.FC<LedgerEntryFormProps> = ({
    account,
    onEntryCreated,
}) => {
    const isLeaf = account.subAccounts.length === 0
    const isArchived = Boolean(account.archivedAt)
    const [amountStr, setAmountStr] = useState('')
    const [description, setDescription] = useState('')
    const [submitting, setSubmitting] = useState(false)
    const [clientError, setClientError] = useState<string | null>(null)
    const [apiError, setApiError] = useState<string | null>(null)
    const [successMsg, setSuccessMsg] = useState<string | null>(null)

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (submitting || !isLeaf || isArchived) return

        setClientError(null)
        setApiError(null)
        setSuccessMsg(null)

        // Parse & validate amount
        let amountInOre: number
        try {
            amountInOre = parseSekToOre(amountStr)
        } catch (err: unknown) {
            setClientError(err instanceof Error ? err.message : 'Invalid amount')
            return
        }

        if (!description.trim()) {
            setClientError('Please enter a description for the ledger entry.')
            return
        }

        setSubmitting(true)

        try {
            const entry = await createLedgerEntry(account.id, {
                amount: amountInOre,
                description: description.trim(),
            })
            setAmountStr('')
            setDescription('')
            setSuccessMsg('Ledger entry recorded successfully!')
            setTimeout(() => setSuccessMsg(null), 4000)
            onEntryCreated(entry)
        } catch (err) {
            if (err instanceof ApiError) {
                setApiError(err.message)
            } else {
                setApiError('Failed to record ledger entry. Please try again.')
            }
        } finally {
            setSubmitting(false)
        }
    }

    if (isArchived) {
        return (
            <div className="card ledger-form-card">
                <div className="card-header">
                    <h3>New Ledger Entry</h3>
                </div>
                <div className="alert alert-info">
                    <strong>Archived Account:</strong> This account is archived and cannot accept new ledger entries. Restore the account to record new transactions.
                </div>
            </div>
        )
    }

    if (!isLeaf) {
        return (
            <div className="card ledger-form-card">
                <div className="card-header">
                    <h3>New Ledger Entry</h3>
                </div>
                <div className="alert alert-info">
                    <strong>Parent Account:</strong> This account has sub-accounts. Ledger entries can only be posted directly to leaf accounts in this application.
                </div>
            </div>
        )
    }

    return (
        <div className="card ledger-form-card">
            <div className="card-header">
                <h3>Post Ledger Entry to {account.code}</h3>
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
                    <div className="form-group flex-1">
                        <label htmlFor="entry-amount">
                            Amount (SEK) <span className="required-star">*</span>
                        </label>
                        <input
                            id="entry-amount"
                            type="text"
                            className="form-control"
                            placeholder="e.g. 500.00 or -120.50"
                            value={amountStr}
                            onChange={(e) => setAmountStr(e.target.value)}
                            disabled={submitting}
                        />
                        <span className="help-text">Use negative numbers for debits/credits as appropriate.</span>
                    </div>

                    <div className="form-group flex-2">
                        <label htmlFor="entry-description">
                            Description <span className="required-star">*</span>
                        </label>
                        <input
                            id="entry-description"
                            type="text"
                            className="form-control"
                            placeholder="e.g. Client invoice payment, Office supplies"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            disabled={submitting}
                        />
                    </div>
                </div>

                <div className="form-actions-right">
                    <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={submitting}
                    >
                        {submitting ? 'Recording...' : 'Record Entry'}
                    </button>
                </div>
            </form>
        </div>
    )
}
