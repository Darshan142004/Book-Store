import './Loader.css';

export default function Loader({ label = 'Loading...', fullPage = false }) {
  return (
    <div className={`loader-wrap ${fullPage ? 'loader-full' : ''}`} role="status">
      <div className="loader-spinner" aria-hidden="true" />
      <p className="loader-label">{label}</p>
    </div>
  );
}

