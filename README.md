# PageTurner – Bookstore Inventory & Order Management System

A full-stack MERN application built for managing **Online Bookstore Shopping** and **Physical Walk-in / POS Counter Billing** over a shared, real-time book catalogue and atomic MongoDB replica-set (`rs0`) inventory ledger.

---

## Key Features

- **Unified Shared Inventory:** Online customer checkout and counter POS billing draw from the exact same live stock counts using conditional atomic MongoDB updates (`stockQuantity >= quantity`) inside multi-document transactions.
- **Role-Based Access Control (RBAC):**
  - **Admin (`admin`):** Full executive dashboard, book CRUD/archiving, category management, inventory restock/damage adjustments, customer management, staff & user account administration, order fulfillment/returns, INR invoices, sales reports with date filtering & CSV export, and immutable audit logs.
  - **Staff (`staff`):** Counter POS billing terminal, walk-in customer registration/lookup with automatic deduplication, inventory restocking/damage recording, order status updates, returns processing, and invoice printing.
  - **Customer (`customer`):** Public catalogue browsing with search & price/category/stock filters, persistent shopping cart, delivery checkout (COD & simulated online payment verification), order tracking timeline, eligible cancellations, post-delivery return requests, and printable invoices.
- **Quick Demo Login (Development Only):** One-click demo buttons on the Login page (`Login as Admin`, `Login as Staff`, `Login as Customer`) backed by `POST /api/auth/demo-login`, automatically disabled when `NODE_ENV=production` or `DEMO_MODE=false`.
- **INR (`₹`) Paise-Safe Billing:** Monetary calculations use integer paise arithmetic to avoid floating-point drift, storing immutable price and configurable tax snapshots on every order and unique `ORD-*` / `INV-*` sequence numbers.
- **Customer Deduplication:** Walk-in counter registrations and online sign-ups match normalized phone numbers and email addresses to prevent duplicate customer profiles.
- **Traceable Inventory & Audit Trail:** Every sale, restock, manual adjustment, damage entry, cancellation restock, and resalable/damaged return writes an `InventoryTransaction` and `AuditLog` entry.

---

## Technology Stack

- **Frontend:** React 19, Vite 8, React Router DOM 7, Axios, Lucide React, modular CSS (`oxlint` for linting)
- **Backend:** Node.js, Express 5 (CommonJS), Mongoose 9, JWT (`jsonwebtoken`), `bcryptjs`, `dotenv`, `cors`
- **Database:** MongoDB Community Server configured as replica set `rs0` (required for multi-document ACID transactions)

---

## Architecture Overview

```
React SPA (Vite :5173)
   │  Axios + JWT Bearer Interceptor + Auth/Cart/Toast Contexts
   ▼
Express 5 REST API (:5000)
   ├── Middleware: protect (JWT + Active status check), authorizeRoles, errorHandler
   ├── Controllers: auth, book, category, inventory, customer, order, user, report, audit
   └── Services:
         ├── orderService      (shared Online + POS transactional engine, verify, cancel, returns)
         ├── inventoryService  (atomic restock, adjustment, damage recording)
         ├── customerService   (normalized phone/email walk-in & online linking)
         ├── reportService     (INR aggregations, date filtering, valuation, best sellers)
         └── auditService      (immutable system action logging)
   │
   ▼
MongoDB Replica Set rs0 (bookstore database)
   └── Collections: users, customers, categories, books, orders, inventorytransactions, auditlogs, counters
```

---

## Folder Structure

```
book store/
├── backend/
│   ├── config/           # MongoDB connection & store billing config
│   ├── controllers/      # Route handlers
│   ├── middleware/       # JWT auth, RBAC role guards, error handler
│   ├── models/           # Mongoose schemas (User, Customer, Book, Category, Order, InventoryTransaction, AuditLog, Counter)
│   ├── routes/           # Express API route definitions
│   ├── services/         # Transactional business logic (orders, inventory, customers, reports, audit)
│   ├── tests/            # Node test runner API & transaction integration tests
│   ├── utils/            # Currency paise math, sequence generator, JWT, contact normalization, seedData
│   ├── .env.example
│   ├── package.json
│   └── server.js
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/   # Reusable UI (books, common, layout, orders/InvoiceTemplate)
│   │   ├── context/      # AuthContext, CartContext, ToastContext
│   │   ├── hooks/        # useAuth, useCart, useDebounce, useToast
│   │   ├── pages/
│   │   │   ├── admin/    # Dashboard, Books, Categories, Inventory, Customers, Users, Orders, Invoices, Reports, AuditLogs
│   │   │   ├── customer/ # Dashboard, Cart, Checkout, MyOrders, OrderDetails, InvoicePage
│   │   │   ├── public/   # Home, BookCatalog, BookDetails, Login, Register
│   │   │   └── staff/    # StaffDashboard, POSBilling
│   │   ├── services/     # Axios API client and endpoint wrappers
│   │   ├── styles/       # Design tokens and global stylesheets
│   │   └── utils/        # INR/date formatters and form validators
│   ├── .env.example
│   ├── package.json
│   └── vite.config.js
└── README.md
```

---

## MongoDB Replica-Set Setup (`rs0`)

MongoDB multi-document transactions require a replica set (`rs0`). On a local MongoDB installation:

1. Ensure `mongod.cfg` includes:
   ```yaml
   replication:
     replSetName: "rs0"
   ```
2. Restart the MongoDB service.
3. Initialize the replica set once using `mongosh`:
   ```javascript
   rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "127.0.0.1:27017" }] })
   rs.status()
   ```
