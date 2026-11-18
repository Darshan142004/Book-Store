const Customer = require('../models/Customer');
const Order = require('../models/Order');
const { recordAudit } = require('../services/auditService');
const { findOrCreateWalkInCustomer } = require('../services/customerService');
const AppError = require('../utils/AppError');

async function getCustomers(req, res) {
  const { search = '', customerType, status } = req.query;
  const filter = {};

  if (customerType && customerType !== 'All') filter.customerType = customerType;
  if (status && status !== 'All') filter.status = status;

  if (search && search.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }, { phoneNormalized: regex }];
  }

  const customers = await Customer.find(filter).sort({ createdAt: -1 }).limit(100);
  return res.status(200).json({
    success: true,
    customers,
  });
}

async function getCustomerById(req, res) {
  const customer = await Customer.findById(req.params.id);
  if (!customer) {
    throw new AppError('Customer not found.', 404);
  }

  const orders = await Order.find({ customerId: customer._id })
    .sort({ createdAt: -1 })
    .select('orderNumber invoiceNumber orderSource grandTotal orderStatus paymentStatus createdAt');

  return res.status(200).json({
    success: true,
    customer,
    orders,
  });
}

async function createOrReuseWalkIn(req, res) {
  const { name, phone, email, address } = req.body;
  const { customer, reused } = await findOrCreateWalkInCustomer(
    { name, phone, email, address },
    req.user
  );

  return res.status(reused ? 200 : 201).json({
    success: true,
    reused,
    message: reused
      ? `Reused existing customer record for ${customer.name}.`
      : `Registered walk-in customer ${customer.name}.`,
    customer,
  });
}

async function updateCustomerStatus(req, res) {
  const { status, name, phone, email, address } = req.body;
  const customer = await Customer.findById(req.params.id);
  if (!customer) {
    throw new AppError('Customer not found.', 404);
  }

  const previousState = { status: customer.status, name: customer.name };
  if (status && ['Active', 'Blocked'].includes(status)) {
    customer.status = status;
  }
  if (name) customer.name = name.trim();
  if (phone !== undefined) customer.phone = phone.trim() || undefined;
  if (email !== undefined) customer.email = email.trim() || undefined;
  if (address) customer.address = address;

  await customer.save();

  await recordAudit({
    entityType: 'Customer',
    entityId: customer._id,
    action: 'CUSTOMER_UPDATED',
    performedBy: req.user._id,
    performedByRole: req.user.role,
    previousState,
    newState: { status: customer.status, name: customer.name },
    details: `Updated customer "${customer.name}"`,
  });

  return res.status(200).json({
    success: true,
    message: 'Customer updated.',
    customer,
  });
}

module.exports = {
  getCustomers,
  getCustomerById,
  createOrReuseWalkIn,
  updateCustomerStatus,
};

