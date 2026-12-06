const mongoose = require('mongoose');
const Book = require('../models/Book');
const Category = require('../models/Category');
const InventoryTransaction = require('../models/InventoryTransaction');
const Order = require('../models/Order');
const { recordAudit } = require('../services/auditService');
const AppError = require('../utils/AppError');
const { roundINR } = require('../utils/currency');

async function getBooks(req, res) {
  const {
    search = '',
    categoryId,
    stockStatus,
    minPrice,
    maxPrice,
    status = 'Active',
    sort = 'newest',
    page = 1,
    limit = 12,
  } = req.query;

  const filter = {};
  const exprConditions = [];

  if (status && status !== 'All') {
    filter.status = status;
  }

  if (categoryId && categoryId !== 'All') {
    filter.categoryId = categoryId;
  }

  if (stockStatus === 'inStock') {
    filter.stockQuantity = { $gt: 0 };
  } else if (stockStatus === 'lowStock') {
    exprConditions.push({
      $and: [
        { $gt: ['$stockQuantity', 0] },
        { $lte: ['$stockQuantity', '$lowStockThreshold'] },
      ],
    });
  } else if (stockStatus === 'outOfStock') {
    filter.stockQuantity = 0;
  }

  const effectivePriceExpr = { $ifNull: ['$discountPrice', '$price'] };
  if (minPrice !== undefined && minPrice !== '' && Number.isFinite(Number(minPrice))) {
    exprConditions.push({ $gte: [effectivePriceExpr, Number(minPrice)] });
  }
  if (maxPrice !== undefined && maxPrice !== '' && Number.isFinite(Number(maxPrice))) {
    exprConditions.push({ $lte: [effectivePriceExpr, Number(maxPrice)] });
  }

  if (exprConditions.length === 1) {
    filter.$expr = exprConditions[0];
  } else if (exprConditions.length > 1) {
    filter.$expr = { $and: exprConditions };
  }

  if (search && search.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ title: regex }, { author: regex }, { isbn: regex }, { publisher: regex }];
  }

  const sortMap = {
    newest: { createdAt: -1 },
    priceAsc: { price: 1 },
    priceDesc: { price: -1 },
    titleAsc: { title: 1 },
    stockAsc: { stockQuantity: 1 },
  };
  const sortOption = sortMap[sort] || sortMap.newest;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 12));
  const skip = (pageNum - 1) * limitNum;

  const [books, total] = await Promise.all([
    Book.find(filter)
      .populate('categoryId', 'name slug')
      .sort(sortOption)
      .skip(skip)
      .limit(limitNum),
    Book.countDocuments(filter),
  ]);

  return res.status(200).json({
    success: true,
    books,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
    },
  });
}

async function getBookById(req, res) {
  const book = await Book.findById(req.params.id).populate('categoryId', 'name slug');
  if (!book) {
    throw new AppError('Book not found.', 404);
  }
  return res.status(200).json({
    success: true,
    book,
  });
}

async function createBook(req, res) {
  const {
    title,
    author,
    isbn,
    publisher,
    publicationYear,
    categoryId,
    description,
    price,
    discountPrice,
    stockQuantity = 0,
    lowStockThreshold = 5,
    coverImage,
    status = 'Active',
  } = req.body;

  if (!title || !author || !isbn || !categoryId || price === undefined) {
    throw new AppError('Title, author, ISBN, category, and price are required.', 400);
  }

  const category = await Category.findById(categoryId);
  if (!category) {
    throw new AppError('Selected category does not exist.', 404);
  }

  const initialStock = Number(stockQuantity);
  if (!Number.isInteger(initialStock) || initialStock < 0) {
    throw new AppError('Initial stock quantity must be a non-negative integer.', 400);
  }

  const cleanPrice = roundINR(price);
  const cleanDiscount =
    discountPrice !== null && discountPrice !== undefined && discountPrice !== ''
      ? roundINR(discountPrice)
      : null;

  const session = await mongoose.startSession();
  let createdBook;

  try {
    await session.withTransaction(async () => {
      const [bookDoc] = await Book.create(
        [
          {
            title: title.trim(),
            author: author.trim(),
            isbn: isbn.trim().toUpperCase(),
            publisher: publisher?.trim() || '',
            publicationYear: publicationYear ? Number(publicationYear) : undefined,
            categoryId: category._id,
            description: description?.trim() || '',
            price: cleanPrice,
            discountPrice: cleanDiscount,
            stockQuantity: initialStock,
            lowStockThreshold: Number(lowStockThreshold) >= 0 ? Number(lowStockThreshold) : 5,
            coverImage: coverImage?.trim() || '',
            status,
          },
        ],
        { session }
      );
      createdBook = bookDoc;

      if (initialStock > 0) {
        await InventoryTransaction.create(
          [
            {
              bookId: createdBook._id,
              type: 'RESTOCK',
              quantityChange: initialStock,
              previousStock: 0,
              newStock: initialStock,
              reason: 'Initial book creation stock',
              performedBy: req.user._id,
            },
          ],
          { session }
        );
      }

      await recordAudit(
        {
          entityType: 'Book',
          entityId: createdBook._id,
          action: 'BOOK_CREATED',
          performedBy: req.user._id,
          performedByRole: req.user.role,
          newState: {
            title: createdBook.title,
            isbn: createdBook.isbn,
            price: createdBook.price,
            stockQuantity: createdBook.stockQuantity,
          },
          details: `Created book "${createdBook.title}" (ISBN ${createdBook.isbn})`,
        },
        session
      );
    });
  } finally {
    await session.endSession();
  }

  const populated = await Book.findById(createdBook._id).populate('categoryId', 'name slug');
  return res.status(201).json({
    success: true,
    message: 'Book added to catalog.',
    book: populated,
  });
}

