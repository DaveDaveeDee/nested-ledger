# Nested Ledger

Nested Ledger is a full-stack hierarchical accounting application designed to manage chart-of-accounts hierarchies and ledger entries with dynamic balance aggregation.

---

## Features

- **Hierarchical Chart of Accounts**: Tree structure supporting arbitrary depth with parent and leaf accounts.
- **Dynamic Balance Aggregation**: Balances are computed on-the-fly from immutable ledger entries. Parent account balances automatically sum all descendant account balances.
- **Leaf-Only Entry Posting**: Ledger entries can only be posted to leaf accounts (accounts without children).
- **Exact Monetary Precision**: Monetary values are stored as integer öre (1 SEK = 100 öre) to prevent floating-point rounding errors.
- **Account Management**: Supports account creation, archiving, restoring, and moving within the hierarchy.
- **Double-Entry Bookkeeping**: Journal entries consist of debit and credit lines that must balance.
- **Automatic Counter-Posting**: Automatically generates a corresponding journal line on a counter-account with the opposite debit/credit type and identical amount.
- **Manual Journal Entries**: Supports journal entries involving multiple accounts and manually defined journal lines.
- **Responsive Web Interface**: Interactive account tree, account management, ledger entry submission, journal entry creation, and transaction history.

---

## Tech Stack & Architecture

- **Frontend**:
  - React 19 + TypeScript
  - Vite (build tool & local dev proxy)
  - Plain CSS (custom design system, zero external UI frameworks)
- **Backend**:
  - Node.js + Express 5 + TypeScript
  - Prisma ORM 6
  - SQLite (relational database)
  - Zod (request validation schemas)
  - Vitest + Supertest (integration testing)
- **Architecture**:
  - Layered backend: Routes → Validation Middleware → Controllers → Services → Prisma Client.
  - Centralized error handling with typed application errors.
  - Frontend services layer communicating via the Vite API proxy (`/api`).

---

## Key Business Rules

1. **Hierarchical Accounts**: Accounts can be created at the root level or nested under an existing parent account.
2. **Leaf-Only Entries**: Entries can only be recorded on leaf accounts. Posting to an account with children is rejected with HTTP `400 Bad Request`.
3. **Dynamic Balance Aggregation**: Balances are never persisted. They are calculated from ledger entries and aggregated through the account hierarchy.
4. **Integer Currency (Öre)**: Monetary amounts are stored as non-zero integer öre. The frontend converts SEK input into öre.
5. **Immutable Entries**: Ledger entries are append-only. They cannot be updated or deleted through the API.
6. **Account Archiving**: Accounts can be archived and restored. Archiving preserves historical transactions but prevents new entries.
7. **Account Moving**: Accounts can be moved within the hierarchy. Their descendants and ledger entries remain attached. Circular hierarchies are prevented.
8. **Balanced Journal Entries**: Every journal entry must contain at least two lines, with total debits equal to total credits.
9. **Automatic Counter-Posting**: In the simplified transaction form, selecting a primary account, counter-account, amount, and debit/credit direction automatically generates the corresponding opposite journal line.
10. **Journal Entry Validation**: Journal entries cannot be posted to archived accounts or accounts with children. Journal entries are created atomically to prevent partially recorded transactions.

---

## Design Decisions & Trade-offs

- **Integer minor units instead of floating-point numbers**: Avoids precision errors in financial calculations. The alternative was storing decimal values, which can introduce rounding issues.
- **Dynamic balances instead of stored balances**: Ledger entries remain the single source of truth. This avoids inconsistencies between transactions and cached account balances.
- **Leaf-only posting instead of allowing parent transactions**: Prevents ambiguity and double-counting when calculating hierarchical balances.
- **SQLite instead of PostgreSQL**: Keeps local setup simple and is sufficient for the scope of this assignment. PostgreSQL would be a better option for a larger production system with concurrent users.
- **Archiving instead of deleting accounts**: Preserves financial history and maintains referential integrity.
- **Simple layered architecture instead of additional frameworks or services**: Keeps the application understandable and avoids unnecessary complexity for the project scope.
- **Automatic counter-posting using the existing journal entry API**: Reuses the double-entry validation and transaction handling rather than introducing a separate accounting workflow. The alternative was requiring users to enter both debit and credit lines manually for every transaction.

---

## Prerequisites

- **Node.js**: v22.x or later
- **npm**: v10.x or later

---

## Installation & Setup

### 1. Clone the repository and install dependencies

```bash
# Backend
cd backend
npm ci

# Frontend
cd ../frontend
npm ci
```

### 2. Environment Configuration

Create a `.env` file in the `backend/` directory:

```bash
cd backend
cp .env.example .env
```

Configure `backend/.env`:

```env
DATABASE_URL="file:./dev.db"
PORT=3001
```

The SQLite database is created at `backend/prisma/dev.db`, relative to the Prisma schema location.

### 3. Database Setup

From the `backend/` directory:

```bash
npx prisma generate
npx prisma migrate dev
```

