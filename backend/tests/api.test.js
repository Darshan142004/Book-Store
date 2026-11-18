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
    performedBy: { $in: createdIds.users },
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

  const revenue = await apiFetch('/api/reports/revenue?period=daily', { token: adminToken });
  assert.equal(revenue.status, 200);
  assert.ok(Array.isArray(revenue.data.series));

  const audits = await apiFetch('/api/audit-logs', { token: adminToken });
  assert.equal(audits.status, 200);
  assert.ok(audits.data.logs.length > 0);
});

