const express = require('express');
const {
  bestSellersReport,
  lowStockReport,
  revenueReport,
  summaryReport,
} = require('../controllers/reportController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect, authorizeRoles('admin'));

router.get('/summary', summaryReport);
router.get('/revenue', revenueReport);
router.get('/best-sellers', bestSellersReport);
router.get('/low-stock', lowStockReport);

module.exports = router;

