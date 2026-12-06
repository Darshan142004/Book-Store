import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, PackageCheck, Receipt, ShieldCheck } from 'lucide-react';
import BookCard from '../../components/books/BookCard';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import SearchBar from '../../components/common/SearchBar';
import { useAuth } from '../../hooks/useAuth';
import { bookAPI, categoryAPI } from '../../services/api';
import './Home.css';

export default function Home() {
  const [searchQuery, setSearchQuery] = useState('');
  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [reloadTick, setReloadTick] = useState(0);

  const { isAdmin, isStaff } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    Promise.all([
      bookAPI.list({ limit: 6, sort: 'newest' }),
      categoryAPI.list({ activeOnly: true }),
    ])
      .then(([booksRes, catRes]) => {
        if (!active) return;
        setBooks(booksRes.data.books || []);
        setCategories(catRes.data.categories || []);
        setLoadError('');
      })
      .catch(() => {
        if (active) setLoadError('Unable to load featured books right now. Please try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadTick]);

  const handleRetry = () => {
    setLoading(true);
    setLoadError('');
    setReloadTick((t) => t + 1);
  };

  const handleSearchSubmit = (query) => {
    const trimmed = query.trim();
    navigate(trimmed ? `/catalog?q=${encodeURIComponent(trimmed)}` : '/catalog');
  };

  return (
    <div className="home-page">
      <section className="hero-section">
        <div className="container hero-grid">
          <div>
            <span className="hero-eyebrow">PageTurner Bookstore</span>
            <h1 className="hero-title">
              Curated academic, technical, and literary titles with live shelf inventory.
            </h1>
            <p className="hero-subtitle">
              Order online for doorstep delivery or visit our counter desk. Both online
              checkout and walk-in POS billing draw from the exact same live stock catalogue.
            </p>

            <div className="hero-search-box">
              <SearchBar
                value={searchQuery}
                onChange={setSearchQuery}
                onSubmit={handleSearchSubmit}
                placeholder="Search by book title, author, or ISBN..."
                showButton
                buttonLabel="Find Books"
              />
            </div>

            <div className="hero-actions">
              <Button size="lg" onClick={() => navigate('/catalog')}>
                <BookOpen size={18} />
                Browse Catalogue
              </Button>
              {isAdmin || isStaff ? (
                <Button size="lg" variant="outline" onClick={() => navigate('/manage/pos')}>
                  <Receipt size={18} />
                  Open POS Billing
                </Button>
              ) : (
                <Button size="lg" variant="outline" onClick={() => navigate('/cart')}>
                  View Shopping Cart
                </Button>
              )}
            </div>
          </div>

          <aside className="hero-highlights card">
            <h2 className="hero-highlights-title">Unified Store Capabilities</h2>
            <div className="highlight-list">
              <div className="highlight-item">
                <PackageCheck size={18} className="highlight-icon" />
                <div>
                  <div className="highlight-heading">Real-Time Stock Accuracy</div>
                  <p className="highlight-desc">
                    Atomic inventory updates across online orders and walk-in counter billing.
                  </p>
                </div>
              </div>
              <div className="highlight-item">
                <Receipt size={18} className="highlight-icon" />
                <div>
                  <div className="highlight-heading">Transparent INR Billing</div>
                  <p className="highlight-desc">
                    Itemized invoices in &#8377; with configurable tax snapshots and print view.
                  </p>
                </div>
              </div>
              <div className="highlight-item">
                <ShieldCheck size={18} className="highlight-icon" />
                <div>
                  <div className="highlight-heading">Verified Order Tracking</div>
                  <p className="highlight-desc">
                    Track dispatches, cancellations, and post-delivery returns cleanly.
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </section>

      {categories.length > 0 && (
        <section className="home-categories-bar">
          <div className="container category-pills-wrap">
            <span className="category-bar-label">Browse Categories:</span>
            <div className="category-pills">
              {categories.map((cat) => (
                <Link
                  key={cat._id}
                  to={`/catalog?category=${encodeURIComponent(cat._id)}`}
                  className="category-pill"
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="home-section">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 className="section-title">Featured Books in Stock</h2>
              <p className="section-subtitle">
                Latest arrivals and essential titles available for online or counter purchase.
              </p>
            </div>
            <Link to="/catalog" className="section-link">
              Full Catalogue <ArrowRight size={15} />
            </Link>
          </div>

          {loading ? (
            <Loader label="Loading featured books..." />
          ) : loadError ? (
            <div className="alert alert-danger" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
              <span>{loadError}</span>
              <Button size="sm" variant="outline" onClick={handleRetry}>
                Retry
              </Button>
            </div>
          ) : books.length === 0 ? (
            <div className="card card-padded" style={{ textAlign: 'center', color: 'var(--color-text-secondary)' }}>
              No featured books are available in the catalogue yet.
            </div>
          ) : (
            <div className="books-grid">
              {books.map((book) => (
                <BookCard key={book._id} book={book} />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

