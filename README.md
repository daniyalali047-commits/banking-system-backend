# LedgerLoom

**LedgerLoom** is a Node.js/Express banking-system API prototype. It provides user registration and OTP verification, JWT-based authentication, user accounts, ledger-derived balances, idempotent account transfers, system-user initial funding, and email notifications.

> This repository is a learning/prototype backend, not a production banking or payment platform. Review the security and operational limitations below before exposing it to real users or funds.

## Contents

- [Features](#features)
- [Technology](#technology)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [API](#api)
- [Data model](#data-model)
- [Transaction behavior](#transaction-behavior)
- [Current limitations](#current-limitations)
- [Scripts and tests](#scripts-and-tests)

## Features

- User registration with a hashed password and email OTP verification.
- OTP verification and resend endpoints; OTPs expire after 10 minutes.
- JWT authentication using a cookie or a Bearer token.
- Password hashing and comparison using bcrypt.
- User account creation and balance lookup.
- A ledger model with immutable entries and balances calculated from credits minus debits.
- Double-entry transfers recorded in a MongoDB session transaction.
- Idempotency keys and a unique database index on transaction idempotency keys.
- Initial funding through a system-user account.
- Welcome, transfer-completion, and transfer-failure email notifications.
- JWT token blacklist records with a seven-day MongoDB TTL index.

## Technology

- Node.js with ES modules
- Express 5
- MongoDB and Mongoose
- JWT (`jsonwebtoken`)
- bcrypt
- Nodemailer (Gmail SMTP configuration)

## Architecture

```text
server.js
└── src/
    ├── index.js                          Express app and route mounting
    ├── db-config/db.js                   MongoDB connection
    ├── controllers/
    │   ├── user-controller.js            Registration, OTP, login, logout
    │   ├── account.controller.js         Account creation and balance lookup
    │   └── transaction-controller.js     Transfers and system initial funding
    ├── middleware/
    │   ├── auth-middlware.js             User JWT and blacklist checks
    │   └── system-middleware.js          System-user authorization
    ├── models/
    │   ├── user-model.js
    │   ├── user-acc-model.js
    │   ├── transaction-model.js
    │   ├── ledgerSchema.js
    │   └── token-blacklist-model.js
    ├── routes/
    │   ├── auth.routes.js
    │   ├── account-route.js
    │   └── transaction-route.js
    ├── services/welcome-email.js         OTP and transaction email delivery
    └── external-services-balance-check/
        └── service1.js                   Ledger aggregation for account balance
```

The Express application parses JSON request bodies and cookies, then mounts the auth, account, and transaction routers under `/api/auth`, `/api/account`, and `/api/transaction`.

## Getting started

### Prerequisites

- A supported Node.js release and npm.
- MongoDB configured as a replica set (or MongoDB Atlas) for multi-document transactions.
- SMTP credentials if email delivery is required.

### Install and run

```bash
npm install
```

Create a `.env` file in the project root using the variables listed below, then start the development server:

```bash
npm run dev
```

The server listens on port `3000` by default. Set `PORT` to use another port.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP port; defaults to `3000`. |
| `MONGO_URI` | MongoDB connection string. Transaction routes require a deployment that supports multi-document transactions. |
| `JWT_SECRET` | Secret used to sign and verify JWTs. Keep it private and use a strong random value. |
| `APP_USER` | Gmail SMTP username and welcome-email sender address. |
| `APP_PASS` | Gmail SMTP app password. |
| `EMAIL_USER` | Sender address currently used by transfer-completion and transfer-failure emails. |

Email sender configuration is inconsistent in the current implementation: welcome emails use `APP_USER`, while transfer emails use `EMAIL_USER`; configure both to avoid missing or invalid sender addresses.

Never commit `.env` or real credentials.

## API

All request bodies must be valid JSON and use `Content-Type: application/json`. Authenticated endpoints accept the JWT from the `token` cookie or an `Authorization: Bearer <token>` header, except where noted.

### Authentication

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Create an account and send an OTP. |
| `POST` | `/api/auth/verify-otp` | Public | Verify an email using its OTP. |
| `POST` | `/api/auth/resend-otp` | Public | Send a replacement OTP. |
| `POST` | `/api/auth/login` | Public | Authenticate and issue a JWT. |
| `POST` | `/api/auth/logout` | Cookie required | Clear the token cookie and attempt to blacklist the token. |

Example registration request:

```json
{
  "username": "sam",
  "email": "sam@example.com",
  "password": "replace-with-a-strong-password"
}
```

OTP verification expects `email` and `otp`. Login expects `email` and `password`. Resending an OTP expects `email`.

### Accounts

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/account` | Authenticated user | Create the user's account (currency defaults to `PKR`). |
| `GET` | `/api/account/get-accounts` | Authenticated user | List accounts associated with the current user. |
| `GET` | `/api/account/user-balance/:accountId` | Authenticated account owner | Calculate an account balance from its ledger entries. |

Example balance request:

```text
GET /api/account/user-balance/<account-id>
```

### Transactions

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/transaction/new-transaction` | Authenticated user | Transfer funds between accounts. |
| `POST` | `/api/transaction/system/initial-funds` | System user | Fund a recipient account from the system user's account. |

Transfer request:

```json
{
  "fromAccount": "<sender-account-id>",
  "toAccount": "<recipient-account-id>",
  "amount": 25,
  "idempotencykey": "client-generated-unique-key"
}
```

The transfer controller validates required fields, a positive numeric amount, account existence and status, and sender balance. It records a transaction and a debit/credit ledger pair in a MongoDB session. The idempotency key is unique in the transaction collection. Reusing a completed key returns the existing transaction; in-progress or failed/reversed transactions return a conflict response.

Initial funding expects `toAccount`, `amount`, and `idempotencykey`. It uses the account associated with the authenticated system user as the source account.

### Authentication notes

- JWTs expire after two days.
- Registration returns a JWT before OTP verification; callers should verify the email before treating the account as verified.
- The logout endpoint is not mounted with the auth middleware, but its controller requires a token cookie; Bearer-token-only callers cannot log out through that route as currently implemented.

## Data model

- **User**: username, email, bcrypt-hashed password, system-user flag, email-verification state, and OTP hash/expiry.
- **User account**: owner reference, status (`ACTIVE`, `FROZEN`, or `CLOSED`), currency (defaults to `PKR`), and timestamps.
- **Transaction**: reference ID, source and destination account references, amount, unique idempotency key, status (`PENDING`, `COMPLETED`, `FAILED`, or `REVERSED`), and timestamps.
- **Ledger entry**: account, transaction, amount, and type (`CREDIT` or `DEBIT`). Entries are intended to be immutable.
- **Token blacklist**: token string and timestamps; records are configured to expire after seven days.

Account balances are computed as:

```text
sum(CREDIT amounts) - sum(DEBIT amounts)
```

## Transaction behavior

Transfers use MongoDB transactions so the transaction record and both ledger entries are committed or rolled back together. The API derives balances from the ledger rather than storing a separate mutable balance field. MongoDB standalone deployments do not support the multi-document transactions used here; use a replica set or Atlas deployment.

The transfer controller currently includes a 15-second delay and an in-memory set to simulate and reject duplicate in-flight requests. The in-memory set only coordinates requests handled by the same Node.js process; it is not shared across multiple server instances.

## Current limitations

This project should not be treated as production-ready. Important gaps visible in the current code include:

- The transfer controller does not verify that the authenticated user owns `fromAccount`. An authenticated caller may be able to specify another user's source account.
- The in-flight idempotency set is process-local; database uniqueness is still needed to handle concurrent requests across processes.
- The transfer's balance check occurs before its transaction starts, so concurrent transfers can race against the same available balance.
- Account ownership is checked for balance lookup, but account creation's one-account-per-user rule is enforced by an application query rather than a unique database constraint.
- There is no API route for provisioning a system user. The system-user account must be provisioned through a trusted administrative process or database setup.
- Login does not currently require `isVerified` to be true.
- JWT cookies are set without explicit `httpOnly`, `secure`, or `sameSite` options.
- The logout controller does not await blacklist insertion and only reads the cookie token.
- Initial funding does not use a `try/catch/finally` around its MongoDB session; a failed operation may leave cleanup incomplete.
- Transfer email configuration uses a different sender variable than welcome-email configuration.
- No automated test suite is configured in `package.json`.

Use the code as a prototype and complete appropriate authorization, concurrency control, transaction/session handling, validation, testing, monitoring, and operational review before deployment.

## Scripts and tests

| Command | Behavior |
| --- | --- |
| `npm run dev` | Starts `server.js` under nodemon. |
| `npm test` | Not implemented; currently exits with “Error: no test specified”. |
