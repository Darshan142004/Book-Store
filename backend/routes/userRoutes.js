const express = require('express');
const {
  createStaffOrAdminUser,
  getUsers,
  updateUserAccount,
} = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect, authorizeRoles('admin'));

router.get('/', getUsers);
router.post('/', createStaffOrAdminUser);
router.patch('/:id', updateUserAccount);

module.exports = router;

