const InventoryTransaction = require('../models/InventoryTransaction');
const { adjustBookStock } = require('../services/inventoryService');
const { getLowStockBooks } = require('../services/reportService');

async function getTransactions(req, res) {
  const { bookId, type, page = 1, limit = 25 } = req.query;
  const filter = {};
  if (bookId) filter.bookId = bookId;
  if (type && type !== 'All') filter.type = type;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));
  const skip = (pageNum - 1) * limitNum;

  const [transactions, total] = await Promise.all([
    InventoryTransaction.find(filter)
      .populate('bookId', 'title isbn stockQuantity')
      .populate('orderId', 'orderNumber orderSource')
      .populate('performedBy', 'name role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    InventoryTransaction.countDocuments(filter),
  ]);

  return res.status(200).json({
    success: true,
    transactions,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
    },
  });
}

async function getLowStock(req, res) {
  const books = await getLowStockBooks();
  return res.status(200).json({
    success: true,
    books,
  });
}

async function adjustStock(req, res) {
  const { bookId, type, quantity, reason } = req.body;
  const result = await adjustBookStock({
    bookId,
    type,
    quantity,
    reason,
    actorUser: req.user,
  });

  return res.status(200).json({
    success: true,
    message: `Stock updated to ${result.book.stockQuantity} unit(s).`,
    book: result.book,
    transaction: result.transaction,
  });
}

module.exports = {
  getTransactions,
  getLowStock,
  adjustStock,
};

