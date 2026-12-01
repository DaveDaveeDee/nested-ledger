import React from 'react'

interface HeaderProps {
    onOpenCreateAccount: () => void
}

export const Header: React.FC<HeaderProps> = ({ onOpenCreateAccount }) => {
    return (
        <header className="app-header">
            <div className="header-brand">
                <div className="brand-logo">NL</div>
                <div>
                    <h1 className="brand-title">Nested Ledger</h1>
                    <p className="brand-subtitle">Hierarchical Accounting & Balance Overview</p>
                </div>
            </div>
            <div className="header-actions">
                <button
                    type="button"
                    className="btn btn-primary"
                    onClick={onOpenCreateAccount}
                >
                    + New Account
                </button>
            </div>
        </header>
    )
}
