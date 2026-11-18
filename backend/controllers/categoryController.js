const Book = require('../models/Book');
const Category = require('../models/Category');
const { recordAudit } = require('../services/auditService');
const AppError = require('../utils/AppError');

async function getCategories(req, res) {
  const filter = {};
  if (req.query.activeOnly === 'true') {
    filter.isActive = true;
  }

  const categories = await Category.find(filter).sort({ name: 1 });
  return res.status(200).json({
    success: true,
    categories,
  });
}

async function createCategory(req, res) {
  const { name, description, isActive } = req.body;
  if (!name || name.trim().length < 2) {
    throw new AppError('Category name must be at least 2 characters.', 400);
  }

  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  const category = await Category.create({
    name: name.trim(),
    slug,
    description: description?.trim() || '',
    isActive: isActive !== undefined ? Boolean(isActive) : true,
  });

  await recordAudit({
    entityType: 'Category',
    entityId: category._id,
    action: 'CATEGORY_CREATED',
    performedBy: req.user._id,
    performedByRole: req.user.role,
    newState: { name: category.name, slug: category.slug, isActive: category.isActive },
    details: `Created category "${category.name}"`,
  });

  return res.status(201).json({
    success: true,
    message: 'Category created successfully.',
    category,
  });
}

async function updateCategory(req, res) {
  const { name, description, isActive } = req.body;
  const category = await Category.findById(req.params.id);
  if (!category) {
    throw new AppError('Category not found.', 404);
  }

  const previousState = {
    name: category.name,
    description: category.description,
    isActive: category.isActive,
  };

  if (name !== undefined) {
    if (name.trim().length < 2) {
      throw new AppError('Category name must be at least 2 characters.', 400);
    }
    category.name = name.trim();
    category.slug = name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }
  if (description !== undefined) {
    category.description = description.trim();
  }
  if (isActive !== undefined) {
    category.isActive = Boolean(isActive);
  }

  await category.save();

  await recordAudit({
    entityType: 'Category',
    entityId: category._id,
    action: 'CATEGORY_UPDATED',
    performedBy: req.user._id,
    performedByRole: req.user.role,
    previousState,
    newState: {
      name: category.name,
      description: category.description,
      isActive: category.isActive,
    },
    details: `Updated category "${category.name}"`,
  });

  return res.status(200).json({
    success: true,
    message: 'Category updated successfully.',
    category,
  });
}

async function deleteCategory(req, res) {
  const category = await Category.findById(req.params.id);
  if (!category) {
    throw new AppError('Category not found.', 404);
  }

  const linkedBooksCount = await Book.countDocuments({ categoryId: category._id });
  if (linkedBooksCount > 0) {
    throw new AppError(
      `Cannot delete category "${category.name}" because ${linkedBooksCount} book(s) reference it. Archive it instead.`,
      400
    );
  }

  await category.deleteOne();

  await recordAudit({
    entityType: 'Category',
    entityId: category._id,
    action: 'CATEGORY_DELETED',
    performedBy: req.user._id,
    performedByRole: req.user.role,
    previousState: { name: category.name },
    details: `Deleted empty category "${category.name}"`,
  });

  return res.status(200).json({
    success: true,
    message: 'Category deleted successfully.',
  });
}

module.exports = {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};

