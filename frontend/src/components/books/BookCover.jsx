import { useState } from 'react';
import { BookOpen } from 'lucide-react';

export default function BookCover({ src, title, author, size = 'card' }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={title}
        onError={() => setImgFailed(true)}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
        }}
      />
    );
  }

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        backgroundColor: '#eef1f5',
        borderLeft: '6px solid #162436',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: size === 'large' ? '1.5rem' : '1rem',
        color: '#162436',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span
          style={{
            fontSize: '0.6875rem',
            fontWeight: 700,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            color: '#6b7280',
          }}
        >
          PageTurner Edition
        </span>
        <BookOpen size={size === 'large' ? 22 : 16} color="#162436" />
      </div>

      <div>
        <div
          style={{
            fontSize: size === 'large' ? '1.25rem' : '0.9375rem',
            fontWeight: 700,
            lineHeight: 1.25,
            display: '-webkit-box',
            WebkitLineClamp: 3,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {title}
        </div>
        {author && (
          <div
            style={{
              marginTop: '0.35rem',
              fontSize: size === 'large' ? '0.9375rem' : '0.8125rem',
              color: '#4b5563',
            }}
          >
            {author}
          </div>
        )}
      </div>

      <div
        style={{
          height: '3px',
          width: '42px',
          backgroundColor: '#b45309',
          borderRadius: '2px',
        }}
      />
    </div>
  );
}

