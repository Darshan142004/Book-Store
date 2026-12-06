require('dotenv').config();

const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

const connectDB = require('../config/db');
const app = require('../server');
const AuditLog = require('../models/AuditLog');
const Book = require('../models/Book');
const Category = require('../models/Category');
const Customer = require('../models/Customer');
const InventoryTransaction = require('../models/InventoryTransaction');
const Order = require('../models/Order');
const User = require('../models/User');
const generateToken = require('../utils/generateToken');

let server;
let baseUrl;
const testStartedAt = new Date();

const createdIds = {
  users: [],
  customers: [],
  categories: [],
  books: [],
  orders: [],
};

let adminUser;
let staffUser;
let customerUser;
let adminToken;
let staffToken;
let customerToken;
let testCategory;
let bookA;
let bookB;

async function apiFetch(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

test.before(async () => {
  await connectDB();
  server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;

  const suffix = Date.now();
  const hash = await bcrypt.hash('TestPass#2026', 10);

  adminUser = await User.create({
    name: 'Test Admin',
    email: `test.admin.${suffix}@bookstore.test`,
    passwordHash: hash,
    role: 'admin',
  });
  staffUser = await User.create({
    name: 'Test Staff',
    email: `test.staff.${suffix}@bookstore.test`,
    passwordHash: hash,
    role: 'staff',
  });
  customerUser = await User.create({
    name: 'Test Customer',
    email: `test.customer.${suffix}@bookstore.test`,
    passwordHash: hash,
    role: 'customer',
  });
  createdIds.users.push(adminUser._id, staffUser._id, customerUser._id);

  const custDoc = await Customer.create({
    userId: customerUser._id,
    name: customerUser.name,
    email: customerUser.email,
    phone: `90000${String(suffix).slice(-5)}`,
    customerType: 'Online',
  });
  createdIds.customers.push(custDoc._id);

  adminToken = generateToken(adminUser);
  staffToken = generateToken(staffUser);
  customerToken = generateToken(customerUser);

  testCategory = await Category.create({
    name: `Test Cat ${suffix}`,
    slug: `test-cat-${suffix}`,
  });
  createdIds.categories.push(testCategory._id);

  bookA = await Book.create({
    title: `Transaction Book A ${suffix}`,
    author: 'Author A',
    isbn: `TST-A-${suffix}`,
    categoryId: testCategory._id,
    price: 400,
    discountPrice: 350,
    stockQuantity: 10,
    lowStockThreshold: 3,
  });
  bookB = await Book.create({
    title: `Transaction Book B ${suffix}`,
    author: 'Author B',
    isbn: `TST-B-${suffix}`,
    categoryId: testCategory._id,
    price: 200,
    stockQuantity: 2,
    lowStockThreshold: 5,
  });
  createdIds.books.push(bookA._id, bookB._id);
});

test.after(async () => {
  await InventoryTransaction.deleteMany({ bookId: { $in: createdIds.books } });
  await Order.deleteMany({ _id: { $in: createdIds.orders } });
  await Book.deleteMany({ _id: { $in: createdIds.books } });
  await Category.deleteMany({ _id: { $in: createdIds.categories } });
  await Customer.deleteMany({ _id: { $in: createdIds.customers } });
  await User.deleteMany({ _id: { $in: createdIds.users } });
  await AuditLog.deleteMany({
    $or: [
      { performedBy: { $in: createdIds.users } },
      { action: 'DEMO_LOGIN', createdAt: { $gte: testStartedAt } },
    ],
  });

  await new Promise((resolve) => server.close(resolve));
  await mongoose.connection.close();
});

test('Health check reports connected bookstore database and INR currency', async () => {
  const res = await apiFetch('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.data.database, 'Connected');
  assert.equal(res.data.currency, 'INR');
});

test('Role authorization blocks unauthorized actions cleanly', async () => {
  const custCreateBook = await apiFetch('/api/books', {
    method: 'POST',
    token: customerToken,
    body: { title: 'Blocked', author: 'A', isbn: 'X', categoryId: testCategory._id, price: 100 },
  });
  assert.equal(custCreateBook.status, 403);

  const custPos = await apiFetch('/api/orders/pos', {
    method: 'POST',
    token: customerToken,
    body: { items: [{ bookId: bookA._id, quantity: 1 }], paymentMethod: 'Cash' },
  });
  assert.equal(custPos.status, 403);

  const staffReport = await apiFetch('/api/reports/summary', { token: staffToken });
  assert.equal(staffReport.status, 403);
});

test('Multi-book order transaction rolls back all stock changes on insufficient stock', async () => {
  const beforeA = await Book.findById(bookA._id);
  const res = await apiFetch('/api/orders/online', {
    method: 'POST',
    token: customerToken,
    body: {
      items: [
        { bookId: bookA._id, quantity: 2 },
        { bookId: bookB._id, quantity: 5 }, // exceeds stockQuantity (2)
      ],
      paymentMethod: 'COD',
      shippingAddress: {
        street: '10 Test St',
        city: 'Bengaluru',
        state: 'KA',
        postalCode: '560001',
        phone: '9876543210',
      },
    },
  });

  assert.equal(res.status, 400);
  assert.match(res.data.message, /Insufficient stock/i);

  const afterA = await Book.findById(bookA._id);
  assert.equal(afterA.stockQuantity, beforeA.stockQuantity);
});

test('Online order enforces server payment verification, idempotency, and idempotent cancellation', async () => {
  const idempKey = `idem-${Date.now()}`;
  const payload = {
    items: [{ bookId: bookA._id, quantity: 2 }],
    paymentMethod: 'Online',
    idempotencyKey: idempKey,
    shippingAddress: {
      street: '10 Test St',
      city: 'Bengaluru',
      state: 'KA',
      postalCode: '560001',
      phone: '9876543210',
    },
  };

  const first = await apiFetch('/api/orders/online', {
    method: 'POST',
    token: customerToken,
    body: payload,
  });
  assert.equal(first.status, 201);
  const order = first.data.order;
  createdIds.orders.push(order._id);

  assert.equal(order.orderSource, 'Online');
  assert.equal(order.currency, 'INR');
  assert.equal(order.paymentStatus, 'Pending');
  assert.equal(order.subtotal, 700); // 2 * 350 discountPrice

  // Replay with same idempotencyKey must not deduct stock twice
  const replay = await apiFetch('/api/orders/online', {
    method: 'POST',
    token: customerToken,
    body: payload,
  });
  assert.equal(replay.status, 200);
  assert.equal(replay.data.idempotentReplay, true);
  assert.equal(replay.data.order._id, order._id);
  assert.equal((await Book.findById(bookA._id)).stockQuantity, 8);

  // Verify simulated payment
  const verified = await apiFetch(`/api/orders/${order._id}/verify-payment`, {
    method: 'POST',
    token: customerToken,
    body: {
      verificationToken: order.paymentVerificationToken,
      outcome: 'SUCCESS',
    },
  });
  assert.equal(verified.status, 200);
  assert.equal(verified.data.order.paymentStatus, 'Paid');
  assert.equal(verified.data.order.orderStatus, 'Confirmed');

  // Cancel once -> restores stock from 8 back to 10
  const cancel1 = await apiFetch(`/api/orders/${order._id}/cancel`, {
    method: 'POST',
    token: customerToken,
    body: { reason: 'Ordered wrong edition' },
  });
  assert.equal(cancel1.status, 200);
  assert.equal(cancel1.data.order.orderStatus, 'Cancelled');
  assert.equal((await Book.findById(bookA._id)).stockQuantity, 10);

  // Second cancel attempt must fail and NOT restore stock again
  const cancel2 = await apiFetch(`/api/orders/${order._id}/cancel`, {
    method: 'POST',
    token: customerToken,
    body: { reason: 'Duplicate cancel' },
  });
  assert.equal(cancel2.status, 400);
  assert.equal((await Book.findById(bookA._id)).stockQuantity, 10);
});

test('POS order deduplicates walk-in customer, completes immediately, and processes resalable vs damaged returns', async () => {
  const walkInPhone = `98${String(Date.now()).slice(-8)}`;

  const pos1 = await apiFetch('/api/orders/pos', {
    method: 'POST',
    token: staffToken,
    body: {
      items: [
        { bookId: bookA._id, quantity: 2 },
        { bookId: bookB._id, quantity: 1 },
      ],
      walkInCustomer: {
        name: 'WalkIn Buyer',
        phone: walkInPhone,
      },
      paymentMethod: 'UPI',
      paymentReference: 'UPI-123456',
      discountAmount: 50,
    },
  });
  assert.equal(pos1.status, 201);
  const order1 = pos1.data.order;
  createdIds.orders.push(order1._id);
  createdIds.customers.push(order1.customerId._id);

  assert.equal(order1.orderSource, 'POS');
  assert.equal(order1.paymentStatus, 'Paid');
  assert.equal(order1.orderStatus, 'Delivered');
  assert.equal(order1.createdBy._id, staffUser._id.toString());

  // Second POS order with formatted same phone must reuse existing Walk-in customer
  const pos2 = await apiFetch('/api/orders/pos', {
    method: 'POST',
    token: staffToken,
    body: {
      items: [{ bookId: bookB._id, quantity: 1 }],
      walkInCustomer: {
        name: 'WalkIn Duplicate Attempt',
        phone: `+91 ${walkInPhone}`,
      },
      paymentMethod: 'Cash',
    },
  });
  assert.equal(pos2.status, 201);
  createdIds.orders.push(pos2.data.order._id);
  assert.equal(pos2.data.order.customerId._id, order1.customerId._id);

  // Delivered order cannot be cancelled
  const cancelDelivered = await apiFetch(`/api/orders/${order1._id}/cancel`, {
    method: 'POST',
    token: staffToken,
    body: { reason: 'Should fail' },
  });
  assert.equal(cancelDelivered.status, 400);

  // Request return for 1 unit of bookA and 1 unit of bookB
  const retReq = await apiFetch(`/api/orders/${order1._id}/returns`, {
    method: 'POST',
    token: staffToken,
    body: {
      items: [
        { bookId: bookA._id, quantity: 1 },
        { bookId: bookB._id, quantity: 1 },
      ],
      reason: 'One book extra, one cover damaged in store bag',
    },
  });
  assert.equal(retReq.status, 201);
  const returnId = retReq.data.order.returns[0]._id;

  const stockABeforeReturn = (await Book.findById(bookA._id)).stockQuantity;
  const stockBBeforeReturn = (await Book.findById(bookB._id)).stockQuantity;

  // Process return: bookA Resalable (restocked), bookB Damaged (NOT restocked)
  const retDone = await apiFetch(`/api/orders/${order1._id}/returns/${returnId}`, {
    method: 'PATCH',
    token: staffToken,
    body: {
      action: 'Complete',
      itemConditions: {
        [bookA._id]: 'Resalable',
        [bookB._id]: 'Damaged',
      },
      staffNotes: 'Inspected at counter',
    },
  });
  assert.equal(retDone.status, 200);
  assert.equal(retDone.data.order.paymentStatus, 'Partially Refunded');

  const stockAAfterReturn = (await Book.findById(bookA._id)).stockQuantity;
  const stockBAfterReturn = (await Book.findById(bookB._id)).stockQuantity;
  assert.equal(stockAAfterReturn, stockABeforeReturn + 1);
  assert.equal(stockBAfterReturn, stockBBeforeReturn); // Damaged item did NOT increase sellable stock
});

test('Admin reports and audit logs aggregate Online & POS sales accurately', async () => {
  const summary = await apiFetch('/api/reports/summary', { token: adminToken });
  assert.equal(summary.status, 200);
  assert.ok(summary.data.summary.posSales > 0);
  assert.ok(summary.data.summary.totalSales >= summary.data.summary.posSales);
  assert.ok(typeof summary.data.summary.totalUsers === 'number');
  assert.ok(typeof summary.data.summary.totalStaff === 'number');
  assert.ok(typeof summary.data.summary.inventoryValue === 'number');

  const todayIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const filteredSummary = await apiFetch(
    `/api/reports/summary?startDate=${todayIst}&endDate=${todayIst}`,
    { token: adminToken }
  );
  assert.equal(filteredSummary.status, 200);
  assert.ok(filteredSummary.data.summary.totalOrders >= 1);

  const revenue = await apiFetch('/api/reports/revenue?period=daily', { token: adminToken });
  assert.equal(revenue.status, 200);
  assert.ok(Array.isArray(revenue.data.series));

  const audits = await apiFetch('/api/audit-logs', { token: adminToken });
  assert.equal(audits.status, 200);
  assert.ok(audits.data.logs.length > 0);

  // Staff and customers cannot view or modify audit logs
  const staffAudit = await apiFetch('/api/audit-logs', { token: staffToken });
  assert.equal(staffAudit.status, 403);
  const deleteAudit = await apiFetch(`/api/audit-logs/${audits.data.logs[0]._id}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(deleteAudit.status, 404);
});

test('Demo login authenticates seeded roles when enabled and blocks when disabled', async () => {
  const origDemoMode = process.env.DEMO_MODE;
  const origNodeEnv = process.env.NODE_ENV;

  try {
    process.env.NODE_ENV = 'development';
    process.env.DEMO_MODE = 'true';

    const statusRes = await apiFetch('/api/auth/demo-status');
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.data.demoEnabled, true);

    for (const role of ['admin', 'staff', 'customer']) {
      const demoRes = await apiFetch('/api/auth/demo-login', {
        method: 'POST',
        body: { role },
      });
      assert.equal(demoRes.status, 200);
      assert.equal(demoRes.data.user.role, role);
      assert.ok(demoRes.data.token);

      const meRes = await apiFetch('/api/auth/me', { token: demoRes.data.token });
      assert.equal(meRes.status, 200);
      assert.equal(meRes.data.user.role, role);
    }

    // Verify invalid role rejected
    const badRole = await apiFetch('/api/auth/demo-login', {
      method: 'POST',
      body: { role: 'superadmin' },
    });
    assert.equal(badRole.status, 400);

    // Disabled when DEMO_MODE=false
    process.env.DEMO_MODE = 'false';
    const disabledStatus = await apiFetch('/api/auth/demo-status');
    assert.equal(disabledStatus.data.demoEnabled, false);
    const disabledLogin = await apiFetch('/api/auth/demo-login', {
      method: 'POST',
      body: { role: 'admin' },
    });
    assert.equal(disabledLogin.status, 403);

    // Disabled in production even if DEMO_MODE=true
    process.env.DEMO_MODE = 'true';
    process.env.NODE_ENV = 'production';
    const prodLogin = await apiFetch('/api/auth/demo-login', {
      method: 'POST',
      body: { role: 'customer' },
    });
    assert.equal(prodLogin.status, 403);
  } finally {
    process.env.DEMO_MODE = origDemoMode;
    process.env.NODE_ENV = origNodeEnv;
  }
});

test('Book & category CRUD, price filtering, and referenced-category protection work properly', async () => {
  const suffix = Date.now();
  const catRes = await apiFetch('/api/categories', {
    method: 'POST',
    token: adminToken,
    body: { name: `Temp Category ${suffix}`, description: 'CRUD test' },
  });
  assert.equal(catRes.status, 201);
  const tempCatId = catRes.data.category._id;
  createdIds.categories.push(tempCatId);

  const bookRes = await apiFetch('/api/books', {
    method: 'POST',
    token: adminToken,
    body: {
      title: `CRUD Book ${suffix}`,
      author: 'Test Author',
      isbn: `9780000${String(suffix).slice(-6)}`,
      categoryId: tempCatId,
      price: 650,
      discountPrice: 520,
      stockQuantity: 7,
      lowStockThreshold: 2,
    },
  });
  assert.equal(bookRes.status, 201);
  const tempBookId = bookRes.data.book._id;
  createdIds.books.push(tempBookId);

  // Price filter should include book (effective price 520)
  const priceMatch = await apiFetch('/api/books?minPrice=500&maxPrice=550');
  assert.equal(priceMatch.status, 200);
  assert.ok(priceMatch.data.books.some((b) => b._id === tempBookId));

  const priceMiss = await apiFetch('/api/books?minPrice=9000');
  assert.equal(priceMiss.status, 200);
  assert.equal(priceMiss.data.books.some((b) => b._id === tempBookId), false);

  // Category referenced by book cannot be deleted
  const blockedCatDel = await apiFetch(`/api/categories/${tempCatId}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(blockedCatDel.status, 400);

  // Delete unused book, then delete category cleanly
  const delBook = await apiFetch(`/api/books/${tempBookId}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(delBook.status, 200);
  assert.equal(delBook.data.archived, false);

  const delCat = await apiFetch(`/api/categories/${tempCatId}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(delCat.status, 200);
});

test('Inventory adjustments enforce non-negative stock and staff summary returns counts', async () => {
  const before = (await Book.findById(bookB._id)).stockQuantity;

  const restockRes = await apiFetch('/api/inventory/adjust', {
    method: 'POST',
    token: staffToken,
    body: {
      bookId: bookB._id,
      type: 'RESTOCK',
      quantity: 3,
      reason: 'Shelf restock test',
    },
  });
  assert.equal(restockRes.status, 200);
  assert.equal(restockRes.data.book.stockQuantity, before + 3);

  const negativeAttempt = await apiFetch('/api/inventory/adjust', {
    method: 'POST',
    token: staffToken,
    body: {
      bookId: bookB._id,
      type: 'DAMAGE',
      quantity: before + 50,
      reason: 'Exceeds stock',
    },
  });
  assert.equal(negativeAttempt.status, 400);
  assert.equal((await Book.findById(bookB._id)).stockQuantity, before + 3);

  const staffSum = await apiFetch('/api/orders/staff-summary', { token: staffToken });
  assert.equal(staffSum.status, 200);
  assert.ok(typeof staffSum.data.summary.totalPosOrders === 'number');
});

test('User management prevents passwordHash exposure, blocks suspended users, and blocks self-demotion', async () => {
  const suffix = Date.now();
  const createStaff = await apiFetch('/api/users', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Temp Counter Staff',
      email: `temp.staff.${suffix}@bookstore.test`,
      password: 'StaffPass#123',
      role: 'staff',
    },
  });
  assert.equal(createStaff.status, 201);
  const newStaffId = createStaff.data.user._id;
  createdIds.users.push(newStaffId);
  assert.equal(createStaff.data.user.passwordHash, undefined);

  // Users list never exposes passwordHash
  const listRes = await apiFetch('/api/users', { token: adminToken });
  assert.equal(listRes.status, 200);
  assert.ok(listRes.data.users.every((u) => u.passwordHash === undefined));

  // Suspend staff -> login must fail with 403
  const suspendRes = await apiFetch(`/api/users/${newStaffId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'Suspended' },
  });
  assert.equal(suspendRes.status, 200);

  const blockedLogin = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: { email: `temp.staff.${suffix}@bookstore.test`, password: 'StaffPass#123' },
  });
  assert.equal(blockedLogin.status, 403);

  // Admin cannot demote themselves
  const selfDemote = await apiFetch(`/api/users/${adminUser._id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { role: 'customer' },
  });
  assert.equal(selfDemote.status, 400);
});

