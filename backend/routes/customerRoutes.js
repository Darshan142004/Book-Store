const express = require('express');
const {
  createOrReuseWalkIn,
  getCustomerById,
  getCustomers,
  updateCustomerStatus,
} = require('../controllers/customerController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect, authorizeRoles('admin', 'staff'));

router.get('/', getCustomers);
router.post('/walk-in', createOrReuseWalkIn);
router.get('/:id', getCustomerById);
router.patch('/:id', updateCustomerStatus);

module.exports = router;

