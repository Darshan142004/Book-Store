import { Search, X } from 'lucide-react';
import Button from './Button';
import './SearchBar.css';

export default function SearchBar({
  value,
  onChange,
  onSubmit,
  placeholder = 'Search books by title, author, or ISBN...',
  showButton = false,
  buttonLabel = 'Search',
  ariaLabel = 'Search',
}) {
  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (onSubmit) onSubmit(value);
  };

  return (
    <form className="search-bar" onSubmit={handleFormSubmit} role="search">
      <div className="search-bar-input-wrap">
        <Search className="search-bar-icon" size={18} aria-hidden="true" />
        <input
          type="text"
          className="search-bar-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label={ariaLabel}
        />
        {value && (
          <button
            type="button"
            className="search-bar-clear"
            onClick={() => onChange('')}
            aria-label="Clear search"
          >
            <X size={16} />
          </button>
        )}
      </div>
      {showButton && (
        <Button type="submit" variant="primary" size="md">
          {buttonLabel}
        </Button>
      )}
    </form>
  );
}

