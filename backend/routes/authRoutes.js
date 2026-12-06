const express = require('express');
const {
  demoLogin,
  getDemoStatus,
  getProfile,
  login,
  register,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.get('/demo-status', getDemoStatus);
router.post('/demo-login', demoLogin);
router.get('/me', protect, getProfile);

module.exports = router;

