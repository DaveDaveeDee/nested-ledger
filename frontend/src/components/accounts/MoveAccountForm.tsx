import React, { useState } from 'react'
import type { Account, AccountTreeNode } from '../../types'
import { moveAccount, ApiError } from '../../services/api'

interface MoveAccountFormProps {
    account: AccountTreeNode
    accounts: Account[]
    onClose: () => void
    onAccountMoved: (updated: Account) => void
}

export const MoveAccountForm: React.FC<MoveAccountFormProps> = ({
    account,
    accounts,
    onClose,
    onAccountMoved,
}) => {
    const [parentId, setParentId] = useState<string>(account.parentId || '')
    const [submitting, setSubmitting] = useState(false)
    const [generalError, setGeneralError] = useState<string | null>(null)

    // Helper to find all descendant IDs of an account
    const getDescendantIds = (targetId: string, list: Account[]): Set<string> => {
        const childrenMap = new Map<string, string[]>()
        list.forEach((acc) => {
            if (acc.parentId) {
                const ch = childrenMap.get(acc.parentId) || []
                ch.push(acc.id)
                childrenMap.set(acc.parentId, ch)
            }
        })

        const descendants = new Set<string>()
        const queue = [targetId]
        while (queue.length > 0) {
            const current = queue.shift()!
            const ch = childrenMap.get(current) || []
            ch.forEach((c) => {
                descendants.add(c)
                queue.push(c)
            })
        }
        return descendants
    }

    const descendantIds = getDescendantIds(account.id, accounts)

    // Eligible parents: cannot be itself or any descendant
    const eligibleParents = accounts
        .filter((acc) => acc.id !== account.id && !descendantIds.has(acc.id))
        .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (submitting) return

        const newParentId = parentId ? parentId : null
        if (newParentId === account.parentId) {
            onClose()
            return
        }

        setGeneralError(null)
        setSubmitting(true)

        try {
            const updated = await moveAccount(account.id, newParentId)
            onAccountMoved(updated)
        } catch (err) {
            if (err instanceof ApiError) {
                setGeneralError(err.message)
            } else {
                setGeneralError('An unexpected error occurred while moving the account.')
            }
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>Move Account &mdash; {account.code}</h3>
                    <button
                        type="button"
                        className="btn-close"
                        onClick={onClose}
                        disabled={submitting}
                        aria-label="Close"
                    >
                        ✕
                    </button>
                </div>

                <form onSubmit={handleSubmit} noValidate>
                    <div className="modal-body">
                        {generalError && (
                            <div className="alert alert-error">
                                <span>{generalError}</span>
                            </div>
                        )}

                        <div className="form-group">
                            <label>Account</label>
                            <input
                                type="text"
                                className="form-control"
                                value={`${account.code} - ${account.name}`}
                                disabled
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="move-parent">New Parent Account</label>
                            <select
                                id="move-parent"
                                className="form-control"
                                value={parentId}
                                onChange={(e) => setParentId(e.target.value)}
                                disabled={submitting}
                            >
                                <option value="">None (Move to Root Account)</option>
                                {eligibleParents.map((acc) => (
                                    <option key={acc.id} value={acc.id}>
                                        {acc.code} - {acc.name}
                                    </option>
                                ))}
                            </select>
                            <span className="help-text">
                                Select a new parent account in the hierarchy, or move this account to the top-level root. Descendants will move along with this account.
                            </span>
                        </div>
                    </div>

                    <div className="modal-footer">
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={onClose}
                            disabled={submitting}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="btn btn-primary"
                            disabled={submitting}
                        >
                            {submitting ? 'Moving...' : 'Move Account'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}
