const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { recordAudit } = require('../services/auditService');
const AppError = require('../utils/AppError');
const { normalizeEmail } = require('../utils/normalizeContact');

async function getUsers(req, res) {
  const { role, status, search = '' } = req.query;
  const filter = {};
  if (role && role !== 'All') filter.role = role;
  if (status && status !== 'All') filter.status = status;

  if (search && search.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ name: regex }, { email: regex }];
  }

  const users = await User.find(filter).sort({ createdAt: -1 });
  return res.status(200).json({
    success: true,
    users,
  });
}

async function createStaffOrAdminUser(req, res) {
  const { name, email, password, role = 'staff' } = req.body;
  const cleanEmail = normalizeEmail(email);

  if (!name || name.trim().length < 2) {
    throw new AppError('Name must be at least 2 characters.', 400);
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new AppError('Valid email is required.', 400);
  }
  if (!password || password.length < 6) {
    throw new AppError('Password must be at least 6 characters.', 400);
  }
  if (!['admin', 'staff'].includes(role)) {
    throw new AppError('Admin creation endpoint accepts only admin or staff roles.', 400);
  }

  const existing = await User.findOne({ email: cleanEmail });
  if (existing) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const created = await User.create({
    name: name.trim(),
    email: cleanEmail,
    passwordHash,
    role,
    status: 'Active',
  });

  await recordAudit({
    entityType: 'User',
    entityId: created._id,
    action: 'STAFF_USER_CREATED',
    performedBy: req.user._id,
    performedByRole: req.user.role,
    newState: { name: created.name, email: created.email, role: created.role },
    details: `Created ${role} account for ${created.email}`,
  });

  return res.status(201).json({
    success: true,
    message: `${role === 'admin' ? 'Admin' : 'Staff'} account created.`,
    user: {
      id: created._id,
      _id: created._id,
      name: created.name,
      email: created.email,
      role: created.role,
      status: created.status,
      createdAt: created.createdAt,
    },
  });
}

async function updateUserAccount(req, res) {
  const { role, status, name } = req.body;
  const user = await User.findById(req.params.id);
  if (!user) {
    throw new AppError('User account not found.', 404);
  }

  if (user._id.toString() === req.user._id.toString() && status === 'Suspended') {
    throw new AppError('You cannot suspend your own active admin account.', 400);
  }
  if (user._id.toString() === req.user._id.toString() && role && role !== 'admin') {
    throw new AppError('You cannot change your own administrator role.', 400);
  }

  const previousState = { role: user.role, status: user.status, name: user.name };

  if (name && name.trim().length >= 2) user.name = name.trim();
  if (role && ['admin', 'staff', 'customer'].includes(role)) user.role = role;
  if (status && ['Active', 'Suspended'].includes(status)) user.status = status;

  await user.save();

  await recordAudit({
    entityType: 'User',
    entityId: user._id,
    action:
      previousState.status !== user.status ? 'USER_STATUS_CHANGED' : 'USER_UPDATED',
    performedBy: req.user._id,
    performedByRole: req.user.role,
    previousState,
    newState: { role: user.role, status: user.status, name: user.name },
    details: `Updated user ${user.email}`,
  });

  return res.status(200).json({
    success: true,
    message: 'User updated successfully.',
    user,
  });
}

module.exports = {
  getUsers,
  createStaffOrAdminUser,
  updateUserAccount,
};