async function updateBook(req, res) {
  const book = await Book.findById(req.params.id);
  if (!book) {
    throw new AppError('Book not found.', 404);
  }

  const previousState = {
    title: book.title,
    price: book.price,
    discountPrice: book.discountPrice,
    status: book.status,
  };

  const {
    title,
    author,
    isbn,
    publisher,
    publicationYear,
    categoryId,
    description,
    price,
    discountPrice,
    lowStockThreshold,
    coverImage,
    status,
  } = req.body;

  if (categoryId) {
    const category = await Category.findById(categoryId);
    if (!category) {
      throw new AppError('Selected category does not exist.', 404);
    }
    book.categoryId = category._id;
  }

  if (title !== undefined) book.title = title.trim();
  if (author !== undefined) book.author = author.trim();
  if (isbn !== undefined) book.isbn = isbn.trim().toUpperCase();
  if (publisher !== undefined) book.publisher = publisher.trim();
  if (publicationYear !== undefined) {
    book.publicationYear = publicationYear ? Number(publicationYear) : undefined;
  }
  if (description !== undefined) book.description = description.trim();
  if (price !== undefined) book.price = roundINR(price);
  if (discountPrice !== undefined) {
    book.discountPrice =
      discountPrice !== null && discountPrice !== '' ? roundINR(discountPrice) : null;
  }
  if (lowStockThreshold !== undefined) book.lowStockThreshold = Number(lowStockThreshold);
  if (coverImage !== undefined) book.coverImage = coverImage.trim();
  if (status !== undefined) book.status = status;

  await book.save();

  await recordAudit({
    entityType: 'Book',
    entityId: book._id,
    action: 'BOOK_UPDATED',
    performedBy: req.user._id,
    performedByRole: req.user.role,
    previousState,
    newState: {
      title: book.title,
      price: book.price,
      discountPrice: book.discountPrice,
      status: book.status,
    },
    details: `Updated book "${book.title}"`,
  });

  const populated = await Book.findById(book._id).populate('categoryId', 'name slug');
  return res.status(200).json({
    success: true,
    message: 'Book updated successfully.',
    book: populated,
  });
}

async function archiveOrDeleteBook(req, res) {
  const book = await Book.findById(req.params.id);
  if (!book) {
    throw new AppError('Book not found.', 404);
  }

  const usedInOrders = await Order.countDocuments({ 'items.bookId': book._id });
  if (usedInOrders > 0) {
    book.status = 'Archived';
    await book.save();

    await recordAudit({
      entityType: 'Book',
      entityId: book._id,
      action: 'BOOK_ARCHIVED',
      performedBy: req.user._id,
      performedByRole: req.user.role,
      newState: { status: 'Archived' },
      details: `Archived book "${book.title}" because ${usedInOrders} order(s) reference it.`,
    });

    return res.status(200).json({
      success: true,
      message: 'Book archived because historical orders reference it.',
      archived: true,
      book,
    });
  }

  await InventoryTransaction.deleteMany({ bookId: book._id });
  await book.deleteOne();

  await recordAudit({
    entityType: 'Book',
    entityId: book._id,
    action: 'BOOK_DELETED',
    performedBy: req.user._id,
    performedByRole: req.user.role,
    previousState: { title: book.title, isbn: book.isbn },
    details: `Deleted book "${book.title}"`,
  });

  return res.status(200).json({
    success: true,
    message: 'Book deleted successfully.',
    archived: false,
  });
}

module.exports = {
  getBooks,
  getBookById,
  createBook,
  updateBook,
  archiveOrDeleteBook,
};

