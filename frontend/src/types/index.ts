export interface Account {
    id: string
    code: string
    name: string
    parentId: string | null
    archivedAt?: string | null
    balance: number // in integer öre
    createdAt: string
    parent?: Account | null
    children?: Account[]
}

export interface AccountTreeNode extends Account {
    subAccounts: AccountTreeNode[]
    level: number
}

export interface LedgerEntryAccount {
    id: string
    code: string
    name: string
}

export interface LedgerEntry {
    id: string
    accountId: string
    amount: number // in integer öre
    description: string
    createdAt: string
    account?: LedgerEntryAccount
}

export interface ApiResponse<T> {
    status: 'success' | 'fail' | 'error'
    data?: T
    message?: string
    errors?: Array<{
        field: string
        message: string
    }>
}

export interface CreateAccountInput {
    code: string
    name: string
    parentId?: string | null
}

export interface MoveAccountInput {
    parentId: string | null
}

export interface CreateLedgerEntryInput {
    amount: number // in integer öre
    description: string
}
