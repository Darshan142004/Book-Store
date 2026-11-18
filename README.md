# PageTurner – Bookstore Inventory & Order Management System

Full-stack MERN application supporting both **Online Bookstore Shopping** and **Physical Walk-in / POS Counter Billing** over a shared catalogue, atomic MongoDB replica-set (`rs0`) transactions, INR (`₹`) paise-safe billing, printable invoices, sales analytics, and audit logs.

## Tech Stack

- **Frontend:** React 19, Vite, React Router DOM, Axios, Lucide React, CSS
- **Backend:** Node.js, Express 5 (CommonJS), Mongoose 9, JWT (`jsonwebtoken`), `bcryptjs`
- **Database:** MongoDB Community Server configured as single-node replica set `rs0` (`mongodb://127.0.0.1:27017/bookstore?replicaSet=rs0`)

## Roles

- **Admin (`admin`):** Manage books, categories, staff & user accounts, customers, inventory, orders, billing/invoices, sales reports, and audit logs.
- **Staff (`staff`):** Counter POS billing, walk-in customer registration/lookup, inventory restocking/adjustments, order fulfillment, cancellations/returns, and invoice printing.
- **Customer (`customer`):** Browse catalogue, manage cart, place online orders, simulated payment verification flow, track orders, request cancellations/returns, and print invoices.

## Setup Instructions

### 1. Environment Files

Copy `.env.example` to `.env` inside `backend/` and `frontend/`, setting a strong random `JWT_SECRET` and desired `TAX_RATE` in `backend/.env`.

### 2. Install Dependencies

```powershell
cd backend
npm install

cd ..\frontend
npm install
```

### 3. Seed Sample Data (Idempotent)

```powershell
cd backend
npm run seed
```

Optional environment variables (`SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_STAFF_EMAIL`, `SEED_STAFF_PASSWORD`, `SEED_CUSTOMER_EMAIL`, `SEED_CUSTOMER_PASSWORD`) can be set prior to seeding; otherwise secure random development passwords are generated and printed once in the terminal.

### 4. Run Servers

```powershell
# Terminal 1 – Backend API (http://localhost:5000)
cd backend
npm run dev

# Terminal 2 – Frontend App (http://localhost:5173)
cd frontend
npm run dev
```

## Verification Commands

```powershell
# Backend integration tests (MongoDB transactions, RBAC, Online + POS orders, returns, reports)
cd backend
npm test

# Frontend lint and production build
cd frontend
npm run lint
npm run build
```
