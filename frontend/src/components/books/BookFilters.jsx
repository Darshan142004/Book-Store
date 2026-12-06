import { RotateCcw } from 'lucide-react';
import Button from '../common/Button';
import './BookFilters.css';

export default function BookFilters({
  categories,
  selectedCategory,
  onCategoryChange,
  stockStatus,
  onStockStatusChange,
  minPrice,
  maxPrice,
  onMinPriceChange,
  onMaxPriceChange,
  sortBy,
  onSortChange,
  hasActiveFilters,
  onReset,
  totalResults,
}) {
  return (
    <div className="book-filters card">
      <div className="book-filters-row">
        <div className="book-filters-controls">
          <div className="book-filter-item">
            <label htmlFor="cat-filter" className="sr-only">
              Filter by category
            </label>
            <select
              id="cat-filter"
              className="form-select book-filter-select"
              value={selectedCategory}
              onChange={(e) => onCategoryChange(e.target.value)}
            >
              <option value="All">All Categories</option>
              {categories.map((cat) => (
                <option key={cat._id} value={cat._id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="book-filter-item">
            <label htmlFor="stock-filter" className="sr-only">
              Filter by stock availability
            </label>
            <select
              id="stock-filter"
              className="form-select book-filter-select"
              value={stockStatus}
              onChange={(e) => onStockStatusChange(e.target.value)}
            >
              <option value="All">All Stock Statuses</option>
              <option value="inStock">In Stock Only</option>
              <option value="lowStock">Low Stock</option>
              <option value="outOfStock">Out of Stock</option>
            </select>
          </div>

          <div className="book-filter-item book-filter-price">
            <label htmlFor="min-price-filter" className="sr-only">
              Minimum Price INR
            </label>
            <input
              id="min-price-filter"
              type="number"
              min="0"
              className="form-input book-filter-select"
              placeholder="Min ₹"
              value={minPrice}
              onChange={(e) => onMinPriceChange(e.target.value)}
            />
            <span className="book-price-sep">&ndash;</span>
            <label htmlFor="max-price-filter" className="sr-only">
              Maximum Price INR
            </label>
            <input
              id="max-price-filter"
              type="number"
              min="0"
              className="form-input book-filter-select"
              placeholder="Max ₹"
              value={maxPrice}
              onChange={(e) => onMaxPriceChange(e.target.value)}
            />
          </div>

          <div className="book-filter-item">
            <label htmlFor="sort-filter" className="sr-only">
              Sort books
            </label>
            <select
              id="sort-filter"
              className="form-select book-filter-select"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value)}
            >
              <option value="newest">Newest First</option>
              <option value="priceAsc">Price: Low to High</option>
              <option value="priceDesc">Price: High to Low</option>
              <option value="titleAsc">Title: A to Z</option>
            </select>
          </div>

          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={onReset}>
              <RotateCcw size={14} />
              Reset
            </Button>
          )}
        </div>

        <div className="book-filters-count">
          Showing <strong>{totalResults}</strong> {totalResults === 1 ? 'book' : 'books'}
        </div>
      </div>
    </div>
  );
}

