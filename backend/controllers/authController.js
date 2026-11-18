const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const User = require('../models/User');
const { recordAudit } = require('../services/auditService');
const { linkOrCreateOnlineCustomer } = require('../services/customerService');
const AppError = require('../utils/AppError');
const generateToken = require('../utils/generateToken');
const { normalizeEmail } = require('../utils/normalizeContact');

function formatSafeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
  };
}

async function register(req, res) {
  const { name, email, password, phone, address } = req.body;
  const cleanEmail = normalizeEmail(email);

  if (!name || name.trim().length < 2) {
    throw new AppError('Full name must be at least 2 characters.', 400);
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new AppError('Please provide a valid email address.', 400);
  }
  if (!password || password.length < 6) {
    throw new AppError('Password must be at least 6 characters.', 400);
  }

  const existingUser = await User.findOne({ email: cleanEmail });
  if (existingUser) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const session = await mongoose.startSession();
  let createdUser;
  let linkedCustomer;

  try {
    await session.withTransaction(async () => {
      const [userDoc] = await User.create(
        [
          {
            name: name.trim(),
            email: cleanEmail,
            passwordHash,
            role: 'customer',
            status: 'Active',
          },
        ],
        { session }
      );
      createdUser = userDoc;

      const { customer } = await linkOrCreateOnlineCustomer(
        { user: createdUser, phone, address },
        session
      );
      linkedCustomer = customer;

      await recordAudit(
        {
          entityType: 'User',
          entityId: createdUser._id,
          action: 'USER_REGISTERED',
          performedBy: createdUser._id,
          performedByRole: 'customer',
          newState: { email: createdUser.email, role: createdUser.role },
          details: `Registered new customer account: ${createdUser.email}`,
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }

  const token = generateToken(createdUser);
  return res.status(201).json({
    success: true,
    message: 'Account registered successfully.',
    token,
    user: formatSafeUser(createdUser),
    customer: linkedCustomer,
  });
}

async function login(req, res) {
  const { email, password } = req.body;
  const cleanEmail = normalizeEmail(email);

  if (!cleanEmail || !password) {
    throw new AppError('Email and password are required.', 400);
  }

  const user = await User.findOne({ email: cleanEmail }).select('+passwordHash');
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401);
  }

  if (user.status !== 'Active') {
    throw new AppError('Your account has been suspended. Please contact an administrator.', 403);
  }

  let customer = null;
  if (user.role === 'customer') {
    customer = await Customer.findOne({ userId: user._id });
  }

  const token = generateToken(user);
  return res.status(200).json({
    success: true,
    message: 'Login successful.',
    token,
    user: formatSafeUser(user),
    customer,
  });
}

async function getProfile(req, res) {
  let customer = null;
  if (req.user.role === 'customer') {
    customer = await Customer.findOne({ userId: req.user._id });
  }

  return res.status(200).json({
    success: true,
    user: formatSafeUser(req.user),
    customer,
  });
}

module.exports = {
  register,
  login,
  getProfile,
};

