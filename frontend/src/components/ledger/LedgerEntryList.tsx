import React, { useEffect, useState, useCallback, useRef } from 'react'
import type { AccountTreeNode, LedgerEntry } from '../../types'
import { fetchLedgerEntries, ApiError } from '../../services/api'
import { formatOreToSek } from '../../utils/currency'

interface LedgerEntryListProps {
    account: AccountTreeNode | null
    refreshTrigger: number
}

export const LedgerEntryList: React.FC<LedgerEntryListProps> = ({
                                                                    account,
                                                                    refreshTrigger,
                                                                }) => {
    const [entries, setEntries] = useState<LedgerEntry[]>([])
    const [error, setError] = useState<string | null>(null)
    const [settledKey, setSettledKey] = useState<string | null>(null)
    const [isRefreshing, setIsRefreshing] = useState<boolean>(false)
    const requestIdRef = useRef<number>(0)

    const isParent = Boolean(account && account.subAccounts.length > 0)
    const currentKey = account && !isParent ? `${account.id}:${refreshTrigger}` : null

    const fetchAndStoreEntries = useCallback(
        (accountId: string, requestKey: string) => {
            const currentRequestId = ++requestIdRef.current

            fetchLedgerEntries(accountId)
                .then((data) => {
                    if (requestIdRef.current === currentRequestId) {
                        setEntries(data)
                        setError(null)
                    }
                })
                .catch((err) => {
                    if (requestIdRef.current === currentRequestId) {
                        setError(err instanceof ApiError ? err.message : 'Failed to load ledger entries.')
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
        if (!account || !currentKey) return
        setIsRefreshing(true)
        fetchAndStoreEntries(account.id, currentKey)
    }

    const accountId = account?.id ?? null
    useEffect(() => {
        if (!accountId || !currentKey) {
            requestIdRef.current += 1
            return
        }

        fetchAndStoreEntries(accountId, currentKey)
    }, [accountId, currentKey, fetchAndStoreEntries])

    if (!account) {
        return (
            <div className="card ledger-history-card">
                <div className="card-header">
                    <h3>Ledger History</h3>
                </div>
                <div className="state-empty">
                    <p className="empty-title">No account selected</p>
                    <p className="empty-subtitle">Select an account in the chart of accounts tree to view its details and history.</p>
                </div>
            </div>
        )
    }

    const loading = Boolean(currentKey && (settledKey !== currentKey || isRefreshing))
    const currentEntries = isParent ? [] : entries

    return (
        <div className="card ledger-history-card">
            <div className="card-header">
                <div className="card-header-title">
                    <h3>Ledger History &mdash; {account.code} {account.name}</h3>
                    {!isParent && <span className="count-pill">{currentEntries.length} entries</span>}
                </div>
                {!isParent && (
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleManualRefresh}
                        disabled={loading}
                    >
                        ↻ Refresh
                    </button>
                )}
            </div>

            {isParent ? (
                <div className="state-empty">
                    <p className="empty-title">Parent Account</p>
                    <p className="empty-subtitle">
                        This is an aggregation account containing {account.subAccounts.length} sub-account{account.subAccounts.length === 1 ? '' : 's'}.
                        Its balance ({formatOreToSek(account.balance)}) is dynamically aggregated from its child accounts.
                    </p>
                </div>
            ) : settledKey === currentKey && error ? (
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
                    <p>Loading entries...</p>
                </div>
            ) : currentEntries.length === 0 ? (
                <div className="state-empty">
                    <p className="empty-title">No entries yet</p>
                    <p className="empty-subtitle">Use the form above to record the first ledger entry for this account.</p>
                </div>
            ) : (
                <div className="table-responsive">
                    <table className="ledger-table">
                        <thead>
                        <tr>
                            <th>Date & Time</th>
                            <th>Description</th>
                            <th className="text-right">Amount</th>
                        </tr>
                        </thead>
                        <tbody>
                        {currentEntries.map((entry) => {
                            const isNegative = entry.amount < 0
                            const formattedDate = new Date(entry.createdAt).toLocaleString('sv-SE', {
                                year: 'numeric',
                                month: '2-digit',
                                day: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit',
                            })

                            return (
                                <tr key={entry.id}>
                                    <td className="entry-date">{formattedDate}</td>
                                    <td className="entry-desc">{entry.description}</td>
                                    <td className={`text-right font-mono ${isNegative ? 'balance-negative' : 'balance-positive'}`}>
                                        {formatOreToSek(entry.amount)}
                                    </td>
                                </tr>
                            )
                        })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    )
}
