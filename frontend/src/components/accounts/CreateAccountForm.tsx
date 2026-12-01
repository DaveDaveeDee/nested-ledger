import React, { useState } from 'react'
import type { Account, CreateAccountInput } from '../../types'
import { createAccount, ApiError } from '../../services/api'

interface CreateAccountFormProps {
    accounts: Account[]
    initialParentId?: string | null
    onClose: () => void
    onAccountCreated: (created: Account) => void
}

export const CreateAccountForm: React.FC<CreateAccountFormProps> = ({
    accounts,
    initialParentId = null,
    onClose,
    onAccountCreated,
}) => {
    const [code, setCode] = useState('')
    const [name, setName] = useState('')
    const [parentId, setParentId] = useState<string>(initialParentId || '')
    const [submitting, setSubmitting] = useState(false)
    const [generalError, setGeneralError] = useState<string | null>(null)
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

    const sortedAccounts = [...accounts].sort((a, b) =>
        a.code.localeCompare(b.code, undefined, { numeric: true })
    )

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (submitting) return

        // Client-side quick validation
        const errors: Record<string, string> = {}
        if (!code.trim()) {
            errors.code = 'Account code is required'
        }
        if (!name.trim()) {
            errors.name = 'Account name is required'
        }

        if (Object.keys(errors).length > 0) {
            setFieldErrors(errors)
            return
        }

        setFieldErrors({})
        setGeneralError(null)
        setSubmitting(true)

        try {
            const input: CreateAccountInput = {
                code: code.trim(),
                name: name.trim(),
                parentId: parentId ? parentId : null,
            }
            const created = await createAccount(input)
            onAccountCreated(created)
        } catch (err) {
            if (err instanceof ApiError) {
                setGeneralError(err.message)
                if (err.errors && err.errors.length > 0) {
                    const mapped: Record<string, string> = {}
                    err.errors.forEach((e) => {
                        mapped[e.field] = e.message
                    })
                    setFieldErrors(mapped)
                }
            } else {
                setGeneralError('An unexpected error occurred while creating the account.')
            }
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>Create New Account</h3>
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
                            <label htmlFor="account-code">
                                Account Code <span className="required-star">*</span>
                            </label>
                            <input
                                id="account-code"
                                type="text"
                                className={`form-control ${fieldErrors.code ? 'is-invalid' : ''}`}
                                placeholder="e.g. 1920 or 1000"
                                value={code}
                                onChange={(e) => setCode(e.target.value)}
                                disabled={submitting}
                                autoFocus
                            />
                            {fieldErrors.code && <span className="error-text">{fieldErrors.code}</span>}
                        </div>

                        <div className="form-group">
                            <label htmlFor="account-name">
                                Account Name <span className="required-star">*</span>
                            </label>
                            <input
                                id="account-name"
                                type="text"
                                className={`form-control ${fieldErrors.name ? 'is-invalid' : ''}`}
                                placeholder="e.g. Bank Account or Assets"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                disabled={submitting}
                            />
                            {fieldErrors.name && <span className="error-text">{fieldErrors.name}</span>}
                        </div>

                        <div className="form-group">
                            <label htmlFor="account-parent">Parent Account (Optional)</label>
                            <select
                                id="account-parent"
                                className="form-control"
                                value={parentId}
                                onChange={(e) => setParentId(e.target.value)}
                                disabled={submitting}
                            >
                                <option value="">None (Create as Root Account)</option>
                                {sortedAccounts.map((acc) => (
                                    <option key={acc.id} value={acc.id}>
                                        {acc.code} - {acc.name}
                                    </option>
                                ))}
                            </select>
                            <span className="help-text">
                                Leave empty to create a top-level root account in your chart of accounts.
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
                            {submitting ? 'Creating...' : 'Create Account'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}
