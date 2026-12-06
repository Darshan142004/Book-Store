const express = require('express');
const {
  cancelOrderHandler,
  getAllOrders,
  getMyOrders,
  getOrderById,
  getOrderConfig,
  getStaffSummary,
  patchOrderStatus,
  placeOnlineOrder,
  placePosOrder,
  processReturnHandler,
  requestReturnHandler,
  verifyOrderPayment,
} = require('../controllers/orderController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

const router = express.Router();

router.get('/config', getOrderConfig);
router.get('/staff-summary', protect, authorizeRoles('admin', 'staff'), getStaffSummary);

router.post('/online', protect, authorizeRoles('customer'), placeOnlineOrder);
router.post('/pos', protect, authorizeRoles('admin', 'staff'), placePosOrder);
router.get('/my', protect, authorizeRoles('customer'), getMyOrders);
router.get('/', protect, authorizeRoles('admin', 'staff'), getAllOrders);

router.get('/:id', protect, authorizeRoles('admin', 'staff', 'customer'), getOrderById);
router.post(
  '/:id/verify-payment',
  protect,
  authorizeRoles('admin', 'staff', 'customer'),
  verifyOrderPayment
);
router.patch('/:id/status', protect, authorizeRoles('admin', 'staff'), patchOrderStatus);
router.post(
  '/:id/cancel',
  protect,
  authorizeRoles('admin', 'staff', 'customer'),
  cancelOrderHandler
);
router.post(
  '/:id/returns',
  protect,
  authorizeRoles('admin', 'staff', 'customer'),
  requestReturnHandler
);
router.patch(
  '/:id/returns/:returnId',
  protect,
  authorizeRoles('admin', 'staff'),
  processReturnHandler
);

module.exports = router;

