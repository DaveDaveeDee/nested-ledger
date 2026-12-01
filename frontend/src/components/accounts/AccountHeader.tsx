import React, { useState } from 'react'
import type { AccountTreeNode } from '../../types'
import { archiveAccount, restoreAccount, ApiError } from '../../services/api'

interface AccountHeaderProps {
    account: AccountTreeNode
    onOpenMoveModal: () => void
    onAccountUpdated: () => void
}

export const AccountHeader: React.FC<AccountHeaderProps> = ({
    account,
    onOpenMoveModal,
    onAccountUpdated,
}) => {
    const isArchived = Boolean(account.archivedAt)
    const hasChildren = account.subAccounts.length > 0
    const [actionLoading, setActionLoading] = useState(false)
    const [actionError, setActionError] = useState<string | null>(null)

    const handleToggleArchive = async () => {
        setActionError(null)
        setActionLoading(true)
        try {
            if (isArchived) {
                await restoreAccount(account.id)
            } else {
                await archiveAccount(account.id)
            }
            onAccountUpdated()
        } catch (err) {
            if (err instanceof ApiError) {
                setActionError(err.message)
            } else {
                setActionError(`Failed to ${isArchived ? 'restore' : 'archive'} account.`)
            }
        } finally {
            setActionLoading(false)
        }
    }

    return (
        <div className="card account-header-card">
            <div className="account-header-content">
                <div className="account-header-title-group">
                    <span className="account-code">{account.code}</span>
                    <h2 className="account-title-heading">{account.name}</h2>
                    <span className={`account-badge ${hasChildren ? 'badge-parent' : 'badge-leaf'}`}>
                        {hasChildren ? 'Parent' : 'Leaf'}
                    </span>
                    {isArchived && (
                        <span className="account-badge badge-archived">Archived</span>
                    )}
                </div>

                <div className="account-header-actions">
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={onOpenMoveModal}
                        disabled={actionLoading}
                        title="Move account to another parent or root"
                    >
                        ⇄ Move
                    </button>
                    <button
                        type="button"
                        className={`btn btn-sm ${isArchived ? 'btn-secondary' : 'btn-danger-outline'}`}
                        onClick={handleToggleArchive}
                        disabled={actionLoading}
                        title={isArchived ? 'Restore this account' : 'Archive this account'}
                    >
                        {actionLoading
                            ? isArchived
                                ? 'Restoring...'
                                : 'Archiving...'
                            : isArchived
                            ? '↩ Restore'
                            : '⊘ Archive'}
                    </button>
                </div>
            </div>

            {actionError && (
                <div className="alert alert-error" style={{ margin: '0 20px 16px' }}>
                    <span>{actionError}</span>
                </div>
            )}
        </div>
    )
}
