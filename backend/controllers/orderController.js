const { getStoreConfig } = require('../config/storeConfig');
const Book = require('../models/Book');
const Order = require('../models/Order');
const {
  cancelOrder,
  createOrder,
  processOrderReturn,
  requestOrderReturn,
  updateOrderStatus,
  verifyOnlinePayment,
} = require('../services/orderService');
const AppError = require('../utils/AppError');

async function getOrderConfig(req, res) {
  return res.status(200).json({
    success: true,
    config: getStoreConfig(),
  });
}

async function getStaffSummary(req, res) {
  const [totalPosOrders, pendingOnlineOrders, lowStockCount] = await Promise.all([
    Order.countDocuments({ orderSource: 'POS', orderStatus: { $ne: 'Cancelled' } }),
    Order.countDocuments({
      orderSource: 'Online',
      orderStatus: { $in: ['Pending', 'Confirmed', 'Packed'] },
    }),
    Book.countDocuments({
      status: 'Active',
      $expr: { $lte: ['$stockQuantity', '$lowStockThreshold'] },
    }),
  ]);

  return res.status(200).json({
    success: true,
    summary: {
      totalPosOrders,
      pendingOnlineOrders,
      lowStockCount,
    },
  });
}

async function placeOnlineOrder(req, res) {
  const { items, shippingAddress, paymentMethod, notes, idempotencyKey } = req.body;

  const { order, idempotentReplay } = await createOrder({
    orderSource: 'Online',
    itemsInput: items,
    shippingAddress,
    paymentMethod,
    notes,
    idempotencyKey,
    actorUser: req.user,
  });

  return res.status(idempotentReplay ? 200 : 201).json({
    success: true,
    idempotentReplay,
    message:
      paymentMethod === 'Online'
        ? 'Order created with Pending payment. Complete simulated payment verification to confirm.'
        : 'Order placed successfully (Cash on Delivery).',
    order,
    storeConfig: getStoreConfig(),
  });
}

async function placePosOrder(req, res) {
  const {
    items,
    customerId,
    walkInCustomer,
    paymentMethod,
    paymentReference,
    discountAmount,
    notes,
    idempotencyKey,
  } = req.body;

  const { order, idempotentReplay } = await createOrder({
    orderSource: 'POS',
    itemsInput: items,
    customerId,
    walkInCustomerData: walkInCustomer,
    paymentMethod,
    paymentReference,
    discountAmount,
    notes,
    idempotencyKey,
    actorUser: req.user,
  });

  return res.status(idempotentReplay ? 200 : 201).json({
    success: true,
    idempotentReplay,
    message: `POS sale ${order.orderNumber} completed and invoice ${order.invoiceNumber} generated.`,
    order,
    storeConfig: getStoreConfig(),
  });
}

async function getMyOrders(req, res) {
  const orders = await Order.find({ createdBy: req.user._id, orderSource: 'Online' })
    .select('+paymentVerificationToken')
    .populate('customerId', 'name email phone')
    .sort({ createdAt: -1 });

  return res.status(200).json({
    success: true,
    orders,
  });
}

async function getAllOrders(req, res) {
  const { orderSource, orderStatus, paymentStatus, search = '', page = 1, limit = 25 } = req.query;
  const filter = {};

  if (orderSource && orderSource !== 'All') filter.orderSource = orderSource;
  if (orderStatus && orderStatus !== 'All') filter.orderStatus = orderStatus;
  if (paymentStatus && paymentStatus !== 'All') filter.paymentStatus = paymentStatus;

  if (search && search.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ orderNumber: regex }, { invoiceNumber: regex }];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));
  const skip = (pageNum - 1) * limitNum;

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate('customerId', 'name email phone customerType')
      .populate('createdBy', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    Order.countDocuments(filter),
  ]);

  return res.status(200).json({
    success: true,
    orders,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
    },
  });
}

async function getOrderById(req, res) {
  let query = Order.findById(req.params.id)
    .populate('customerId', 'name email phone address customerType')
    .populate('createdBy', 'name email role');

  if (req.user.role === 'customer') {
    query = query.select('+paymentVerificationToken');
  }

  const order = await query;
  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  if (
    req.user.role === 'customer' &&
    order.createdBy._id.toString() !== req.user._id.toString()
  ) {
    throw new AppError('You are not authorized to view this order.', 403);
  }

  return res.status(200).json({
    success: true,
    order,
    storeConfig: getStoreConfig(),
  });
}

async function verifyOrderPayment(req, res) {
  const { verificationToken, outcome, paymentReference } = req.body;
  const order = await verifyOnlinePayment({
    orderId: req.params.id,
    verificationToken,
    outcome,
    paymentReference,
    actorUser: req.user,
  });

  return res.status(200).json({
    success: true,
    message: 'Simulated online payment verified on server.',
    order,
  });
}

async function patchOrderStatus(req, res) {
  const { orderStatus, markPaid } = req.body;
  const order = await updateOrderStatus({
    orderId: req.params.id,
    orderStatus,
    markPaid: Boolean(markPaid),
    actorUser: req.user,
  });

  return res.status(200).json({
    success: true,
    message: `Order updated to ${order.orderStatus}.`,
    order,
  });
}

async function cancelOrderHandler(req, res) {
  const { reason } = req.body;
  const order = await cancelOrder({
    orderId: req.params.id,
    reason,
    actorUser: req.user,
  });

  return res.status(200).json({
    success: true,
    message: `Order ${order.orderNumber} cancelled and stock restored.`,
    order,
  });
}

async function requestReturnHandler(req, res) {
  const { items, reason } = req.body;
  const order = await requestOrderReturn({
    orderId: req.params.id,
    itemsInput: items,
    reason,
    actorUser: req.user,
  });

  return res.status(201).json({
    success: true,
    message: 'Return request submitted for inspection.',
    order,
  });
}

async function processReturnHandler(req, res) {
  const { action, itemConditions, staffNotes } = req.body;
  const order = await processOrderReturn({
    orderId: req.params.id,
    returnId: req.params.returnId,
    action,
    itemConditions,
    staffNotes,
    actorUser: req.user,
  });

  return res.status(200).json({
    success: true,
    message: `Return ${action === 'Complete' ? 'completed' : 'rejected'} successfully.`,
    order,
  });
}

module.exports = {
  getOrderConfig,
  getStaffSummary,
  placeOnlineOrder,
  placePosOrder,
  getMyOrders,
  getAllOrders,
  getOrderById,
  verifyOrderPayment,
  patchOrderStatus,
  cancelOrderHandler,
  requestReturnHandler,
  processReturnHandler,
};

