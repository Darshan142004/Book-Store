import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Edit3, Plus, Trash2 } from 'lucide-react';
import Button from '../../components/common/Button';
import ConfirmModal from '../../components/common/ConfirmModal';
import EmptyState from '../../components/common/EmptyState';
import Loader from '../../components/common/Loader';
import SearchBar from '../../components/common/SearchBar';
import StatusBadge from '../../components/common/StatusBadge';
import { useDebounce } from '../../hooks/useDebounce';
import { useToast } from '../../hooks/useToast';
import { bookAPI, categoryAPI } from '../../services/api';
import { formatINR, getApiErrorMessage } from '../../utils/formatters';

export default function ManageBooks() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('All');
  const [statusFilter, setStatusFilter] = useState('Active');
  const [loading, setLoading] = useState(true);
  const [targetDelete, setTargetDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const debouncedSearch = useDebounce(search, 200);

  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    categoryAPI
      .list()
      .then((res) => setCategories(res.data.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    bookAPI
      .list({
        search: debouncedSearch,
        categoryId,
        status: statusFilter,
        limit: 50,
      })
      .then(({ data }) => {
        if (active) setBooks(data.books || []);
      })
      .catch(() => {
        if (active) showToast('Failed to load books.', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedSearch, categoryId, statusFilter, reloadTick, showToast]);

  const fetchBooks = () => setReloadTick((t) => t + 1);

  const handleConfirmDelete = async () => {
    if (!targetDelete) return;
    setDeleting(true);
    try {
      const { data } = await bookAPI.remove(targetDelete._id);
      showToast(data.message, 'success');
      setTargetDelete(null);
      fetchBooks();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to remove book.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Manage Books</h1>
          <p className="page-subtitle">
            Add titles, manage pricing in INR, update metadata, or archive discontinued books.
          </p>
        </div>
        <Button size="sm" onClick={() => navigate('/manage/books/new')}>
          <Plus size={15} />
          Add New Book
        </Button>
      </div>

      <div className="toolbar-row">
        <div style={{ flex: 1, minWidth: '240px', maxWidth: '380px' }}>
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search title, author, ISBN..."
          />
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          <select
            className="form-select"
            style={{ width: 'auto' }}
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            aria-label="Filter by category"
          >
            <option value="All">All Categories</option>
            {categories.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            className="form-select"
            style={{ width: 'auto' }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by book status"
          >
            <option value="Active">Active</option>
            <option value="Archived">Archived</option>
            <option value="All">All Statuses</option>
          </select>
        </div>
      </div>

      {loading ? (
        <Loader label="Loading book catalogue..." />
      ) : books.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No books found"
          description="Add a new book or adjust your search/status filter."
          actionLabel="Add Book"
          onAction={() => navigate('/manage/books/new')}
        />
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Title &amp; Author</th>
                <th>ISBN</th>
                <th>Category</th>
                <th>Price (INR)</th>
                <th>Stock</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {books.map((book) => (
                <tr key={book._id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{book.title}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                      {book.author}
                    </div>
                  </td>
                  <td>{book.isbn}</td>
                  <td>{book.categoryId?.name || '—'}</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>
                      {formatINR(book.discountPrice ?? book.price)}
                    </div>
                    {book.discountPrice !== null && book.discountPrice !== undefined && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', textDecoration: 'line-through' }}>
                        {formatINR(book.price)}
                      </div>
                    )}
                  </td>
                  <td>
                    <strong>{book.stockQuantity}</strong>
                  </td>
                  <td>
                    <StatusBadge label={book.status} />
                  </td>
                  <td>
                    <div className="table-actions-cell">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/manage/books/${book._id}/edit`)}
                      >
                        <Edit3 size={14} />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setTargetDelete(book)}
                      >
                        <Trash2 size={14} />
                        Remove
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(targetDelete)}
        title="Remove or Archive Book"
        message={
          targetDelete
            ? `Remove "${targetDelete.title}"? If historical orders reference this title, it will be archived safely instead.`
            : ''
        }
        confirmLabel="Confirm"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setTargetDelete(null)}
      />
    </div>
  );
}
