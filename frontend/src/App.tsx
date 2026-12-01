import { useState, useEffect, useCallback, useMemo } from 'react'
import type { Account, AccountTreeNode } from './types'
import { fetchAccounts, ApiError } from './services/api'
import { buildAccountTree } from './utils/tree'
import { Header } from './components/layout/Header'
import { AccountTree } from './components/accounts/AccountTree'
import { AccountHeader } from './components/accounts/AccountHeader'
import { CreateAccountForm } from './components/accounts/CreateAccountForm'
import { MoveAccountForm } from './components/accounts/MoveAccountForm'
import { JournalEntryForm } from './components/journal/JournalEntryForm'
import { JournalEntryList } from './components/journal/JournalEntryList'
import './App.css'

function App() {
    const [accounts, setAccounts] = useState<Account[]>([])
    const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null)
    const [loading, setLoading] = useState<boolean>(true)
    const [error, setError] = useState<string | null>(null)
    const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false)
    const [isMoveModalOpen, setIsMoveModalOpen] = useState<boolean>(false)
    const [entriesRefreshTrigger, setEntriesRefreshTrigger] = useState<number>(0)

    const loadAccounts = useCallback(async () => {
        setLoading(true)
        setError(null)
        try {
            const data = await fetchAccounts()
            setAccounts(data)
        } catch (err) {
            if (err instanceof ApiError) {
                setError(err.message)
            } else {
                setError('Failed to fetch accounts from the server.')
            }
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        let ignore = false
        const run = async () => {
            setLoading(true)
            setError(null)
            try {
                const data = await fetchAccounts()
                if (!ignore) {
                    setAccounts(data)
                }
            } catch (err) {
                if (!ignore) {
                    setError(err instanceof ApiError ? err.message : 'Failed to fetch accounts from the server.')
                }
            } finally {
                if (!ignore) {
                    setLoading(false)
                }
            }
        }
        void run()
        return () => {
            ignore = true
        }
    }, [])

    const tree = useMemo(() => buildAccountTree(accounts), [accounts])

    // Derive effective selection (user selected or fallback to first tree node)
    const effectiveSelectedId = selectedAccountId ?? (tree.length > 0 ? tree[0].id : null)

    // Find the currently selected node in the constructed tree
    const selectedNode: AccountTreeNode | null = useMemo(() => {
        if (!effectiveSelectedId) return null
        const findNode = (nodes: AccountTreeNode[]): AccountTreeNode | null => {
            for (const n of nodes) {
                if (n.id === effectiveSelectedId) return n
                if (n.subAccounts.length > 0) {
                    const found = findNode(n.subAccounts)
                    if (found) return found
                }
            }
            return null
        }
        return findNode(tree)
    }, [tree, effectiveSelectedId])

    const handleSelectAccount = (node: AccountTreeNode) => {
        setSelectedAccountId(node.id)
    }

    const handleAccountCreated = async (created: Account) => {
        setIsCreateModalOpen(false)
        await loadAccounts()
        setSelectedAccountId(created.id)
    }

    const handleAccountMoved = async (moved: Account) => {
        setIsMoveModalOpen(false)
        await loadAccounts()
        setSelectedAccountId(moved.id)
    }

    const handleAccountUpdated = async () => {
        await loadAccounts()
    }

    const handleEntryCreated = async () => {
        // Trigger entry list update
        setEntriesRefreshTrigger((prev) => prev + 1)
        // Refresh account list to reflect updated balance in tree
        await loadAccounts()
    }

    return (
        <div className="app-container">
            <Header onOpenCreateAccount={() => setIsCreateModalOpen(true)} />

            <main className="app-main">
                <div className="dashboard-layout">
                    <section className="tree-column" aria-label="Chart of Accounts">
                        <AccountTree
                            tree={tree}
                            selectedAccountId={effectiveSelectedId}
                            loading={loading}
                            error={error}
                            onSelectAccount={handleSelectAccount}
                            onRefresh={loadAccounts}
                            onOpenCreateAccount={() => setIsCreateModalOpen(true)}
                        />
                    </section>

                    <section className="details-column" aria-label="Account Details and Ledger">
                        {selectedNode ? (
                            <>
                                <AccountHeader
                                    account={selectedNode}
                                    onOpenMoveModal={() => setIsMoveModalOpen(true)}
                                    onAccountUpdated={handleAccountUpdated}
                                />
                                <JournalEntryForm
                                    key={`form-${selectedNode.id}`}
                                    accounts={accounts}
                                    selectedAccount={selectedNode}
                                    onEntryCreated={handleEntryCreated}
                                />
                                <JournalEntryList
                                    account={selectedNode}
                                    refreshTrigger={entriesRefreshTrigger}
                                />
                            </>
                        ) : (
                            <div className="card">
                                <div className="state-empty">
                                    <p className="empty-title">Select an Account</p>
                                    <p className="empty-subtitle">
                                        Select an account from the tree to view its journal entries and post new verifications.
                                    </p>
                                </div>
                            </div>
                        )}
                    </section>
                </div>
            </main>

            {isCreateModalOpen && (
                <CreateAccountForm
                    accounts={accounts}
                    initialParentId={effectiveSelectedId}
                    onClose={() => setIsCreateModalOpen(false)}
                    onAccountCreated={handleAccountCreated}
                />
            )}

            {isMoveModalOpen && selectedNode && (
                <MoveAccountForm
                    account={selectedNode}
                    accounts={accounts}
                    onClose={() => setIsMoveModalOpen(false)}
                    onAccountMoved={handleAccountMoved}
                />
            )}
        </div>
    )
}

export default App
