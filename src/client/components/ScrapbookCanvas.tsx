import React, { useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import type { CanvasItem, PaperTheme } from '../../shared/types.js';
import { AudioPlayerPill } from './AudioNoteBar.js';
import { StickerGraphic } from './ScrapbookAssets.js';

interface ScrapbookCanvasProps {
  paperTheme: PaperTheme;
  items: CanvasItem[];
  editing: boolean;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChangeItems: (next: CanvasItem[]) => void;
  onBeforeMutate?: () => void;
  onPreviewPhoto?: (url: string, caption?: string) => void;
  fullScreen?: boolean;
}

export const ScrapbookCanvas: React.FC<ScrapbookCanvasProps> = ({
  paperTheme,
  items,
  editing,
  selectedId,
  onSelect,
  onChangeItems,
  onBeforeMutate,
  onPreviewPhoto,
  fullScreen = false
}) => {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [canvasWidth, setCanvasWidth] = useState(360);

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) setCanvasWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const updateItem = (id: string, patch: Partial<CanvasItem>) => {
    onChangeItems(items.map((it) => (it.id === id ? ({ ...it, ...patch } as CanvasItem) : it)));
  };

  const startDrag = (e: React.PointerEvent, item: CanvasItem) => {
    if (!editing) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    onSelect(item.id);

    const frame = frameRef.current;
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = item.x;
    const origY = item.y;
    let mutated = false;

    const onMove = (ev: PointerEvent) => {
      if (!mutated) {
        mutated = true;
        onBeforeMutate?.();
      }
      const dxPct = ((ev.clientX - startX) / rect.width) * 100;
      const dyPct = ((ev.clientY - startY) / rect.height) * 100;
      updateItem(item.id, {
        x: Math.max(-20, Math.min(92, Math.round((origX + dxPct) * 10) / 10)),
        y: Math.max(-10, Math.min(92, Math.round((origY + dyPct) * 10) / 10))
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResize = (e: React.PointerEvent, item: CanvasItem) => {
    if (!editing) return;
    e.stopPropagation();
    const frame = frameRef.current;
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    const startX = e.clientX;
    const origWidth = item.width;
    let mutated = false;

    const onMove = (ev: PointerEvent) => {
      if (!mutated) {
        mutated = true;
        onBeforeMutate?.();
      }
      const dxPct = ((ev.clientX - startX) / rect.width) * 100;
      updateItem(item.id, {
        width: Math.max(10, Math.min(96, Math.round((origWidth + dxPct) * 10) / 10))
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startRotate = (e: React.PointerEvent, item: CanvasItem, boxEl: HTMLElement | null) => {
    if (!editing || !boxEl) return;
    e.stopPropagation();
    const boxRect = boxEl.getBoundingClientRect();
    const cx = boxRect.left + boxRect.width / 2;
    const cy = boxRect.top + boxRect.height / 2;
    let mutated = false;

    const onMove = (ev: PointerEvent) => {
      if (!mutated) {
        mutated = true;
        onBeforeMutate?.();
      }
      const angleRad = Math.atan2(ev.clientY - cy, ev.clientX - cx);
      const deg = Math.round((angleRad * 180) / Math.PI + 90);
      updateItem(item.id, { rotation: deg });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const sorted = [...items].sort((a, b) => a.zIndex - b.zIndex);

  return (
    <div
      ref={frameRef}
      className={`scrapbook-canvas-frame paper-theme-${paperTheme} ${editing ? 'editing' : ''}`}
      style={
        fullScreen
          ? {
              width: 'min(96vw, calc(82dvh * 0.75))',
              maxWidth: 'none',
              borderRadius: 14
            }
          : undefined
      }
      onClick={() => editing && onSelect(null)}
    >
      {sorted.map((item) => {
        const isSelected = editing && selectedId === item.id;
        return (
          <CanvasItemNode
            key={item.id}
            item={item}
            canvasWidth={canvasWidth}
            editing={editing}
            isSelected={isSelected}
            onStartDrag={(e) => startDrag(e, item)}
            onStartResize={(e) => startResize(e, item)}
            onStartRotate={(e, box) => startRotate(e, item, box)}
            onPreviewPhoto={onPreviewPhoto}
          />
        );
      })}
    </div>
  );
};

interface CanvasItemNodeProps {
  item: CanvasItem;
  canvasWidth: number;
  editing: boolean;
  isSelected: boolean;
  onStartDrag: (e: React.PointerEvent) => void;
  onStartResize: (e: React.PointerEvent) => void;
  onStartRotate: (e: React.PointerEvent, box: HTMLElement | null) => void;
  onPreviewPhoto?: (url: string, caption?: string) => void;
}

const CanvasItemNode: React.FC<CanvasItemNodeProps> = ({
  item,
  canvasWidth,
  editing,
  isSelected,
  onStartDrag,
  onStartResize,
  onStartRotate,
  onPreviewPhoto
}) => {
  const boxRef = useRef<HTMLDivElement | null>(null);

  const renderInner = () => {
    if (item.type === 'photo') {
      const thumbUrl = `/media/${item.mediaId}_thumb.jpg`;
      const fullUrl = `/media/${item.mediaId}.jpg`;
      const isPolaroid = item.frameStyle === 'polaroid';
      const isStamp = item.frameStyle === 'stamp';
      return (
        <div
          onClick={(e) => {
            if (!editing && onPreviewPhoto) {
              e.stopPropagation();
              onPreviewPhoto(fullUrl, item.caption);
            }
          }}
          style={{
            background: isPolaroid ? '#FFFDF9' : isStamp ? '#FFFDF9' : 'transparent',
            padding: isPolaroid ? '6% 6% 14% 6%' : isStamp ? '5%' : 0,
            borderRadius: item.frameStyle === 'rounded' ? 14 : isPolaroid ? 4 : 0,
            border: isStamp ? '2px dashed #D4BAA0' : isPolaroid ? '1px solid rgba(61,50,44,0.1)' : 'none',
            boxShadow: item.frameStyle === 'none' ? 'none' : '0 8px 18px rgba(61, 50, 44, 0.18)',
            cursor: editing ? 'grab' : 'zoom-in'
          }}
        >
          <img
            src={thumbUrl}
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = fullUrl;
            }}
            alt={item.caption || ''}
            draggable={false}
            style={{
              width: '100%',
              display: 'block',
              borderRadius: item.frameStyle === 'rounded' ? 12 : 2,
              pointerEvents: 'none'
            }}
          />
          {isPolaroid && item.caption && (
            <div
              style={{
                marginTop: 6,
                textAlign: 'center',
                color: '#5C4B42',
                fontSize: Math.max(10, Math.round(canvasWidth * 0.03)),
                fontWeight: 500
              }}
            >
              {item.caption}
            </div>
          )}
        </div>
      );
    }

    if (item.type === 'text') {
      const fontSize = Math.max(11, (canvasWidth * item.fontScale) / 100);
      const bgMap: Record<string, React.CSSProperties> = {
        none: {},
        tape: {
          background: 'rgba(233, 184, 114, 0.35)',
          padding: '6px 10px',
          borderRadius: 4
        },
        note: {
          background: '#FFFDF7',
          padding: '10px 12px',
          borderRadius: 10,
          boxShadow: '0 4px 12px rgba(61,50,44,0.12)',
          border: '1px solid rgba(154,127,107,0.16)'
        },
        pill: {
          background: 'rgba(255, 253, 249, 0.88)',
          padding: '7px 14px',
          borderRadius: 999,
          border: '1px solid rgba(224,122,95,0.28)'
        }
      };

      return (
        <div
          style={{
            color: item.color,
            fontSize,
            lineHeight: 1.45,
            fontWeight: 600,
            textAlign: item.align || 'left',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            ...bgMap[item.bgStyle]
          }}
        >
          {item.text}
        </div>
      );
    }

    if (item.type === 'sticker') {
      return <StickerGraphic type={item.stickerType} />;
    }

    if (item.type === 'audio') {
      return (
        <div style={{ pointerEvents: editing ? 'none' : 'auto' }}>
          <AudioPlayerPill
            src={`/media/${item.mediaId}.m4a`}
            durationSec={item.durationSec}
            label={item.label || '手账语音'}
          />
        </div>
      );
    }

    return null;
  };

  return (
    <div
      ref={boxRef}
      onPointerDown={onStartDrag}
      onClick={(e) => editing && e.stopPropagation()}
      style={{
        position: 'absolute',
        left: `${item.x}%`,
        top: `${item.y}%`,
        width: `${item.width}%`,
        transform: `rotate(${item.rotation}deg)`,
        transformOrigin: 'center center',
        zIndex: item.zIndex,
        outline: isSelected ? '2px dashed #E07A5F' : 'none',
        outlineOffset: 4,
        cursor: editing ? 'move' : 'default',
        touchAction: editing ? 'none' : 'auto'
      }}
    >
      {renderInner()}

      {isSelected && (
        <>
          {/* Top Rotate Handle */}
          <div
            onPointerDown={(e) => onStartRotate(e, boxRef.current)}
            style={{
              position: 'absolute',
              top: -28,
              left: '50%',
              transform: 'translateX(-50%)',
              width: 24,
              height: 24,
              borderRadius: '50%',
              background: '#E07A5F',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
              cursor: 'grab'
            }}
          >
            <RotateCw size={13} />
          </div>

          {/* Bottom-Right Resize Handle */}
          <div
            onPointerDown={onStartResize}
            style={{
              position: 'absolute',
              right: -10,
              bottom: -10,
              width: 20,
              height: 20,
              borderRadius: '50%',
              background: '#FFFDF9',
              border: '2.5px solid #E07A5F',
              boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
              cursor: 'nwse-resize'
            }}
          />
        </>
      )}
    </div>
  );
};
