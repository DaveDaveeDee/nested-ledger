# Nested Ledger

Nested Ledger is a full-stack hierarchical accounting application designed to manage chart-of-accounts hierarchies and ledger entries with dynamic balance aggregation.

---

## Features

- **Hierarchical Chart of Accounts**: Tree structure supporting arbitrary depth with parent and leaf accounts.
- **Dynamic Balance Aggregation**: Balances are computed on-the-fly from immutable ledger entries (single source of truth). Parent account balances automatically sum all descendant sub-account balances.
- **Leaf-Only Entry Posting**: Ledger entries can only be posted to leaf accounts (accounts without sub-accounts).
- **Exact Monetary Precision**: All monetary values are processed and stored as integer öre (1 SEK = 100 öre) to prevent floating-point rounding errors.
- **Responsive Web Interface**: Interactive account tree with branch expand/collapse, visual distinction between parent and leaf accounts, negative balance highlighting, account creation modal, ledger entry submission, and entry history log.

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
  - Clean layered backend: Routes → Validation Middleware → Controllers → Services → Prisma Client.
  - Centralized error handling with typed application errors (`NotFoundError`, `BadRequestError`, `ConflictError`).
  - Frontend services layer communicating via Vite API proxy (`/api`).

---

## Key Business Rules

1. **Hierarchical Accounts**: Accounts can be created at the root level or nested under an existing parent account.
2. **Leaf-Only Entries**: Entries can only be recorded on leaf accounts. If an account has children, entry posting is rejected with HTTP `400 Bad Request`.
3. **Dynamic Balance Aggregation**: Balances are never persisted in the database. When retrieving accounts, balances are calculated dynamically from `LedgerEntry` records and aggregated up the hierarchy.
4. **Integer Currency (Öre)**: All API endpoints and database records store monetary amounts as non-zero integer öre. The frontend accepts SEK input and converts it safely to öre.
5. **Immutable Entries**: Ledger entries are append-only. No `PUT`, `PATCH`, or `DELETE` endpoints exist for ledger entries.

---

## Prerequisites

- **Node.js**: v22.x or later (recommended)
- **npm**: v10.x or later

---

## Installation & Setup

### 1. Clone the repository and install dependencies

```bash
# Install backend dependencies
cd backend
npm ci

# Install frontend dependencies
cd ../frontend
npm ci
```

### 2. Environment Configuration

Create a `.env` file in the `backend/` directory:

```bash
cd backend
cp .env.example .env
```

`backend/.env`:

```env
DATABASE_URL="file:./dev.db"
PORT=3001
```

The SQLite database is created at `backend/prisma/dev.db`, relative to the Prisma schema location.

### 3. Database Migration & Prisma Generation

From the `backend/` directory:

```bash
# Generate Prisma Client
npx prisma generate

# Apply migrations
npx prisma migrate dev
```

*(Optional: Use `npm run db:studio` to inspect the SQLite database using Prisma Studio).*

---

## Running the Application

### Start the Backend

From the `backend/` directory:

```bash
npm run dev
```

The backend server starts on `http://localhost:3001`.

### Start the Frontend

From the `frontend/` directory in a separate terminal:

```bash
npm run dev
```

The frontend dev server starts on `http://localhost:5173` with API requests proxied to the backend.

---

## Running Tests, Lint & Build

### Backend

From the `backend/` directory:

```bash
# Run backend integration tests
npm test

# Typecheck / Build
npm run build
```

### Frontend

From the `frontend/` directory:

```bash
# Lint frontend code
npm run lint

# Typecheck and build production bundle
npm run build
```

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
- Returns all accounts in a flat list with their computed `balance` (in öre).

**Response (HTTP 200):**

```json
{
  "status": "success",
  "data": [
    {
      "id": "cuid123",
      "code": "1000",
      "name": "Assets",
      "parentId": null,
      "balance": 150000,
      "createdAt": "2026-12-01T10:00:00.000Z"
    }
  ]
}
```

#### 2. Get Account by ID

- **`GET /api/accounts/:id`**
- Returns a single account with its computed `balance`, parent, and children (each with calculated balances).

**Response (HTTP 200):**

```json
{
  "status": "success",
  "data": {
    "id": "cuid123",
    "code": "1000",
    "name": "Assets",
    "parentId": null,
    "balance": 150000,
    "createdAt": "2026-12-01T10:00:00.000Z",
    "parent": null,
    "children": []
  }
}
```

#### 3. Create Account

- **`POST /api/accounts`**
- Creates a new root or child account.

**Request Body:**

```json
{
  "code": "1910",
  "name": "Cash",
  "parentId": "cuid123"
}
```

**Response (HTTP 201):**

```json
{
  "status": "success",
  "data": {
    "id": "cuid456",
    "code": "1910",
    "name": "Cash",
    "parentId": "cuid123",
    "balance": 0,
    "createdAt": "2026-12-01T10:05:00.000Z"
  }
}
```

---

### Ledger Entries

#### 1. Get Entries for Account

- **`GET /api/accounts/:id/entries`**
- Returns all ledger entries for the specified account in chronological order.

**Response (HTTP 200):**

```json
{
  "status": "success",
  "data": [
    {
      "id": "entry123",
      "accountId": "cuid456",
      "amount": 25000,
      "description": "Initial deposit",
      "createdAt": "2026-12-01T10:10:00.000Z"
    }
  ]
}
```

#### 2. Create Ledger Entry

- **`POST /api/accounts/:id/entries`**
- Records a new entry for a leaf account. Amount is in non-zero integer öre (positive or negative).

**Request Body:**

```json
{
  "amount": -5000,
  "description": "Office supplies"
}
```

**Response (HTTP 201):**

```json
{
  "status": "success",
  "data": {
    "id": "entry124",
    "accountId": "cuid456",
    "amount": -5000,
    "description": "Office supplies",
    "createdAt": "2026-12-01T10:15:00.000Z"
  }
}
```
