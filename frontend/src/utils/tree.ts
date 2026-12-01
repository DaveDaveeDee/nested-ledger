import type { Account, AccountTreeNode } from '../types'

/**
 * Builds a hierarchical tree from a flat list of accounts.
 * Maintains parent-child relationships for arbitrary depth.
 */
export const buildAccountTree = (accounts: Account[]): AccountTreeNode[] => {
    const nodeMap = new Map<string, AccountTreeNode>()

    // Initialize all nodes
    accounts.forEach((acc) => {
        nodeMap.set(acc.id, {
            ...acc,
            subAccounts: [],
            level: 0,
        })
    })

    const roots: AccountTreeNode[] = []

    // Attach children to parents
    accounts.forEach((acc) => {
        const node = nodeMap.get(acc.id)!
        if (acc.parentId && nodeMap.has(acc.parentId)) {
            const parent = nodeMap.get(acc.parentId)!
            parent.subAccounts.push(node)
        } else {
            roots.push(node)
        }
    })

    // Assign levels and sort recursively by account code
    const processLevelsAndSort = (nodes: AccountTreeNode[], currentLevel: number) => {
        nodes.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))
        nodes.forEach((node) => {
            node.level = currentLevel
            if (node.subAccounts.length > 0) {
                processLevelsAndSort(node.subAccounts, currentLevel + 1)
            }
        })
    }

    processLevelsAndSort(roots, 0)
    return roots
}
