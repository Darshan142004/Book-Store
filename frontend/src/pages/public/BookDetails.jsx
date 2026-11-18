import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BookX, Minus, Plus, ShoppingCart } from 'lucide-react';
import BookCover from '../../components/books/BookCover';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import Loader from '../../components/common/Loader';
import StatusBadge from '../../components/common/StatusBadge';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import { useToast } from '../../hooks/useToast';
import { bookAPI } from '../../services/api';
import { formatINR, getBookStockLabel } from '../../utils/formatters';

export default function BookDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin, isStaff } = useAuth();
  const { addItem } = useCart();
  const { showToast } = useToast();

  const [book, setBook] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let active = true;
    bookAPI
      .getById(id)
      .then((res) => {
        if (!active) return;
        setBook(res.data.book);
        setNotFound(false);
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return <Loader label="Loading book details..." fullPage />;
  }

  if (notFound || !book) {
    return (
      <div className="container" style={{ paddingTop: 'var(--space-8)', paddingBottom: 'var(--space-10)' }}>
        <EmptyState
          icon={BookX}
          title="Book not found"
          description="This title may have been removed or the catalogue link is invalid."
          actionLabel="Back to Catalogue"
          onAction={() => navigate('/catalog')}
        />
      </div>
    );
  }

  const stockLabel = getBookStockLabel(book);
  const hasDiscount =
    book.discountPrice !== null &&
    book.discountPrice !== undefined &&
    book.discountPrice < book.price;
  const effectivePrice = hasDiscount ? book.discountPrice : book.price;

  const handleAddToCart = () => {
    addItem(book, quantity);
    showToast(`Added ${quantity} copy of "${book.title}" to cart.`, 'success');
  };

  return (
    <div className="container" style={{ paddingTop: 'var(--space-6)', paddingBottom: 'var(--space-12)' }}>
      <Link
        to="/catalog"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.4rem',
          fontSize: '0.875rem',
          color: 'var(--color-text-secondary)',
          marginBottom: 'var(--space-4)',
        }}
      >
        <ArrowLeft size={16} />
        Back to Book Catalogue
      </Link>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: 'var(--space-6)',
          alignItems: 'start',
        }}
      >
        <div
          className="card"
          style={{ height: '380px', overflow: 'hidden', backgroundColor: 'var(--color-surface-muted)' }}
        >
          <BookCover src={book.coverImage} title={book.title} author={book.author} size="large" />
        </div>

        <div className="card card-padded" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', alignItems: 'center' }}>
            <StatusBadge label={stockLabel} />
            <span style={{ fontSize: '0.8125rem', color: 'var(--color-warm)', fontWeight: 600 }}>
              {book.categoryId?.name || 'General'}
            </span>
          </div>

          <div>
            <h1 style={{ fontSize: '1.625rem', fontWeight: 700, color: 'var(--color-primary)' }}>
              {book.title}
            </h1>
            <p style={{ marginTop: '0.25rem', color: 'var(--color-text-secondary)', fontSize: '1rem' }}>
              by {book.author}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--space-3)' }}>
            <span style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-primary)' }}>
              {formatINR(effectivePrice)}
            </span>
            {hasDiscount && (
              <>
                <span style={{ textDecoration: 'line-through', color: 'var(--color-text-muted)' }}>
                  {formatINR(book.price)}
                </span>
                <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--color-success-text)' }}>
                  Save {formatINR(book.price - book.discountPrice)}
                </span>
              </>
            )}
          </div>

          {book.description && (
            <p style={{ color: 'var(--color-text-secondary)', lineHeight: 1.65 }}>
              {book.description}
            </p>
          )}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 'var(--space-3)',
              padding: 'var(--space-4)',
              backgroundColor: 'var(--color-bg)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-md)',
              fontSize: '0.875rem',
            }}
          >
            <div>
              <span style={{ color: 'var(--color-text-muted)', display: 'block', fontSize: '0.75rem' }}>
                ISBN
              </span>
              <strong>{book.isbn}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--color-text-muted)', display: 'block', fontSize: '0.75rem' }}>
                Available Stock
              </span>
              <strong>{book.stockQuantity} unit(s)</strong>
            </div>
            <div>
              <span style={{ color: 'var(--color-text-muted)', display: 'block', fontSize: '0.75rem' }}>
                Publisher
              </span>
              <strong>{book.publisher || '—'}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--color-text-muted)', display: 'block', fontSize: '0.75rem' }}>
                Published Year
              </span>
              <strong>{book.publicationYear || '—'}</strong>
            </div>
          </div>

          {!isAdmin && !isStaff && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', alignItems: 'center' }}>
              {book.stockQuantity > 0 && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    border: '1px solid var(--color-border-strong)',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'var(--color-surface)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    style={{
                      padding: '0.5rem 0.75rem',
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                    }}
                  >
                    <Minus size={15} />
                  </button>
                  <span style={{ padding: '0 0.75rem', fontWeight: 600 }}>{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(book.stockQuantity, q + 1))}
                    aria-label="Increase quantity"
                    style={{
                      padding: '0.5rem 0.75rem',
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                    }}
                  >
                    <Plus size={15} />
                  </button>
                </div>
              )}

              <Button
                variant="primary"
                size="lg"
                disabled={book.stockQuantity <= 0}
                onClick={handleAddToCart}
              >
                <ShoppingCart size={17} />
                {book.stockQuantity > 0 ? 'Add to Cart' : 'Out of Stock'}
              </Button>

              <Button variant="outline" size="lg" onClick={() => navigate('/cart')}>
                Go to Cart
              </Button>
            </div>
          )}

          {isAdmin && (
            <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
              <Button variant="outline" onClick={() => navigate(`/manage/books/${book._id}/edit`)}>
                Edit Book Details
              </Button>
              <Button variant="secondary" onClick={() => navigate('/manage/inventory')}>
                Adjust Stock
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
