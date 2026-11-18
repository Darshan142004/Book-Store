const express = require('express');
const {
  adjustStock,
  getLowStock,
  getTransactions,
} = require('../controllers/inventoryController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect, authorizeRoles('admin', 'staff'));

router.get('/transactions', getTransactions);
router.get('/low-stock', getLowStock);
router.post('/adjust', adjustStock);

module.exports = router;