Optional: Run `npm run db:studio` to inspect the database using Prisma Studio.

---

## Running the Application

### Start the Backend

From the `backend/` directory:

```bash
npm run dev
```

The backend starts at `http://localhost:3001`.

### Start the Frontend

From the `frontend/` directory in a separate terminal:

```bash
npm run dev
```

The frontend starts at `http://localhost:5173`, with API requests proxied to the backend.

---

## Verification

### Backend

From the `backend/` directory:

```bash
# Initialize the separate test database when needed
DATABASE_URL="file:./test.db" npx prisma db push

# Run integration tests
npm test

# Typecheck and build
npm run build
```

Tests use a separate SQLite database to prevent test runs from modifying development data.

### Frontend

From the `frontend/` directory:

```bash
# Run unit tests
npm test

# Lint
npm run lint

# Typecheck and production build
npm run build
```

The application was verified using backend integration tests, frontend unit tests, frontend linting, production builds, and manual testing of the main application flows, including both automatic counter-posting and manual journal entry creation.

---

## AI Usage

AI tools were used as development assistance throughout the project.

- Discussed architecture, data modelling, and implementation approaches.
- Assisted with debugging and identifying potential edge cases.
- Helped develop test cases and review implementation choices.
- Assisted with documentation and explanations of technical decisions.
- Initial setup and scaffolding were implemented manually. As the project grew, JetBrains Junie inside IntelliJ IDEA was introduced as an AI coding assistant to accelerate routine implementation. Architectural decisions, schema design, edge-case handling, and code reviews remained under my direction.

AI-generated suggestions were reviewed against the project requirements and existing code. Suggestions that introduced unnecessary complexity or did not fit the chosen architecture were adjusted or rejected.

### Examples of AI-assisted decisions and corrections

- **Account hierarchy:** AI initially suggested allowing transactions on parent accounts. I rejected this approach and kept the leaf-only posting rule, ensuring that parent accounts remain aggregation-only and preventing double-counting.
- **Test database isolation:** An initial test configuration used the development database, causing test cleanup to delete existing development data. I corrected this by configuring a separate SQLite test database and verified that tests ran against it without affecting development data.

AI suggestions were treated as proposals rather than instructions. I reviewed the resulting code, ran tests, and made the final implementation decisions myself.

---

## Future Improvements

Given more time, I would consider:
- **General Ledger Integration**: Connect journal entries directly to a general ledger, automatically posting transactions to the appropriate accounts and maintaining an up-to-date ledger.
- **Automated Financial Statements**: Generate balance sheets and income statements directly from general ledger data, reducing manual reconciliation and reporting.
- **End-to-End Accounting Automation**: Automate the workflow from transaction registration and journal posting to general ledger updates and financial statement generation.
- **Adding pagination** and filtering for large transaction histories.
- **Improving performance** for very large account hierarchies.
- **Adding authentication** and role-based permissions.
- Adding more **comprehensive end-to-end tests**.
- **Supporting** additional currencies and explicit currency handling.
- **Adding audit logging** for account structure changes.

---

## API Endpoints Overview

All endpoints return JSON responses. Successful responses use a common envelope:

```json
{
  "status": "success",
  "data": {}
}
```

### Accounts

#### 1. Get All Accounts

- **`GET /api/accounts`**
- Returns all accounts with their computed balances (in öre).

#### 2. Get Account by ID

- **`GET /api/accounts/:id`**
- Returns an account with its computed balance, parent, and children.

#### 3. Create Account

- **`POST /api/accounts`**
- Creates a new root or child account.

Example request:

```json
{
  "code": "1910",
  "name": "Cash",
  "parentId": "cuid123"
}
```

### Ledger Entries

#### 1. Get Entries for Account

- **`GET /api/accounts/:id/entries`**
- Returns ledger entries belonging to the selected account and its descendants in chronological order.

#### 2. Create Ledger Entry

- **`POST /api/accounts/:id/entries`**
- Records a new entry for a leaf account. Amounts must be non-zero integer öre and can be positive or negative.

Example request:

```json
{
  "amount": -5000,
  "description": "Office supplies"
}
```

### Journal Entries

#### 1. Get Journal Entries

- **`GET /api/journal-entries`**
- Returns journal entries with their associated debit and credit lines.

#### 2. Create Journal Entry

- **`POST /api/journal-entries`**
- Creates a balanced journal entry containing at least two lines.
- Total debit amounts must equal total credit amounts.
- All accounts must exist, be active, and be leaf accounts.

Automatic counter-posting uses this same endpoint. The frontend generates the corresponding opposite journal line before submitting the entry.

Example request:

```json
{
  "description": "Transfer between accounts",
  "date": "2026-12-02",
  "lines": [
    {
      "accountId": "account-id-1",
      "type": "DEBIT",
      "amount": 10000
    },
    {
      "accountId": "account-id-2",
      "type": "CREDIT",
      "amount": 10000
    }
  ]
}
```