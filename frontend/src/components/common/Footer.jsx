import { Link } from 'react-router-dom';
import { BookOpen, Clock, Mail, MapPin } from 'lucide-react';
import './Footer.css';

const CURRENT_YEAR = new Date().getFullYear();

export default function Footer() {
  return (
    <footer className="site-footer no-print">
      <div className="container footer-grid">
        <div>
          <div className="footer-brand">
            <span className="footer-logo" aria-hidden="true">
              <BookOpen size={16} />
            </span>
            <span className="footer-brand-name">PageTurner Bookstore</span>
          </div>
          <p className="footer-desc">
            Unified Bookstore Inventory &amp; Order Management System supporting online book
            shopping and physical counter POS sales from shared live stock.
          </p>
        </div>

        <div>
          <h4 className="footer-heading">Store Links</h4>
          <ul className="footer-links">
            <li>
              <Link to="/">Home</Link>
            </li>
            <li>
              <Link to="/catalog">Book Catalogue</Link>
            </li>
            <li>
              <Link to="/cart">Shopping Cart</Link>
            </li>
            <li>
              <Link to="/login">Account Login</Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="footer-heading">Store Desk</h4>
          <ul className="footer-meta">
            <li>
              <MapPin size={15} />
              <span>12 College Road, Academic Enclave, Bengaluru</span>
            </li>
            <li>
              <Mail size={15} />
              <span>support@pageturnerstore.in</span>
            </li>
            <li>
              <Clock size={15} />
              <span>Mon – Sat, 9:30 AM to 8:00 PM IST</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="footer-bottom">
        <div className="container footer-bottom-inner">
          <p>&copy; {CURRENT_YEAR} PageTurner Bookstore &middot; All prices in INR (&#8377;)</p>
          <p>Online Storefront &amp; Walk-in Counter POS</p>
        </div>
      </div>
    </footer>
  );
}