4. Connect using: `mongodb://127.0.0.1:27017/bookstore?replicaSet=rs0`

---

## Environment Configuration

Copy the example files and configure local values (never commit real secrets):

### `backend/.env`
```env
PORT=5000
NODE_ENV=development
DEMO_MODE=true
MONGO_URI=mongodb://127.0.0.1:27017/bookstore?replicaSet=rs0
CLIENT_URL=http://localhost:5173
JWT_SECRET=<your-strong-random-secret>
JWT_EXPIRES_IN=7d
CURRENCY=INR
TAX_RATE=5
STORE_NAME=PageTurner Bookstore
STORE_ADDRESS=12 College Road, Academic Enclave, Bengaluru 560001
STORE_PHONE=+91 98000 12345
STORE_GSTIN=
```

> **Note:** `TAX_RATE` is an application-configured percentage (default `5`) used for demonstration billing and is not a legally verified GST rate. Set `DEMO_MODE=false` (and `NODE_ENV=production`) in production to disable quick demo login endpoints.

### `frontend/.env`
```env
VITE_API_BASE_URL=http://localhost:5000/api
```

---

## Installation & Running Locally

### 1. Install Dependencies
```powershell
cd backend
npm install

cd ..\frontend
npm install
```

### 2. Seed Sample Data (Idempotent)
Seeds the demo `admin`, `staff`, and `customer` accounts, 5 categories, and 6 books with initial inventory ledger entries:
```powershell
cd backend
npm run seed
```
Optional env variables (`SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_STAFF_EMAIL`, `SEED_STAFF_PASSWORD`, `SEED_CUSTOMER_EMAIL`, `SEED_CUSTOMER_PASSWORD`) can be set before seeding; otherwise random development passwords are generated and printed once in the terminal.

### 3. Run Backend & Frontend
```powershell
# Terminal 1 – Backend API (http://localhost:5000)
cd backend
npm run dev

# Terminal 2 – Frontend App (http://localhost:5173)
cd frontend
npm run dev
```

---

## Demo Login Instructions

When `NODE_ENV=development` and `DEMO_MODE=true` in `backend/.env`:
1. Open `http://localhost:5173/login`.
2. In the **Quick Demo Login** section, click:
   - **Login as Admin** → authenticates the seeded admin via `POST /api/auth/demo-login` and opens `/admin/dashboard`.
   - **Login as Staff** → authenticates the seeded staff via `POST /api/auth/demo-login` and opens `/staff/dashboard`.
   - **Login as Customer** → authenticates the seeded customer via `POST /api/auth/demo-login` and opens `/customer/dashboard`.
3. Normal email/password login and customer registration remain fully functional on the same page.

---

## API Overview

| Resource | Endpoints | Access |
|---|---|---|
| Health | `GET /api/health` | Public |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/demo-status`, `POST /api/auth/demo-login`, `GET /api/auth/me` | Public / Protected |
| Books | `GET /api/books`, `GET /api/books/:id`, `POST /api/books`, `PUT /api/books/:id`, `DELETE /api/books/:id` | Public read / Admin write |
| Categories | `GET /api/categories`, `POST /api/categories`, `PUT /api/categories/:id`, `DELETE /api/categories/:id` | Public read / Admin write |
| Inventory | `GET /api/inventory/transactions`, `GET /api/inventory/low-stock`, `POST /api/inventory/adjust` | Admin & Staff |
| Customers | `GET /api/customers`, `GET /api/customers/:id`, `POST /api/customers/walk-in`, `PATCH /api/customers/:id` | Admin & Staff |
| Orders & POS | `GET /api/orders/config`, `GET /api/orders/staff-summary`, `POST /api/orders/online`, `POST /api/orders/pos`, `GET /api/orders/my`, `GET /api/orders`, `GET /api/orders/:id`, `POST /api/orders/:id/verify-payment`, `PATCH /api/orders/:id/status`, `POST /api/orders/:id/cancel`, `POST /api/orders/:id/returns`, `PATCH /api/orders/:id/returns/:returnId` | Role-scoped |
| Users | `GET /api/users`, `POST /api/users`, `PATCH /api/users/:id` | Admin only |
| Reports | `GET /api/reports/summary`, `GET /api/reports/revenue`, `GET /api/reports/best-sellers`, `GET /api/reports/low-stock` | Admin only |
| Audit Logs | `GET /api/audit-logs` | Admin only (read-only) |

---

## Testing Instructions

```powershell
# Backend integration tests (MongoDB rs0 transactions, demo login, RBAC, CRUD, POS, Online, returns, reports)
cd backend
npm test

# Frontend lint and production build
cd frontend
npm run lint
npm run build
```

---

## Simulated Payment Explanation & Known Limitations

- **Simulated Online Payment:** Online prepaid orders (`paymentMethod: "Online"`) are created with `paymentStatus: "Pending"` and a server-generated `paymentVerificationToken`. The customer checkout screen presents an academic simulation step (**Simulate Payment Success** / **Simulate Failure**) calling `POST /api/orders/:id/verify-payment` on the server. **No real payment gateway (Razorpay, Stripe, UPI Collect, etc.) is integrated.**
- **Tax Rate:** `TAX_RATE` is configured via `backend/.env` for academic demonstration and should be adjusted to match applicable local tax rules before any real commercial use.
- **Book Covers:** Books support optional external cover image URLs (`https://...`); when omitted or unreachable, the UI renders a clean typographic hardcover fallback.
