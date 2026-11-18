const express = require('express');
const {
  archiveOrDeleteBook,
  createBook,
  getBookById,
  getBooks,
  updateBook,
} = require('../controllers/bookController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

const router = express.Router();

router.get('/', getBooks);
router.get('/:id', getBookById);
router.post('/', protect, authorizeRoles('admin'), createBook);
router.put('/:id', protect, authorizeRoles('admin'), updateBook);
router.delete('/:id', protect, authorizeRoles('admin'), archiveOrDeleteBook);

module.exports = router;

