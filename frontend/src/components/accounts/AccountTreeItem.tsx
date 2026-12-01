import React from 'react'
import type { AccountTreeNode } from '../../types'
import { formatOreToSek } from '../../utils/currency'

interface AccountTreeItemProps {
    node: AccountTreeNode
    selectedAccountId: string | null
    collapsedIds: Set<string>
    onToggleExpand: (id: string) => void
    onSelectAccount: (node: AccountTreeNode) => void
}

export const AccountTreeItem: React.FC<AccountTreeItemProps> = ({
                                                                    node,
                                                                    selectedAccountId,
                                                                    collapsedIds,
                                                                    onToggleExpand,
                                                                    onSelectAccount,
                                                                }) => {
    const hasChildren = node.subAccounts.length > 0
    const isExpanded = !collapsedIds.has(node.id)
    const isSelected = selectedAccountId === node.id
    const isNegative = node.balance < 0

    return (
        <li className="tree-node-wrapper">
            <div
                className={`tree-node-row ${isSelected ? 'selected' : ''} ${hasChildren ? 'is-parent' : 'is-leaf'}`}
                style={{ paddingLeft: `${node.level * 24 + 12}px` }}
            >
                <div className="tree-node-left">
                    {hasChildren ? (
                        <button
                            type="button"
                            className="expand-toggle-btn"
                            onClick={() => onToggleExpand(node.id)}
                            aria-expanded={isExpanded}
                            aria-label={isExpanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
                            title={isExpanded ? 'Collapse' : 'Expand'}
                        >
                            <span className={`chevron ${isExpanded ? 'open' : ''}`}>▶</span>
                        </button>
                    ) : (
                        <span className="leaf-spacer" aria-hidden="true" />
                    )}

                    <button
                        type="button"
                        className="account-select-btn"
                        onClick={() => onSelectAccount(node)}
                        aria-current={isSelected ? 'true' : undefined}
                    >
                        <span className="account-code">{node.code}</span>
                        <span className="account-name">{node.name}</span>
                        <span className={`account-badge ${hasChildren ? 'badge-parent' : 'badge-leaf'}`}>
                            {hasChildren ? 'Parent' : 'Leaf'}
                        </span>
                    </button>
                </div>

                <div className="tree-node-right">
                    <span className={`account-balance ${isNegative ? 'balance-negative' : 'balance-positive'}`}>
                        {formatOreToSek(node.balance)}
                    </span>
                </div>
            </div>

            {hasChildren && isExpanded && (
                <ul className="tree-children-list">
                    {node.subAccounts.map((child) => (
                        <AccountTreeItem
                            key={child.id}
                            node={child}
                            selectedAccountId={selectedAccountId}
                            collapsedIds={collapsedIds}
                            onToggleExpand={onToggleExpand}
                            onSelectAccount={onSelectAccount}
                        />
                    ))}
                </ul>
            )}
        </li>
    )
}
