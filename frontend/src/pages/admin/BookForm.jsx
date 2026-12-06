import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import { useToast } from '../../hooks/useToast';
import { bookAPI, categoryAPI } from '../../services/api';
import { getApiErrorMessage } from '../../utils/formatters';
import { validateBookForm } from '../../utils/validators';

export default function BookForm() {
  const { id } = useParams();
  const isEditMode = Boolean(id);
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [categories, setCategories] = useState([]);
  const [formState, setFormState] = useState({
    title: '',
    author: '',
    isbn: '',
    publisher: '',
    publicationYear: '',
    categoryId: '',
    description: '',
    price: '',
    discountPrice: '',
    stockQuantity: '0',
    lowStockThreshold: '5',
    coverImage: '',
    status: 'Active',
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(isEditMode);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    categoryAPI
      .list()
      .then((res) => setCategories(res.data.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isEditMode) return;
    let active = true;
    bookAPI
      .getById(id)
      .then((res) => {
        if (!active) return;
        const b = res.data.book;
        setFormState({
          title: b.title || '',
          author: b.author || '',
          isbn: b.isbn || '',
          publisher: b.publisher || '',
          publicationYear: b.publicationYear ? String(b.publicationYear) : '',
          categoryId: b.categoryId?._id || b.categoryId || '',
          description: b.description || '',
          price: String(b.price ?? ''),
          discountPrice:
            b.discountPrice !== null && b.discountPrice !== undefined
              ? String(b.discountPrice)
              : '',
          stockQuantity: String(b.stockQuantity ?? 0),
          lowStockThreshold: String(b.lowStockThreshold ?? 5),
          coverImage: b.coverImage || '',
          status: b.status || 'Active',
        });
      })
      .catch(() => {
        showToast('Book not found.', 'error');
        navigate('/manage/books');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, isEditMode, navigate, showToast]);

  const setField = (field, value) => {
    setFormState((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const valErrors = validateBookForm(formState);
    setErrors(valErrors);
    if (Object.keys(valErrors).length > 0) return;

    setSubmitting(true);
    try {
      const payload = {
        ...formState,
        isbn: formState.isbn.replace(/[\s-]/g, '').toUpperCase(),
        price: Number(formState.price),
        discountPrice: formState.discountPrice === '' ? null : Number(formState.discountPrice),
        lowStockThreshold: Number(formState.lowStockThreshold || 5),
        publicationYear: formState.publicationYear ? Number(formState.publicationYear) : undefined,
      };

      if (isEditMode) {
        delete payload.stockQuantity;
        await bookAPI.update(id, payload);
        showToast('Book updated successfully.', 'success');
      } else {
        payload.stockQuantity = Number(formState.stockQuantity || 0);
        await bookAPI.create(payload);
        showToast('New book added to catalogue.', 'success');
      }
      navigate('/manage/books');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Unable to save book.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Loader label="Loading book form..." fullPage />;

  return (
    <div>
      <button
        type="button"
        onClick={() => navigate('/manage/books')}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.35rem',
          background: 'transparent',
          border: 'none',
          color: 'var(--color-text-secondary)',
          cursor: 'pointer',
          marginBottom: 'var(--space-4)',
          padding: 0,
        }}
      >
        <ArrowLeft size={15} />
        Back to Manage Books
      </button>

      <div className="page-header">
        <div>
          <h1 className="page-title">{isEditMode ? 'Edit Book' : 'Add New Book'}</h1>
          <p className="page-subtitle">
            {isEditMode
              ? 'Update title details and pricing. Use Inventory to adjust stock counts.'
              : 'Enter book metadata, INR price, and initial stock quantity.'}
          </p>
        </div>
      </div>

      <form className="card card-padded" style={{ maxWidth: '820px' }} onSubmit={handleSubmit} noValidate>
        <div className="form-grid-2">
          <div className="form-group">
            <label htmlFor="book-title" className="form-label form-label-required">
              Book Title
            </label>
            <input
              id="book-title"
              className={`form-input ${errors.title ? 'is-invalid' : ''}`}
              value={formState.title}
              onChange={(e) => setField('title', e.target.value)}
            />
            {errors.title && <span className="form-error">{errors.title}</span>}
          </div>

          <div className="form-group">
            <label htmlFor="book-author" className="form-label form-label-required">
              Author
            </label>
            <input
              id="book-author"
              className={`form-input ${errors.author ? 'is-invalid' : ''}`}
              value={formState.author}
              onChange={(e) => setField('author', e.target.value)}
            />
            {errors.author && <span className="form-error">{errors.author}</span>}
          </div>
        </div>

        <div className="form-grid-3">
          <div className="form-group">
            <label htmlFor="book-isbn" className="form-label form-label-required">
              ISBN
            </label>
            <input
              id="book-isbn"
              className={`form-input ${errors.isbn ? 'is-invalid' : ''}`}
              value={formState.isbn}
              onChange={(e) => setField('isbn', e.target.value)}
            />
            {errors.isbn && <span className="form-error">{errors.isbn}</span>}
          </div>

          <div className="form-group">
            <label htmlFor="book-category" className="form-label form-label-required">
              Category
            </label>
            <select
              id="book-category"
              className={`form-select ${errors.categoryId ? 'is-invalid' : ''}`}
              value={formState.categoryId}
              onChange={(e) => setField('categoryId', e.target.value)}
            >
              <option value="">Select category</option>
              {categories.map((cat) => (
                <option key={cat._id} value={cat._id}>
                  {cat.name}
                </option>
              ))}
            </select>
            {errors.categoryId && <span className="form-error">{errors.categoryId}</span>}
          </div>

          <div className="form-group">
            <label htmlFor="book-status" className="form-label">
              Status
            </label>
            <select
              id="book-status"
              className="form-select"
              value={formState.status}
              onChange={(e) => setField('status', e.target.value)}
            >
              <option value="Active">Active</option>
              <option value="Archived">Archived</option>
            </select>
          </div>
        </div>

        <div className="form-grid-3">
          <div className="form-group">
            <label htmlFor="book-price" className="form-label form-label-required">
              Price (&#8377; INR)
            </label>
            <input
              id="book-price"
              type="number"
              min="0"
              step="0.01"
              className={`form-input ${errors.price ? 'is-invalid' : ''}`}
              value={formState.price}
              onChange={(e) => setField('price', e.target.value)}
            />
            {errors.price && <span className="form-error">{errors.price}</span>}
          </div>

          <div className="form-group">
            <label htmlFor="book-discount" className="form-label">
              Discount Price (&#8377; Optional)
            </label>
            <input
              id="book-discount"
              type="number"
              min="0"
              step="0.01"
              className={`form-input ${errors.discountPrice ? 'is-invalid' : ''}`}
              value={formState.discountPrice}
              onChange={(e) => setField('discountPrice', e.target.value)}
            />
            {errors.discountPrice && <span className="form-error">{errors.discountPrice}</span>}
          </div>

          <div className="form-group">
            <label htmlFor="book-threshold" className="form-label">
              Low-Stock Threshold
            </label>
            <input
              id="book-threshold"
              type="number"
              min="0"
              className="form-input"
              value={formState.lowStockThreshold}
              onChange={(e) => setField('lowStockThreshold', e.target.value)}
            />
          </div>
        </div>

        <div className="form-grid-3">
          {!isEditMode && (
            <div className="form-group">
              <label htmlFor="book-stock" className="form-label">
                Initial Stock
              </label>
              <input
                id="book-stock"
                type="number"
                min="0"
                className={`form-input ${errors.stockQuantity ? 'is-invalid' : ''}`}
                value={formState.stockQuantity}
                onChange={(e) => setField('stockQuantity', e.target.value)}
              />
              {errors.stockQuantity && <span className="form-error">{errors.stockQuantity}</span>}
            </div>
          )}

          <div className="form-group">
            <label htmlFor="book-publisher" className="form-label">
              Publisher
            </label>
            <input
              id="book-publisher"
              className="form-input"
              value={formState.publisher}
              onChange={(e) => setField('publisher', e.target.value)}
            />
          </div>

          <div className="form-group">
            <label htmlFor="book-year" className="form-label">
              Publication Year
            </label>
            <input
              id="book-year"
              type="number"
              min="1800"
              max="2100"
              className="form-input"
              value={formState.publicationYear}
              onChange={(e) => setField('publicationYear', e.target.value)}
            />
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="book-cover" className="form-label">
            Cover Image URL (Optional)
          </label>
          <input
            id="book-cover"
            type="url"
            className={`form-input ${errors.coverImage ? 'is-invalid' : ''}`}
            value={formState.coverImage}
            onChange={(e) => setField('coverImage', e.target.value)}
            placeholder="https://... (leave empty to use clean hardcover placeholder)"
          />
          {errors.coverImage && <span className="form-error">{errors.coverImage}</span>}
        </div>

        <div className="form-group">
          <label htmlFor="book-desc" className="form-label">
            Description
          </label>
          <textarea
            id="book-desc"
            className="form-textarea"
            value={formState.description}
            onChange={(e) => setField('description', e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
          <Button type="button" variant="secondary" onClick={() => navigate('/manage/books')}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            <Save size={16} />
            {isEditMode ? 'Save Changes' : 'Create Book'}
          </Button>
        </div>
      </form>
    </div>
  );
}

