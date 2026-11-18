import { Link } from 'react-router-dom';
import { ShoppingCart } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import { useToast } from '../../hooks/useToast';
import { formatINR, getBookStockLabel } from '../../utils/formatters';
import Button from '../common/Button';
import StatusBadge from '../common/StatusBadge';
import BookCover from './BookCover';
import './BookCard.css';

export default function BookCard({ book }) {
  const { isAdmin, isStaff } = useAuth();
  const { addItem } = useCart();
  const { showToast } = useToast();

  const stockLabel = getBookStockLabel(book);
  const hasDiscount =
    book.discountPrice !== null &&
    book.discountPrice !== undefined &&
    book.discountPrice < book.price;
  const effectivePrice = hasDiscount ? book.discountPrice : book.price;

  const handleAddToCart = () => {
    addItem(book, 1);
    showToast(`Added "${book.title}" to cart.`, 'success');
  };

  return (
    <article className="book-card card">
      <Link to={`/books/${book._id}`} className="book-card-media">
        <BookCover src={book.coverImage} title={book.title} author={book.author} />
        <div className="book-card-badge-overlay">
          <StatusBadge label={stockLabel} />
        </div>
      </Link>

      <div className="book-card-body">
        <div className="book-card-cat">{book.categoryId?.name || 'General'}</div>

        <h3 className="book-card-title">
          <Link to={`/books/${book._id}`}>{book.title}</Link>
        </h3>
        <div className="book-card-author">by {book.author}</div>

        <div className="book-card-pricing">
          <span className="book-price-main">{formatINR(effectivePrice)}</span>
          {hasDiscount && (
            <span className="book-price-mrp">{formatINR(book.price)}</span>
          )}
        </div>

        <div className="book-card-footer">
          <span className="book-stock-hint">
            {book.stockQuantity > 0 ? `${book.stockQuantity} available` : 'Unavailable'}
          </span>

          {!isAdmin && !isStaff ? (
            <Button
              size="sm"
              variant={book.stockQuantity > 0 ? 'primary' : 'secondary'}
              disabled={book.stockQuantity <= 0}
              onClick={handleAddToCart}
            >
              <ShoppingCart size={14} />
              Add
            </Button>
          ) : (
            <Link to={`/books/${book._id}`} className="book-details-link">
              View &rarr;
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
