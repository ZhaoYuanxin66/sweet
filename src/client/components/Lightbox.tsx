import React from 'react';
import { Download, X } from 'lucide-react';

interface LightboxProps {
  src: string | null;
  caption?: string;
  onClose: () => void;
}

export const Lightbox: React.FC<LightboxProps> = ({ src, caption, onClose }) => {
  if (!src) return null;
  return (
    <div
      className="lightbox-overlay"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(24, 18, 15, 0.88)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        zIndex: 130,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ position: 'absolute', top: 18, right: 18, display: 'flex', gap: 10 }}
      >
        <a
          href={src}
          download
          className="icon-btn"
          style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', border: 'none', textDecoration: 'none' }}
          title="保存高清原图"
        >
          <Download size={18} />
        </a>
        <button
          onClick={onClose}
          className="icon-btn"
          style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', border: 'none' }}
        >
          <X size={18} />
        </button>
      </div>
      <img
        className="lightbox-img"
        src={src}
        alt={caption || '高清照片'}
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '100%', maxHeight: '82dvh', borderRadius: 12, objectFit: 'contain' }}
      />
      {caption && <div style={{ color: '#FAF5EC', marginTop: 12, fontSize: 14 }}>{caption}</div>}
    </div>
  );
};
