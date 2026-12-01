import React, { useState } from 'react'
import type { AccountTreeNode } from '../../types'
import { AccountTreeItem } from './AccountTreeItem'

interface AccountTreeProps {
    tree: AccountTreeNode[]
    selectedAccountId: string | null
    loading: boolean
    error: string | null
    onSelectAccount: (node: AccountTreeNode) => void
    onRefresh: () => void
    onOpenCreateAccount: () => void
}

export const AccountTree: React.FC<AccountTreeProps> = ({
    tree,
    selectedAccountId,
    loading,
    error,
    onSelectAccount,
    onRefresh,
    onOpenCreateAccount,
}) => {
    // Helper to collect all node IDs
    const getAllNodeIds = (nodes: AccountTreeNode[]): string[] => {
        const ids: string[] = []
        const traverse = (list: AccountTreeNode[]) => {
            for (const n of list) {
                ids.push(n.id)
                if (n.subAccounts.length > 0) {
                    traverse(n.subAccounts)
                }
            }
        }
        traverse(nodes)
        return ids
    }

    // Track collapsed node IDs (by default, all nodes are expanded)
    const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set())

    const handleToggleExpand = (id: string) => {
        setCollapsedIds((prev) => {
            const next = new Set(prev)
            if (next.has(id)) {
                next.delete(id)
            } else {
                next.add(id)
            }
            return next
        })
    }

    const handleExpandAll = () => {
        setCollapsedIds(new Set())
    }

    const handleCollapseAll = () => {
        setCollapsedIds(new Set(getAllNodeIds(tree)))
    }

    return (
        <div className="card account-tree-card">
            <div className="card-header">
                <div className="card-header-title">
                    <h2>Chart of Accounts</h2>
                    <span className="count-pill">{getAllNodeIds(tree).length} accounts</span>
                </div>
                <div className="card-header-actions">
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleExpandAll}
                        title="Expand all tree nodes"
                    >
                        Expand All
                    </button>
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleCollapseAll}
                        title="Collapse all tree nodes"
                    >
                        Collapse All
                    </button>
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={onRefresh}
                        disabled={loading}
                        title="Refresh accounts"
                    >
                        ↻ Refresh
                    </button>
                </div>
            </div>

            {error && (
                <div className="alert alert-error">
                    <span>{error}</span>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={onRefresh}>
                        Retry
                    </button>
                </div>
            )}

            {loading && tree.length === 0 ? (
                <div className="state-empty">
                    <div className="spinner" />
                    <p>Loading accounts...</p>
                </div>
            ) : tree.length === 0 ? (
                <div className="state-empty">
                    <p className="empty-title">No accounts found</p>
                    <p className="empty-subtitle">Get started by creating your first chart of accounts root node.</p>
                    <button type="button" className="btn btn-primary" onClick={onOpenCreateAccount}>
                        + Create First Account
                    </button>
                </div>
            ) : (
                <div className="tree-container">
                    <div className="tree-header-row">
                        <span className="col-account">Account</span>
                        <span className="col-balance">Balance</span>
                    </div>
                    <ul className="tree-root-list">
                        {tree.map((node) => (
                            <AccountTreeItem
                                key={node.id}
                                node={node}
                                selectedAccountId={selectedAccountId}
                                collapsedIds={collapsedIds}
                                onToggleExpand={handleToggleExpand}
                                onSelectAccount={onSelectAccount}
                            />
                        ))}
                    </ul>
                </div>
            )}
        </div>
    )
}
