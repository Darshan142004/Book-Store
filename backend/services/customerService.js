const Customer = require('../models/Customer');
const AppError = require('../utils/AppError');
const { normalizeEmail, normalizePhone } = require('../utils/normalizeContact');
const { recordAudit } = require('./auditService');

/**
 * Reuses an existing customer matching normalized phone or email when creating POS walk-ins.
 */
async function findOrCreateWalkInCustomer(
  { name, phone, email, address },
  actorUser,
  session = null
) {
  const cleanEmail = normalizeEmail(email);
  const cleanPhone = normalizePhone(phone);

  if (!cleanPhone && !cleanEmail) {
    throw new AppError('Customer phone number or email is required.', 400);
  }

  const orConditions = [];
  if (cleanPhone) orConditions.push({ phoneNormalized: cleanPhone });
  if (cleanEmail) orConditions.push({ email: cleanEmail });

  const query = Customer.findOne({ $or: orConditions });
  if (session) query.session(session);
  const existing = await query;

  if (existing) {
    if (existing.status === 'Blocked') {
      throw new AppError('This customer profile is blocked.', 403);
    }

    let updated = false;
    if (!existing.email && cleanEmail) {
      existing.email = cleanEmail;
      updated = true;
    }
    if (!existing.phone && phone) {
      existing.phone = phone.trim();
      updated = true;
    }
    if (address && !existing.address?.street && address.street) {
      existing.address = address;
      updated = true;
    }

    if (updated) {
      await existing.save({ session: session || undefined });
    }

    return { customer: existing, reused: true };
  }

  if (!name || name.trim().length < 2) {
    throw new AppError('Customer name is required for walk-in registration.', 400);
  }

  const payload = {
    name: name.trim(),
    email: cleanEmail,
    phone: phone ? phone.trim() : undefined,
    phoneNormalized: cleanPhone,
    address: address || {},
    customerType: 'Walk-in',
    status: 'Active',
  };

  const createdArr = await Customer.create([payload], session ? { session } : {});
  const created = createdArr[0];

  await recordAudit(
    {
      entityType: 'Customer',
      entityId: created._id,
      action: 'CUSTOMER_CREATED',
      performedBy: actorUser?._id,
      performedByRole: actorUser?.role || 'staff',
      newState: {
        name: created.name,
        phone: created.phone,
        email: created.email,
        customerType: created.customerType,
      },
      details: `Walk-in customer registered: ${created.name}`,
    },
    session
  );

  return { customer: created, reused: false };
}

/**
 * Links an existing unlinked Walk-in customer to a newly registered Online user
 * if normalized email or verified phone matches, preventing duplicate Customer rows.
 */
async function linkOrCreateOnlineCustomer(
  { user, phone, address },
  session = null
) {
  const cleanEmail = normalizeEmail(user.email);
  const cleanPhone = normalizePhone(phone);

  const orConditions = [];
  if (cleanEmail) orConditions.push({ email: cleanEmail });
  if (cleanPhone) orConditions.push({ phoneNormalized: cleanPhone });

  let existing = null;
  if (orConditions.length > 0) {
    const query = Customer.findOne({ $or: orConditions });
    if (session) query.session(session);
    existing = await query;
  }

  if (existing) {
    if (existing.userId && existing.userId.toString() !== user._id.toString()) {
      throw new AppError(
        'A registered customer account already uses this email or phone number.',
        409
      );
    }

    existing.userId = user._id;
    existing.name = existing.name || user.name;
    existing.email = existing.email || cleanEmail;
    if (phone && !existing.phone) {
      existing.phone = phone.trim();
    }
    if (address && address.street) {
      existing.address = address;
    }
    existing.customerType = 'Online';
    await existing.save({ session: session || undefined });

    await recordAudit(
      {
        entityType: 'Customer',
        entityId: existing._id,
        action: 'WALKIN_CUSTOMER_LINKED',
        performedBy: user._id,
        performedByRole: user.role,
        newState: { userId: user._id, customerType: 'Online' },
        details: `Linked existing walk-in customer (${existing.name}) to registered account.`,
      },
      session
    );

    return { customer: existing, linkedExisting: true };
  }

  const createdArr = await Customer.create(
    [
      {
        userId: user._id,
        name: user.name,
        email: cleanEmail,
        phone: phone ? phone.trim() : undefined,
        phoneNormalized: cleanPhone,
        address: address || {},
        customerType: 'Online',
        status: 'Active',
      },
    ],
    session ? { session } : {}
  );

  return { customer: createdArr[0], linkedExisting: false };
}

module.exports = {
  findOrCreateWalkInCustomer,
  linkOrCreateOnlineCustomer,
};

