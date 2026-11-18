const crypto = require('crypto');
const mongoose = require('mongoose');
const { getStoreConfig } = require('../config/storeConfig');
const Book = require('../models/Book');
const Customer = require('../models/Customer');
const InventoryTransaction = require('../models/InventoryTransaction');
const Order = require('../models/Order');
const AppError = require('../utils/AppError');
const { calculateOrderAmounts, fromPaise, toPaise } = require('../utils/currency');
const { generateSequenceNumber } = require('../utils/generateNumbers');
const { recordAudit } = require('./auditService');
const { findOrCreateWalkInCustomer } = require('./customerService');

function consolidateLineInputs(itemsInput) {
  if (!Array.isArray(itemsInput) || itemsInput.length === 0) {
    throw new AppError('Order must include at least one book.', 400);
  }

  const qtyByBookId = new Map();
  for (const entry of itemsInput) {
    if (!entry || !entry.bookId) {
      throw new AppError('Each order item must specify a valid bookId.', 400);
    }
    const qty = Number(entry.quantity);
    if (!Number.isInteger(qty) || qty < 1) {
      throw new AppError('Item quantity must be a positive whole number.', 400);
    }
    const key = String(entry.bookId);
    qtyByBookId.set(key, (qtyByBookId.get(key) || 0) + qty);
  }

  return Array.from(qtyByBookId.entries()).map(([bookId, quantity]) => ({
    bookId,
    quantity,
  }));
}

function validateShippingAddress(shippingAddress) {
  if (!shippingAddress) {
    throw new AppError('Shipping address is required for online orders.', 400);
  }
  const requiredFields = ['street', 'city', 'state', 'postalCode', 'phone'];
  for (const field of requiredFields) {
    if (!shippingAddress[field] || !String(shippingAddress[field]).trim()) {
      throw new AppError(`Shipping address ${field} is required.`, 400);
    }
  }
  return {
    street: shippingAddress.street.trim(),
    city: shippingAddress.city.trim(),
    state: shippingAddress.state.trim(),
    postalCode: shippingAddress.postalCode.trim(),
    phone: shippingAddress.phone.trim(),
  };
}

/**
 * Shared transactional order creation engine for both Online (customer) and POS (admin/staff).
 */
