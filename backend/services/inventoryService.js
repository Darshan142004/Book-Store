const mongoose = require('mongoose');
const Book = require('../models/Book');
const InventoryTransaction = require('../models/InventoryTransaction');
const AppError = require('../utils/AppError');
const { recordAudit } = require('./auditService');

const MANUAL_TRANSACTION_TYPES = ['RESTOCK', 'ADJUSTMENT', 'DAMAGE'];

async function adjustBookStock({ bookId, type, quantity, reason, actorUser }) {
  if (!MANUAL_TRANSACTION_TYPES.includes(type)) {
    throw new AppError(
      `Invalid inventory adjustment type. Allowed: ${MANUAL_TRANSACTION_TYPES.join(', ')}.`,
      400
    );
  }

  const parsedQty = Number(quantity);
  if (!Number.isInteger(parsedQty) || parsedQty === 0) {
    throw new AppError('Quantity change must be a non-zero integer.', 400);
  }

  let delta = parsedQty;
  if (type === 'RESTOCK') {
    if (parsedQty < 1) {
      throw new AppError('Restock quantity must be at least 1.', 400);
    }
  } else if (type === 'DAMAGE') {
    delta = -Math.abs(parsedQty);
  }

  const session = await mongoose.startSession();
  let updatedBook;
  let transactionDoc;

  try {
    await session.withTransaction(async () => {
      const filter = { _id: bookId };
      if (delta < 0) {
        filter.stockQuantity = { $gte: Math.abs(delta) };
      }

      const beforeBook = await Book.findOneAndUpdate(
        filter,
        { $inc: { stockQuantity: delta } },
        { returnDocument: 'before', session }
      );

      if (!beforeBook) {
        const exists = await Book.findById(bookId).session(session);
        if (!exists) {
          throw new AppError('Book not found.', 404);
        }
        throw new AppError(
          `Insufficient stock for "${exists.title}". Current stock: ${exists.stockQuantity}.`,
          400
        );
      }

      const previousStock = beforeBook.stockQuantity;
      const newStock = previousStock + delta;

      const [tx] = await InventoryTransaction.create(
        [
          {
            bookId: beforeBook._id,
            type,
            quantityChange: delta,
            previousStock,
            newStock,
            reason: reason?.trim() || `${type} update`,
            performedBy: actorUser._id,
          },
        ],
        { session }
      );
      transactionDoc = tx;

      updatedBook = await Book.findById(beforeBook._id)
        .populate('categoryId', 'name slug')
        .session(session);

      await recordAudit(
        {
          entityType: 'Inventory',
          entityId: beforeBook._id,
          action: `STOCK_${type}`,
          performedBy: actorUser._id,
          performedByRole: actorUser.role,
          previousState: { stockQuantity: previousStock },
          newState: { stockQuantity: newStock, quantityChange: delta },
          details: `${beforeBook.title}: ${previousStock} -> ${newStock} (${reason?.trim() || type})`,
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }

  return { book: updatedBook, transaction: transactionDoc };
}

module.exports = {
  adjustBookStock,
};

