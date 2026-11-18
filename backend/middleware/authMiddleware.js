const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');

async function protect(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new AppError('Authentication required. Please log in.', 401));
  }

  const token = authHeader.split(' ')[1];
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return next(new AppError('Invalid or expired session token.', 401));
  }

  const user = await User.findById(decoded.id);
  if (!user) {
    return next(new AppError('User account no longer exists.', 401));
  }

  if (user.status !== 'Active') {
    return next(new AppError('Your account is currently suspended.', 403));
  }

  req.user = user;
  return next();
}

module.exports = { protect };

