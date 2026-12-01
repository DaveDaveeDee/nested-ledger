import React, { useEffect, useState, useCallback, useRef } from 'react'
import type { AccountTreeNode, JournalEntry } from '../../types'
import { fetchJournalEntries, ApiError } from '../../services/api'
import { formatOreToSek } from '../../utils/currency'

interface JournalEntryListProps {
    account: AccountTreeNode | null
    refreshTrigger: number
}

export const JournalEntryList: React.FC<JournalEntryListProps> = ({
    account,
    refreshTrigger,
}) => {
    const [entries, setEntries] = useState<JournalEntry[]>([])
    const [error, setError] = useState<string | null>(null)
    const [settledKey, setSettledKey] = useState<string | null>(null)
    const [isRefreshing, setIsRefreshing] = useState<boolean>(false)
    const [filterScope, setFilterScope] = useState<'account' | 'all'>('account')
    const requestIdRef = useRef<number>(0)

    const targetAccountId = filterScope === 'account' && account ? account.id : undefined
    const currentKey = `${filterScope}:${targetAccountId ?? 'all'}:${refreshTrigger}`

    const fetchAndStoreEntries = useCallback(
        (accId: string | undefined, requestKey: string) => {
            const currentRequestId = ++requestIdRef.current

            fetchJournalEntries(accId)
                .then((data) => {
                    if (requestIdRef.current === currentRequestId) {
                        setEntries(data)
                        setError(null)
                    }
                })
                .catch((err) => {
                    if (requestIdRef.current === currentRequestId) {
                        setError(err instanceof ApiError ? err.message : 'Failed to load journal entries.')
                    }
                })
                .finally(() => {
                    if (requestIdRef.current === currentRequestId) {
                        setSettledKey(requestKey)
                        setIsRefreshing(false)
                    }
                })
        },
        []
    )

    const handleManualRefresh = () => {
        setIsRefreshing(true)
        fetchAndStoreEntries(targetAccountId, currentKey)
    }

    useEffect(() => {
        fetchAndStoreEntries(targetAccountId, currentKey)
    }, [targetAccountId, currentKey, fetchAndStoreEntries])

    const loading = Boolean(settledKey !== currentKey || isRefreshing)

    return (
        <div className="card ledger-history-card">
            <div className="card-header">
                <div className="card-header-title">
                    <h3>
                        {filterScope === 'account' && account
                            ? `Journal History — ${account.code} ${account.name}`
                            : 'All Journal Entries (Verifications)'}
                    </h3>
                    <span className="count-pill">{entries.length} entries</span>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    {account && (
                        <div className="btn-group" style={{ display: 'flex' }}>
                            <button
                                type="button"
                                className={`btn btn-sm ${filterScope === 'account' ? 'btn-primary' : 'btn-secondary'}`}
                                onClick={() => setFilterScope('account')}
                            >
                                This Account
                            </button>
                            <button
                                type="button"
                                className={`btn btn-sm ${filterScope === 'all' ? 'btn-primary' : 'btn-secondary'}`}
                                onClick={() => setFilterScope('all')}
                            >
                                All Entries
                            </button>
                        </div>
                    )}
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleManualRefresh}
                        disabled={loading}
                    >
                        ↻ Refresh
                    </button>
                </div>
            </div>

            {settledKey === currentKey && error ? (
                <div className="alert alert-error">
                    <span>{error}</span>
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleManualRefresh}
                    >
                        Retry
                    </button>
                </div>
            ) : loading ? (
                <div className="state-empty">
                    <div className="spinner" />
                    <p>Loading journal entries...</p>
                </div>
            ) : entries.length === 0 ? (
                <div className="state-empty">
                    <p className="empty-title">No journal entries yet</p>
                    <p className="empty-subtitle">
                        {filterScope === 'account' && account
                            ? `No journal entries have been recorded for ${account.code} ${account.name} yet.`
                            : 'Use the form above to record the first journal entry.'}
                    </p>
                </div>
            ) : (
                <div style={{ padding: '16px 20px' }}>
                    {entries.map((entry) => {
                        const formattedTxDate = new Date(entry.transactionDate).toLocaleDateString('sv-SE', {
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit',
                        })
                        const formattedCreatedAt = new Date(entry.createdAt).toLocaleString('sv-SE', {
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                        })

                        const entryTotal = entry.lines
                            .filter((l) => l.type === 'DEBIT')
                            .reduce((sum, l) => sum + l.amount, 0)

                        return (
                            <div key={entry.id} className="journal-entry-card">
                                <div className="journal-entry-header">
                                    <div>
                                        <span className="journal-entry-title">{entry.description}</span>
                                        <span style={{ marginLeft: '12px', fontSize: '13px', color: 'var(--color-text-muted)' }}>
                                            Date: <strong>{formattedTxDate}</strong>
                                        </span>
                                    </div>
                                    <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                                        <span className="balance-status-badge badge-balanced" style={{ fontSize: '11px' }}>
                                            Total: {formatOreToSek(entryTotal)}
                                        </span>
                                        <span className="journal-entry-date">
                                            Posted: {formattedCreatedAt}
                                        </span>
                                    </div>
                                </div>

                                <div className="table-responsive">
                                    <table className="ledger-table">
                                        <thead>
                                            <tr>
                                                <th style={{ width: '45%' }}>Account</th>
                                                <th style={{ width: '15%' }}>Type</th>
                                                <th className="text-right" style={{ width: '20%' }}>Debit</th>
                                                <th className="text-right" style={{ width: '20%' }}>Credit</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {entry.lines.map((line) => {
                                                const isHighlighted = account && line.accountId === account.id
                                                return (
                                                    <tr
                                                        key={line.id}
                                                        style={
                                                            isHighlighted
                                                                ? { backgroundColor: '#f0fdf4', fontWeight: 500 }
                                                                : undefined
                                                        }
                                                    >
                                                        <td>
                                                            {line.account
                                                                ? `${line.account.code} — ${line.account.name}`
                                                                : line.accountId}
                                                        </td>
                                                        <td>
                                                            <span
                                                                className={
                                                                    line.type === 'DEBIT'
                                                                        ? 'type-badge-debit'
                                                                        : 'type-badge-credit'
                                                                }
                                                            >
                                                                {line.type}
                                                            </span>
                                                        </td>
                                                        <td className="text-right font-mono">
                                                            {line.type === 'DEBIT'
                                                                ? formatOreToSek(line.amount)
                                                                : '—'}
                                                        </td>
                                                        <td className="text-right font-mono">
                                                            {line.type === 'CREDIT'
                                                                ? formatOreToSek(line.amount)
                                                                : '—'}
                                                        </td>
                                                    </tr>
                                                )
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )
                    })}
                </div>
            )}
        </div>
    )
}