async function createOrder({
  orderSource,
  itemsInput,
  customerId,
  walkInCustomerData,
  shippingAddress,
  paymentMethod,
  paymentReference = '',
  discountAmount = 0,
  notes = '',
  idempotencyKey,
  actorUser,
}) {
  if (orderSource !== 'Online' && orderSource !== 'POS') {
    throw new AppError('Order source must be Online or POS.', 400);
  }

  if (orderSource === 'Online' && actorUser.role !== 'customer') {
    throw new AppError('Online checkout requires a customer account.', 403);
  }

  if (orderSource === 'POS' && !['admin', 'staff'].includes(actorUser.role)) {
    throw new AppError('POS billing requires staff or administrator access.', 403);
  }

  const cleanIdempotencyKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim()
      ? idempotencyKey.trim()
      : undefined;

  if (cleanIdempotencyKey) {
    const existingOrder = await Order.findOne({
      idempotencyKey: cleanIdempotencyKey,
      createdBy: actorUser._id,
    }).populate('customerId', 'name email phone customerType');

    if (existingOrder) {
      return { order: existingOrder, idempotentReplay: true };
    }
  }

  const consolidatedItems = consolidateLineInputs(itemsInput);
  const storeConfig = getStoreConfig();

  let cleanShipping = null;
  let initialPaymentStatus = 'Pending';
  let initialOrderStatus = 'Pending';
  let paymentVerificationToken;
  let paymentVerifiedAt = null;
  let paymentVerifiedBy = null;
  let appliedDiscount = 0;

  if (orderSource === 'Online') {
    if (!['COD', 'Online'].includes(paymentMethod)) {
      throw new AppError('Online orders accept only COD or Online payment methods.', 400);
    }
    cleanShipping = validateShippingAddress(shippingAddress);
    if (paymentMethod === 'Online') {
      paymentVerificationToken = crypto.randomBytes(16).toString('hex');
    }
  } else {
    if (!['Cash', 'UPI', 'Card'].includes(paymentMethod)) {
      throw new AppError('POS orders accept Cash, UPI, or Card payment methods.', 400);
    }
    const parsedDiscount = Number(discountAmount || 0);
    if (!Number.isFinite(parsedDiscount) || parsedDiscount < 0) {
      throw new AppError('Discount amount cannot be negative.', 400);
    }
    appliedDiscount = parsedDiscount;
    initialPaymentStatus = 'Paid';
    initialOrderStatus = 'Delivered';
    paymentVerifiedAt = new Date();
    paymentVerifiedBy = actorUser._id;
  }

  const session = await mongoose.startSession();
  let createdOrder;

  try {
    await session.withTransaction(async () => {
      // 1. Resolve customer record inside transaction
      let resolvedCustomer = null;
      if (orderSource === 'Online') {
        resolvedCustomer = await Customer.findOne({ userId: actorUser._id }).session(session);
        if (!resolvedCustomer) {
          throw new AppError('Customer profile not found for this account.', 404);
        }
      } else if (customerId) {
        resolvedCustomer = await Customer.findById(customerId).session(session);
        if (!resolvedCustomer) {
          throw new AppError('Selected customer was not found.', 404);
        }
      } else if (walkInCustomerData) {
        const result = await findOrCreateWalkInCustomer(
          walkInCustomerData,
          actorUser,
          session
        );
        resolvedCustomer = result.customer;
      } else {
        throw new AppError('Select an existing customer or provide walk-in customer details.', 400);
      }

      if (resolvedCustomer.status === 'Blocked') {
        throw new AppError('Customer profile is blocked from placing orders.', 403);
      }

      // 2. Atomically validate & deduct stock for each book
      const orderItems = [];
      const pendingLedger = [];

      for (const reqItem of consolidatedItems) {
        const beforeBook = await Book.findOneAndUpdate(
          {
            _id: reqItem.bookId,
            status: 'Active',
            stockQuantity: { $gte: reqItem.quantity },
          },
          { $inc: { stockQuantity: -reqItem.quantity } },
          { returnDocument: 'before', session }
        );

        if (!beforeBook) {
          const bookCheck = await Book.findById(reqItem.bookId).session(session);
          if (!bookCheck || bookCheck.status !== 'Active') {
            throw new AppError('One or more requested books are unavailable.', 404);
          }
          throw new AppError(
            `Insufficient stock for "${bookCheck.title}". Available: ${bookCheck.stockQuantity}, Requested: ${reqItem.quantity}.`,
            400
          );
        }

        const unitPrice =
          beforeBook.discountPrice !== null && beforeBook.discountPrice !== undefined
            ? beforeBook.discountPrice
            : beforeBook.price;
        const lineTotal = fromPaise(toPaise(unitPrice) * reqItem.quantity);

        orderItems.push({
          bookId: beforeBook._id,
          titleSnapshot: beforeBook.title,
          authorSnapshot: beforeBook.author,
          isbnSnapshot: beforeBook.isbn,
          unitPrice,
          quantity: reqItem.quantity,
          returnedQuantity: 0,
          lineTotal,
        });

        pendingLedger.push({
          bookId: beforeBook._id,
          type: 'SALE',
          quantityChange: -reqItem.quantity,
          previousStock: beforeBook.stockQuantity,
          newStock: beforeBook.stockQuantity - reqItem.quantity,
          reason: `${orderSource} order sale`,
          performedBy: actorUser._id,
        });
      }

      // 3. Safe INR totals using configured taxRate
      const totals = calculateOrderAmounts({
        lineItems: orderItems,
        taxRatePercent: storeConfig.taxRate,
        discountRupees: appliedDiscount,
      });

      // 4. Concurrency-safe unique order and invoice numbers
      const orderNumber = await generateSequenceNumber('ORD', session);
      const invoiceNumber = await generateSequenceNumber('INV', session);

      // 5. Persist Order
      const [orderDoc] = await Order.create(
        [
          {
            orderNumber,
            invoiceNumber,
            idempotencyKey: cleanIdempotencyKey,
            orderSource,
            customerId: resolvedCustomer._id,
            createdBy: actorUser._id,
            currency: 'INR',
            items: orderItems,
            subtotal: totals.subtotal,
            taxRate: totals.taxRate,
            taxAmount: totals.taxAmount,
            discountAmount: totals.discountAmount,
            grandTotal: totals.grandTotal,
            paymentMethod,
            paymentStatus: initialPaymentStatus,
            paymentReference: paymentReference?.trim() || '',
            paymentVerificationToken,
            paymentVerifiedAt,
            paymentVerifiedBy,
            orderStatus: initialOrderStatus,
            shippingAddress: cleanShipping,
            notes: notes?.trim() || '',
          },
        ],
        { session }
      );
      createdOrder = orderDoc;

      // 6. Write InventoryTransactions with orderId reference
      const ledgerDocs = pendingLedger.map((entry) => ({
        ...entry,
        orderId: createdOrder._id,
        reason: `${orderSource} order ${orderNumber}`,
      }));
      await InventoryTransaction.insertMany(ledgerDocs, { session });

      // 7. Write AuditLog
      await recordAudit(
        {
          entityType: 'Order',
          entityId: createdOrder._id,
          action: 'ORDER_CREATED',
          performedBy: actorUser._id,
          performedByRole: actorUser.role,
          newState: {
            orderNumber,
            invoiceNumber,
            orderSource,
            grandTotal: totals.grandTotal,
            paymentStatus: initialPaymentStatus,
            orderStatus: initialOrderStatus,
          },
          details: `Created ${orderSource} order ${orderNumber} (${invoiceNumber}) for INR ${totals.grandTotal}`,
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }

  const populated = await Order.findById(createdOrder._id)
    .select('+paymentVerificationToken')
    .populate('customerId', 'name email phone customerType')
    .populate('createdBy', 'name email role');

  return { order: populated, idempotentReplay: false };
}

/**
 * Simulated server-side verification for Online pre-paid orders.
 * Clearly labeled as academic payment simulation; never accepts raw "Paid" from initial create.
 */
async function verifyOnlinePayment({
  orderId,
  verificationToken,
  outcome = 'SUCCESS',
  paymentReference,
  actorUser,
}) {
  const session = await mongoose.startSession();
  let updatedOrder;

  try {
    await session.withTransaction(async () => {
      const order = await Order.findById(orderId)
        .select('+paymentVerificationToken')
        .session(session);

      if (!order) {
        throw new AppError('Order not found.', 404);
      }

      if (
        actorUser.role === 'customer' &&
        order.createdBy.toString() !== actorUser._id.toString()
      ) {
        throw new AppError('You are not authorized to verify payment for this order.', 403);
      }

      if (order.orderSource !== 'Online' || order.paymentMethod !== 'Online') {
        throw new AppError('Payment verification applies only to Online prepaid orders.', 400);
      }

      if (order.orderStatus === 'Cancelled') {
        throw new AppError('Cannot verify payment for a cancelled order.', 400);
      }

      if (order.paymentStatus === 'Paid') {
        updatedOrder = order;
        return;
      }

      if (!verificationToken || verificationToken !== order.paymentVerificationToken) {
        throw new AppError('Invalid server payment verification token.', 400);
      }

      if (outcome !== 'SUCCESS') {
        throw new AppError('Simulated payment verification failed or was declined.', 400);
      }

      order.paymentStatus = 'Paid';
      order.paymentSimulated = true;
      order.paymentReference =
        paymentReference?.trim() || `SIM-${Date.now().toString().slice(-8)}`;
      order.paymentVerifiedAt = new Date();
      order.paymentVerifiedBy = actorUser._id;
      if (order.orderStatus === 'Pending') {
        order.orderStatus = 'Confirmed';
      }

      await order.save({ session });
      updatedOrder = order;

      await recordAudit(
        {
          entityType: 'Payment',
          entityId: order._id,
          action: 'SIMULATED_PAYMENT_VERIFIED',
          performedBy: actorUser._id,
          performedByRole: actorUser.role,
          previousState: { paymentStatus: 'Pending' },
          newState: {
            paymentStatus: 'Paid',
            paymentReference: order.paymentReference,
            orderStatus: order.orderStatus,
          },
          details: `Verified simulated online payment for ${order.orderNumber}`,
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }

  return Order.findById(updatedOrder._id)
    .populate('customerId', 'name email phone customerType')
    .populate('createdBy', 'name email role');
}

async function updateOrderStatus({ orderId, orderStatus, markPaid, actorUser }) {
  const validProgression = ['Pending', 'Confirmed', 'Packed', 'Shipped', 'Delivered'];
  if (!validProgression.includes(orderStatus)) {
    throw new AppError(
      `Invalid status "${orderStatus}". Use /cancel to cancel an order.`,
      400
    );
  }

  const session = await mongoose.startSession();
  let updatedOrder;

  try {
    await session.withTransaction(async () => {
      const order = await Order.findById(orderId).session(session);
      if (!order) {
        throw new AppError('Order not found.', 404);
      }

      if (order.orderStatus === 'Cancelled') {
        throw new AppError('Cancelled orders cannot be reopened.', 400);
      }

      const previousStatus = order.orderStatus;
      const previousPaymentStatus = order.paymentStatus;

      order.orderStatus = orderStatus;
      if (
        markPaid &&
        order.paymentMethod === 'COD' &&
        order.paymentStatus === 'Pending' &&
        orderStatus === 'Delivered'
      ) {
        order.paymentStatus = 'Paid';
        order.paymentVerifiedAt = new Date();
        order.paymentVerifiedBy = actorUser._id;
      }

      await order.save({ session });
      updatedOrder = order;

      await recordAudit(
        {
          entityType: 'Order',
          entityId: order._id,
          action: 'ORDER_STATUS_UPDATED',
          performedBy: actorUser._id,
          performedByRole: actorUser.role,
          previousState: { orderStatus: previousStatus, paymentStatus: previousPaymentStatus },
          newState: { orderStatus: order.orderStatus, paymentStatus: order.paymentStatus },
          details: `Order ${order.orderNumber} status updated: ${previousStatus} -> ${orderStatus}`,
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }

  return Order.findById(updatedOrder._id)
    .populate('customerId', 'name email phone customerType')
    .populate('createdBy', 'name email role');
}

/**
 * Idempotent cancellation: atomic status + stockRestored guard prevents duplicate restocks.
 */
async function cancelOrder({ orderId, reason, actorUser }) {
  const session = await mongoose.startSession();
  let cancelledOrder;

  try {
    await session.withTransaction(async () => {
      const existing = await Order.findById(orderId).session(session);
      if (!existing) {
        throw new AppError('Order not found.', 404);
      }

      if (
        actorUser.role === 'customer' &&
        existing.createdBy.toString() !== actorUser._id.toString()
      ) {
        throw new AppError('You are not authorized to cancel this order.', 403);
      }

      if (existing.orderStatus === 'Cancelled') {
        throw new AppError('Order is already cancelled.', 400);
      }

      if (!['Pending', 'Confirmed', 'Packed'].includes(existing.orderStatus)) {
        throw new AppError(
          `Orders in "${existing.orderStatus}" status cannot be cancelled. Use the return workflow after delivery.`,
          400
        );
      }

      const nextPaymentStatus =
        existing.paymentStatus === 'Paid' ? 'Refund Pending' : existing.paymentStatus;

      const lockedOrder = await Order.findOneAndUpdate(
        {
          _id: orderId,
          orderStatus: { $in: ['Pending', 'Confirmed', 'Packed'] },
          stockRestored: false,
        },
        {
          $set: {
            orderStatus: 'Cancelled',
            stockRestored: true,
            paymentStatus: nextPaymentStatus,
            cancelledAt: new Date(),
            cancelledBy: actorUser._id,
            cancelReason: reason?.trim() || 'Cancelled by request',
          },
        },
        { returnDocument: 'after', session }
      );

      if (!lockedOrder) {
        throw new AppError('Order cancellation already processed.', 409);
      }

      const ledgerEntries = [];
      for (const line of lockedOrder.items) {
        const beforeBook = await Book.findOneAndUpdate(
          { _id: line.bookId },
          { $inc: { stockQuantity: line.quantity } },
          { returnDocument: 'before', session }
        );

        if (beforeBook) {
          ledgerEntries.push({
            bookId: line.bookId,
            type: 'CANCELLATION_RESTORE',
            quantityChange: line.quantity,
            previousStock: beforeBook.stockQuantity,
            newStock: beforeBook.stockQuantity + line.quantity,
            orderId: lockedOrder._id,
            reason: `Cancelled order ${lockedOrder.orderNumber}`,
            performedBy: actorUser._id,
          });
        }
      }

      if (ledgerEntries.length > 0) {
        await InventoryTransaction.insertMany(ledgerEntries, { session });
      }

      await recordAudit(
        {
          entityType: 'Order',
          entityId: lockedOrder._id,
          action: 'ORDER_CANCELLED',
          performedBy: actorUser._id,
          performedByRole: actorUser.role,
          previousState: { orderStatus: existing.orderStatus, stockRestored: false },
          newState: { orderStatus: 'Cancelled', stockRestored: true },
          details: `Cancelled order ${lockedOrder.orderNumber} and restored stock once.`,
        },
        session
      );

      cancelledOrder = lockedOrder;
    });
  } finally {
    await session.endSession();
  }

  return Order.findById(cancelledOrder._id)
    .populate('customerId', 'name email phone customerType')
    .populate('createdBy', 'name email role');
}

/**
 * Delivered-order return request (separate from pre-dispatch cancellation).
 */
async function requestOrderReturn({ orderId, itemsInput, reason, actorUser }) {
  if (!reason || reason.trim().length < 5) {
    throw new AppError('Please provide a clear return reason.', 400);
  }
  const consolidated = consolidateLineInputs(itemsInput);

  const session = await mongoose.startSession();
  let updatedOrder;

  try {
    await session.withTransaction(async () => {
      const order = await Order.findById(orderId).session(session);
      if (!order) {
        throw new AppError('Order not found.', 404);
      }

      if (
        actorUser.role === 'customer' &&
        order.createdBy.toString() !== actorUser._id.toString()
      ) {
        throw new AppError('You are not authorized to request a return for this order.', 403);
      }

      if (order.orderStatus !== 'Delivered') {
        throw new AppError('Returns can only be requested for delivered orders.', 400);
      }

      // Compute pending requested quantities per book to prevent duplicate over-returns
      const pendingQtyMap = new Map();
      for (const ret of order.returns) {
        if (ret.status === 'Requested' || ret.status === 'Approved') {
          for (const ri of ret.items) {
            const key = ri.bookId.toString();
            pendingQtyMap.set(key, (pendingQtyMap.get(key) || 0) + ri.quantity);
          }
        }
      }

      const returnItems = [];
      let estimatedRefundPaise = 0;

      for (const reqItem of consolidated) {
        const orderLine = order.items.find(
          (l) => l.bookId.toString() === reqItem.bookId.toString()
        );
        if (!orderLine) {
          throw new AppError('Requested return book is not part of this order.', 400);
        }

        const pendingQty = pendingQtyMap.get(orderLine.bookId.toString()) || 0;
        const returnableQty = orderLine.quantity - orderLine.returnedQuantity - pendingQty;
        if (reqItem.quantity > returnableQty) {
          throw new AppError(
            `Cannot return ${reqItem.quantity} unit(s) of "${orderLine.titleSnapshot}". Remaining returnable: ${Math.max(0, returnableQty)}.`,
            400
          );
        }

        const effectiveSubtotalPaise = toPaise(order.subtotal) - toPaise(order.discountAmount);
        const linePaise = toPaise(orderLine.unitPrice);
        const subtotalRatio = toPaise(order.subtotal) > 0 ? effectiveSubtotalPaise / toPaise(order.subtotal) : 1;
        const unitTaxInclusivePaise = Math.round(
          linePaise * subtotalRatio * (1 + order.taxRate / 100)
        );
        estimatedRefundPaise += unitTaxInclusivePaise * reqItem.quantity;

        returnItems.push({
          bookId: orderLine.bookId,
          titleSnapshot: orderLine.titleSnapshot,
          quantity: reqItem.quantity,
          unitRefundAmount: fromPaise(unitTaxInclusivePaise),
          condition: 'Resalable',
          restocked: false,
        });
      }

      const returnNumber = await generateSequenceNumber('RET', session);

      order.returns.push({
        returnNumber,
        items: returnItems,
        reason: reason.trim(),
        refundAmount: fromPaise(estimatedRefundPaise),
        status: 'Requested',
        requestedBy: actorUser._id,
      });

      await order.save({ session });
      updatedOrder = order;

      await recordAudit(
        {
          entityType: 'Return',
          entityId: order._id,
          action: 'RETURN_REQUESTED',
          performedBy: actorUser._id,
          performedByRole: actorUser.role,
          newState: { returnNumber, items: returnItems },
          details: `Return ${returnNumber} requested on order ${order.orderNumber}`,
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }

  return Order.findById(updatedOrder._id)
    .populate('customerId', 'name email phone customerType')
    .populate('createdBy', 'name email role');
}

/**
 * Staff/Admin return processing: resalable items restock; damaged items do NOT inflate sellable stock.
 */
async function processOrderReturn({
  orderId,
  returnId,
  action,
  itemConditions = {},
  staffNotes = '',
  actorUser,
}) {
  if (!['Complete', 'Reject'].includes(action)) {
    throw new AppError('Return processing action must be Complete or Reject.', 400);
  }

  const session = await mongoose.startSession();
  let updatedOrder;

  try {
    await session.withTransaction(async () => {
      const order = await Order.findById(orderId).session(session);
      if (!order) {
        throw new AppError('Order not found.', 404);
      }

      const returnRecord = order.returns.id(returnId);
      if (!returnRecord) {
        throw new AppError('Return record not found.', 404);
      }

      if (returnRecord.status !== 'Requested') {
        throw new AppError(`Return ${returnRecord.returnNumber} has already been processed.`, 409);
      }

      if (action === 'Reject') {
        returnRecord.status = 'Rejected';
        returnRecord.processedBy = actorUser._id;
        returnRecord.processedAt = new Date();
        returnRecord.staffNotes = staffNotes?.trim() || 'Return request declined';
        await order.save({ session });
        updatedOrder = order;

        await recordAudit(
          {
            entityType: 'Return',
            entityId: order._id,
            action: 'RETURN_REJECTED',
            performedBy: actorUser._id,
            performedByRole: actorUser.role,
            newState: { returnNumber: returnRecord.returnNumber, status: 'Rejected' },
            details: `Rejected return ${returnRecord.returnNumber} on order ${order.orderNumber}`,
          },
          session
        );
        return;
      }

      const ledgerEntries = [];
      let totalRefundPaise = 0;

      for (const retItem of returnRecord.items) {
        const orderLine = order.items.find(
          (l) => l.bookId.toString() === retItem.bookId.toString()
        );
        if (!orderLine) {
          throw new AppError('Return line item does not match order.', 400);
        }

        if (orderLine.returnedQuantity + retItem.quantity > orderLine.quantity) {
          throw new AppError(
            `Cannot complete return for "${orderLine.titleSnapshot}": exceeds purchased quantity.`,
            400
          );
        }

        const condition =
          itemConditions[retItem.bookId.toString()] === 'Damaged' ? 'Damaged' : 'Resalable';
        retItem.condition = condition;
        orderLine.returnedQuantity += retItem.quantity;
        totalRefundPaise += toPaise(retItem.unitRefundAmount) * retItem.quantity;

        if (condition === 'Resalable') {
          const beforeBook = await Book.findOneAndUpdate(
            { _id: retItem.bookId },
            { $inc: { stockQuantity: retItem.quantity } },
            { returnDocument: 'before', session }
          );
          if (beforeBook) {
            retItem.restocked = true;
            ledgerEntries.push({
              bookId: retItem.bookId,
              type: 'RETURN',
              quantityChange: retItem.quantity,
              previousStock: beforeBook.stockQuantity,
              newStock: beforeBook.stockQuantity + retItem.quantity,
              orderId: order._id,
              reason: `Resalable return ${returnRecord.returnNumber} (${order.orderNumber})`,
              performedBy: actorUser._id,
            });
          }
        } else {
          // Damaged items MUST NOT increase sellable stock
          const currentBook = await Book.findById(retItem.bookId).session(session);
          retItem.restocked = false;
          if (currentBook) {
            ledgerEntries.push({
              bookId: retItem.bookId,
              type: 'DAMAGE',
              quantityChange: 0,
              previousStock: currentBook.stockQuantity,
              newStock: currentBook.stockQuantity,
              orderId: order._id,
              reason: `Damaged customer return (${retItem.quantity} unit(s)) - not restocked (${returnRecord.returnNumber})`,
              performedBy: actorUser._id,
            });
          }
        }
      }

      if (ledgerEntries.length > 0) {
        await InventoryTransaction.insertMany(ledgerEntries, { session });
      }

      returnRecord.refundAmount = fromPaise(totalRefundPaise);
      returnRecord.status = 'Completed';
      returnRecord.processedBy = actorUser._id;
      returnRecord.processedAt = new Date();
      returnRecord.staffNotes = staffNotes?.trim() || 'Return inspected and refund recorded';

      const allReturned = order.items.every((l) => l.returnedQuantity >= l.quantity);
      if (order.paymentStatus === 'Paid' || order.paymentStatus === 'Partially Refunded') {
        order.paymentStatus = allReturned ? 'Refunded' : 'Partially Refunded';
      }

      await order.save({ session });
      updatedOrder = order;

      await recordAudit(
        {
          entityType: 'Return',
          entityId: order._id,
          action: 'RETURN_PROCESSED',
          performedBy: actorUser._id,
          performedByRole: actorUser.role,
          newState: {
            returnNumber: returnRecord.returnNumber,
            refundAmount: returnRecord.refundAmount,
            paymentStatus: order.paymentStatus,
          },
          details: `Processed return ${returnRecord.returnNumber} on ${order.orderNumber}; refund INR ${returnRecord.refundAmount}`,
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }

  return Order.findById(updatedOrder._id)
    .populate('customerId', 'name email phone customerType')
    .populate('createdBy', 'name email role');
}

module.exports = {
  createOrder,
  verifyOnlinePayment,
  updateOrderStatus,
  cancelOrder,
  requestOrderReturn,
  processOrderReturn,
};

