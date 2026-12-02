# Nested Ledger

A full-stack bookkeeping application built with React, TypeScript, Node.js, Express, and Prisma.

The application provides a hierarchical chart of accounts where users can manage accounts, register financial transactions and view account balances.

## Features

- **Hierarchical accounts:** Organize accounts in a nested account structure with support for parent and child accounts.
- **Aggregated balances:** Parent account balances are calculated from the balances of their descendants.
- **Account management:** Create, move and archive accounts while preserving accounting history.
- **Double-entry bookkeeping:** Create journal entries consisting of debit and credit lines that must balance.
- **Automatic counter-posting:** Automatically generate a corresponding journal line on a counter-account when registering a transaction.
- **Manual journal entries:** Support transactions involving multiple accounts and manually defined journal lines.
- **Validation:** Prevent invalid journal entries, including unbalanced transactions and postings to archived or non-leaf accounts.

## Tech Stack

**Frontend**
- React
- TypeScript
- Vite

**Backend**
- Node.js
- Express
- TypeScript
- Prisma ORM

## Automatic Counter-Posting

The application supports automatic counter-posting as an extension of its double-entry bookkeeping functionality.

When creating a transaction using the simplified form, the user selects:

- A primary account.
- A counter-account.
- An amount.
- Whether the primary account should be debited or credited.

The application automatically generates the corresponding journal line on the counter-account using the opposite debit/credit type and the same amount.

This ensures that the transaction is balanced without requiring the user to enter both journal lines manually.

The existing manual journal entry form remains available for transactions involving multiple accounts and journal lines.

## Future Improvements

- **General ledger integration:** Connect journal entries directly to a general ledger, allowing transactions to be automatically recorded in the appropriate accounts.
- **Automated financial statements:** Generate balance sheets and income statements directly from general ledger data, reducing the need for manual reconciliation and reporting.
- **Accounting automation:** Further automate the flow from transaction registration to ledger posting and financial reporting.
- **Audit trail:** Introduce a more detailed audit trail to track changes and provide better traceability.
- **Scalability:** Improve performance and introduce pagination and filtering to support larger account hierarchies and transaction histories.
- **Authentication and authorization:** Add user accounts and role-based access control.
- **Multiple currencies:** Support transactions in different currencies with appropriate exchange rate handling.