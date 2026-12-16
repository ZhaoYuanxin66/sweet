import React, { useEffect, useRef, useState } from 'react';
import { Download, RotateCcw, X } from 'lucide-react';

interface LightboxProps {
  src: string | null;
  caption?: string;
  onClose: () => void;
}

export const Lightbox: React.FC<LightboxProps> = ({ src, caption, onClose }) => {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [interacting, setInteracting] = useState(false);

  const gestureRef = useRef<{
    mode: 'none' | 'pan' | 'pinch';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    startDist: number;
    startScale: number;
    lastTapAt: number;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    startDist: 0,
    startScale: 1,
    lastTapAt: 0
  });

  useEffect(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, [src]);

  if (!src) return null;

  const resetZoom = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  const getTouchDist = (t1: React.Touch, t2: React.Touch) =>
    Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

  const handleTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    const g = gestureRef.current;
    if (e.touches.length === 2) {
      setInteracting(true);
      g.mode = 'pinch';
      g.startDist = getTouchDist(e.touches[0], e.touches[1]);
      g.startScale = scale;
      return;
    }

    if (e.touches.length === 1) {
      const now = Date.now();
      if (now - g.lastTapAt < 280) {
        // Double tap toggles 1x <-> 2.4x
        g.lastTapAt = 0;
        if (scale > 1.1) {
          resetZoom();
        } else {
          setScale(2.4);
          setOffset({ x: 0, y: 0 });
        }
        return;
      }
      g.lastTapAt = now;

      if (scale > 1.02) {
        setInteracting(true);
        g.mode = 'pan';
        g.startX = e.touches[0].clientX;
        g.startY = e.touches[0].clientY;
        g.origX = offset.x;
        g.origY = offset.y;
      } else {
        g.mode = 'none';
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const g = gestureRef.current;
    if (g.mode === 'pinch' && e.touches.length === 2) {
      e.preventDefault();
      const dist = getTouchDist(e.touches[0], e.touches[1]);
      if (g.startDist > 0) {
        const nextScale = Math.max(0.85, Math.min(4.2, g.startScale * (dist / g.startDist)));
        setScale(nextScale);
      }
    } else if (g.mode === 'pan' && e.touches.length === 1) {
      e.preventDefault();
      const dx = e.touches[0].clientX - g.startX;
      const dy = e.touches[0].clientY - g.startY;
      setOffset({ x: g.origX + dx, y: g.origY + dy });
    }
  };

  const handleTouchEnd = () => {
    const g = gestureRef.current;
    g.mode = 'none';
    setInteracting(false);
    if (scale < 1.05) {
      resetZoom();
    } else if (scale > 4) {
      setScale(4);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.stopPropagation();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    setScale((prev) => {
      const next = Math.max(1, Math.min(4, Math.round((prev + delta) * 100) / 100));
      if (next <= 1.02) setOffset({ x: 0, y: 0 });
      return next;
    });
  };

  return (
    <div
      className="lightbox-overlay"
      onClick={onClose}
      onWheel={handleWheel}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(20, 15, 13, 0.92)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        zIndex: 140,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        overflow: 'hidden',
        touchAction: 'none'
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'absolute',
          top: 'calc(16px + env(safe-area-inset-top, 0px))',
          right: 16,
          display: 'flex',
          gap: 10,
          zIndex: 10
        }}
      >
        {scale > 1.05 && (
          <button
            onClick={resetZoom}
            className="icon-btn"
            style={{
              width: 'auto',
              padding: '0 12px',
              background: 'rgba(255,255,255,0.18)',
              color: '#fff',
              border: 'none',
              fontSize: 12,
              gap: 4
            }}
            title="恢复原大小"
          >
            <RotateCcw size={14} />
            {Math.round(scale * 100)}%
          </button>
        )}
        <a
          href={src}
          download
          className="icon-btn"
          style={{ background: 'rgba(255,255,255,0.18)', color: '#fff', border: 'none', textDecoration: 'none' }}
          title="保存高清原图"
        >
          <Download size={18} />
        </a>
        <button
          onClick={onClose}
          className="icon-btn"
          style={{ background: 'rgba(255,255,255,0.18)', color: '#fff', border: 'none' }}
        >
          <X size={18} />
        </button>
      </div>

      <div
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (scale > 1.1) resetZoom();
          else setScale(2.4);
        }}
        style={{
          width: '100%',
          height: '82dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          touchAction: 'none'
        }}
      >
        <img
          className="lightbox-img"
          src={src}
          alt={caption || '高清照片'}
          draggable={false}
          style={{
            maxWidth: '100%',
            maxHeight: '100%',
            borderRadius: 10,
            objectFit: 'contain',
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
            transition: interacting ? 'none' : 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
            userSelect: 'none',
            WebkitUserSelect: 'none'
          }}
        />
      </div>

      <div
        style={{
          color: 'rgba(250, 245, 236, 0.85)',
          marginTop: 8,
          fontSize: 13,
          textAlign: 'center',
          pointerEvents: 'none'
        }}
      >
        {caption ? `${caption} · ` : ''}
        <span style={{ opacity: 0.72, fontSize: 12 }}>支持双指缩放 / 双击放大</span>
      </div>
    </div>
  );
};
