import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookX, ChevronLeft, ChevronRight } from 'lucide-react';
import BookCard from '../../components/books/BookCard';
import BookFilters from '../../components/books/BookFilters';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import Loader from '../../components/common/Loader';
import SearchBar from '../../components/common/SearchBar';
import { useDebounce } from '../../hooks/useDebounce';
import { bookAPI, categoryAPI } from '../../services/api';
import './Home.css';

export default function BookCatalog() {
  const [searchParams, setSearchParams] = useSearchParams();
  const searchTerm = searchParams.get('q') || '';
  const selectedCategory = searchParams.get('category') || 'All';

  const [stockStatus, setStockStatus] = useState('All');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);

  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const debouncedQuery = useDebounce(searchTerm, 220);
  const debouncedMinPrice = useDebounce(minPrice, 250);
  const debouncedMaxPrice = useDebounce(maxPrice, 250);

  useEffect(() => {
    categoryAPI
      .list({ activeOnly: true })
      .then((res) => setCategories(res.data.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    bookAPI
      .list({
        search: debouncedQuery,
        categoryId: selectedCategory,
        stockStatus: stockStatus === 'All' ? undefined : stockStatus,
        minPrice: debouncedMinPrice !== '' ? debouncedMinPrice : undefined,
        maxPrice: debouncedMaxPrice !== '' ? debouncedMaxPrice : undefined,
        sort: sortBy,
        page,
        limit: 9,
      })
      .then(({ data }) => {
        if (!active) return;
        setBooks(data.books || []);
        setPagination(data.pagination || { total: 0, page: 1, totalPages: 1 });
        setError('');
      })
      .catch(() => {
        if (active) setError('Unable to load bookstore catalogue right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedQuery, selectedCategory, stockStatus, debouncedMinPrice, debouncedMaxPrice, sortBy, page]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value && value !== 'All') {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    setPage(1);
    setSearchParams(next, { replace: true });
  };

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    selectedCategory !== 'All' ||
    stockStatus !== 'All' ||
    minPrice !== '' ||
    maxPrice !== '' ||
    sortBy !== 'newest';

  const handleReset = () => {
    setStockStatus('All');
    setMinPrice('');
    setMaxPrice('');
    setSortBy('newest');
    setPage(1);
    setSearchParams({}, { replace: true });
  };

  return (
    <div className="container" style={{ paddingTop: 'var(--space-6)', paddingBottom: 'var(--space-10)' }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Book Catalogue</h1>
          <p className="page-subtitle">
            Browse all titles with live stock counts and INR pricing.
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <SearchBar
          value={searchTerm}
          onChange={(val) => updateParam('q', val)}
          placeholder="Search books by title, author, ISBN, or publisher..."
        />

        <BookFilters
          categories={categories}
          selectedCategory={selectedCategory}
          onCategoryChange={(val) => updateParam('category', val)}
          stockStatus={stockStatus}
          onStockStatusChange={(val) => {
            setStockStatus(val);
            setPage(1);
          }}
          minPrice={minPrice}
          maxPrice={maxPrice}
          onMinPriceChange={(val) => {
            setMinPrice(val);
            setPage(1);
          }}
          onMaxPriceChange={(val) => {
            setMaxPrice(val);
            setPage(1);
          }}
          sortBy={sortBy}
          onSortChange={(val) => {
            setSortBy(val);
            setPage(1);
          }}
          hasActiveFilters={hasActiveFilters}
          onReset={handleReset}
          totalResults={pagination.total}
        />
      </div>

      {error && (
        <div className="alert alert-danger" style={{ marginBottom: 'var(--space-4)' }}>
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <Loader label="Loading books..." />
      ) : books.length === 0 ? (
        <EmptyState
          icon={BookX}
          title="No matching books found"
          description="Try clearing your filters or searching with a different title, author, or ISBN."
          actionLabel={hasActiveFilters ? 'Reset Filters' : undefined}
          onAction={hasActiveFilters ? handleReset : undefined}
        />
      ) : (
        <>
          <div className="books-grid">
            {books.map((book) => (
              <BookCard key={book._id} book={book} />
            ))}
          </div>

          {pagination.totalPages > 1 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 'var(--space-3)',
                marginTop: 'var(--space-8)',
              }}
            >
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft size={16} />
                Previous
              </Button>
              <span style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
                Page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong>
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight size={16} />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
