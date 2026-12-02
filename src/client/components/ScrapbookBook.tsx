import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  Edit3,
  ImagePlus,
  Layers,
  Plus,
  Sparkles,
  Sticker,
  Trash2,
  Type
} from 'lucide-react';
import type {
  CanvasItem,
  Meetup,
  PaperTheme,
  PartnerRole,
  PhotoFrameStyle,
  ScrapbookPage,
  StickerType,
  TextBgStyle
} from '../../shared/types.js';
import { api } from '../lib/api.js';
import { processImageFile } from '../lib/mediaUtils.js';
import { Lightbox } from './Lightbox.js';
import { PAPER_THEMES, STICKER_LIST } from './ScrapbookAssets.js';
import { ScrapbookCanvas } from './ScrapbookCanvas.js';

interface ScrapbookBookProps {
  meetup: Meetup;
  myRole: PartnerRole;
  onBack: () => void;
  onEditingChange: (editing: boolean) => void;
  onToast: (msg: string) => void;
}

const TEXT_COLORS = ['#3D322C', '#E07A5F', '#5E7C6D', '#B06A4B', '#4B6382', '#FFFFFF'];

function makeClientId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export const ScrapbookBook: React.FC<ScrapbookBookProps> = ({
  meetup,
  myRole,
  onBack,
  onEditingChange,
  onToast
}) => {
  const [pages, setPages] = useState<ScrapbookPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [editing, setEditing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showTextModal, setShowTextModal] = useState(false);
  const [textDraft, setTextDraft] = useState('');
  const [textBgDraft, setTextBgDraft] = useState<TextBgStyle>('none');
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [showStickerPicker, setShowStickerPicker] = useState(false);
  const [showPaperPicker, setShowPaperPicker] = useState(false);
  const [lightbox, setLightbox] = useState<{ url: string; caption?: string } | null>(null);

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const restoringScrollRef = useRef(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await api.getScrapbookPages(meetup.id);
        if (!alive) return;
        if (res.pages.length > 0) {
          setPages(res.pages);
        } else {
          setPages([
            {
              id: makeClientId('pg'),
              meetupId: meetup.id,
              pageIndex: 0,
              paperTheme: 'cream',
              items: [],
              version: 1,
              updatedAt: Date.now()
            }
          ]);
        }
      } catch {
        onToast('手账加载失败');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
      onEditingChange(false);
    };
  }, [meetup.id]);

  const toggleEditing = (next: boolean) => {
    setEditing(next);
    setSelectedId(null);
    onEditingChange(next);
  };

  // Restore horizontal scroll position to currentIdx whenever returning to reading mode
  useEffect(() => {
    if (editing || loading) return;
    const el = scrollerRef.current;
    if (!el || pages.length === 0) return;
    const safeIdx = Math.max(0, Math.min(currentIdx, pages.length - 1));
    restoringScrollRef.current = true;
    const rafId = window.requestAnimationFrame(() => {
      const slot = el.children[safeIdx] as HTMLElement | undefined;
      if (slot) {
        el.scrollTo({ left: slot.offsetLeft - el.offsetLeft, behavior: 'instant' as ScrollBehavior });
      }
      window.setTimeout(() => {
        restoringScrollRef.current = false;
      }, 120);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [editing, loading, pages.length]);

  const currentPage = pages[currentIdx];

  const updateCurrentPage = (updater: (page: ScrapbookPage) => ScrapbookPage) => {
    setPages((prev) => prev.map((p, idx) => (idx === currentIdx ? updater(p) : p)));
  };

  const selectedItem = currentPage?.items.find((it) => it.id === selectedId) ?? null;

  const updateSelectedItem = (patch: Partial<CanvasItem>) => {
    if (!selectedId) return;
    updateCurrentPage((p) => ({
      ...p,
      items: p.items.map((it) => (it.id === selectedId ? ({ ...it, ...patch } as CanvasItem) : it))
    }));
  };

  const handleSaveBook = async () => {
    setSaving(true);
    try {
      const res = await api.saveScrapbookPages(
        meetup.id,
        pages.map((p, idx) => ({
          id: p.id,
          pageIndex: idx,
          paperTheme: p.paperTheme,
          items: p.items,
          version: p.version
        })),
        myRole
      );
      setPages(res.pages);
      toggleEditing(false);
      onToast('手账排版已保存 ✨');
    } catch {
      onToast('保存失败，请检查网络');
    } finally {
      setSaving(false);
    }
  };

  const handleAddPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length || !currentPage) return;
    setUploading(true);
    try {
      const maxZ = currentPage.items.reduce((m, it) => Math.max(m, it.zIndex), 0);
      const newItems: CanvasItem[] = [];
      for (let i = 0; i < files.length; i++) {
        const processed = await processImageFile(files[i]);
        const rec = await api.uploadMedia({
          file: processed.fullBlob,
          thumb: processed.thumbBlob,
          filename: processed.filename,
          kind: 'image',
          uploaderRole: myRole,
          width: processed.width,
          height: processed.height
        });
        const col = i % 2;
        const row = Math.floor(i / 2);
        newItems.push({
          id: makeClientId('it'),
          type: 'photo',
          mediaId: rec.id,
          frameStyle: 'polaroid',
          caption: '',
          x: 8 + col * 42 + (i % 3) * 2,
          y: 10 + row * 32,
          width: files.length === 1 ? 56 : 42,
          rotation: i % 2 === 0 ? -4 : 3,
          zIndex: maxZ + i + 1
        });
      }
      updateCurrentPage((p) => ({ ...p, items: [...p.items, ...newItems] }));
      setSelectedId(newItems[newItems.length - 1].id);
    } catch {
      onToast('照片上传失败');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAddSticker = (type: StickerType) => {
    if (!currentPage) return;
    const maxZ = currentPage.items.reduce((m, it) => Math.max(m, it.zIndex), 0);
    const item: CanvasItem = {
      id: makeClientId('it'),
      type: 'sticker',
      stickerType: type,
      x: 34,
      y: 35,
      width: type.startsWith('washi') ? 40 : 24,
      rotation: -3,
      zIndex: maxZ + 1
    };
    updateCurrentPage((p) => ({ ...p, items: [...p.items, item] }));
    setSelectedId(item.id);
    setShowStickerPicker(false);
  };

  const handleConfirmText = () => {
    if (!currentPage || !textDraft.trim()) {
      setShowTextModal(false);
      return;
    }
    if (editingTextId) {
      updateCurrentPage((p) => ({
        ...p,
        items: p.items.map((it) =>
          it.id === editingTextId && it.type === 'text' ? { ...it, text: textDraft, bgStyle: textBgDraft } : it
        )
      }));
    } else {
      const maxZ = currentPage.items.reduce((m, it) => Math.max(m, it.zIndex), 0);
      const item: CanvasItem = {
        id: makeClientId('it'),
        type: 'text',
        text: textDraft.trim(),
        color: '#3D322C',
        fontScale: 4.2,
        bgStyle: textBgDraft,
        align: 'left',
        x: 16,
        y: 26,
        width: 64,
        rotation: 0,
        zIndex: maxZ + 1
      };
      updateCurrentPage((p) => ({ ...p, items: [...p.items, item] }));
      setSelectedId(item.id);
    }
    setTextDraft('');
    setTextBgDraft('none');
    setEditingTextId(null);
    setShowTextModal(false);
  };

  const handleAutoTidy = () => {
    if (!currentPage) return;
    const photos = currentPage.items.filter((it) => it.type === 'photo');
    if (photos.length === 0) return;
    const updated = currentPage.items.map((it) => {
      if (it.type !== 'photo') return it;
      const idx = photos.findIndex((p) => p.id === it.id);
      const cols = photos.length <= 2 ? 1 : 2;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      return {
        ...it,
        x: cols === 1 ? 18 : 7 + col * 46,
        y: cols === 1 ? 10 + row * 40 : 10 + row * 36,
        width: cols === 1 ? 64 : 42,
        rotation: idx % 2 === 0 ? -3 : 3
      };
    });
    updateCurrentPage((p) => ({ ...p, items: updated }));
    onToast('已为你排好拍立得版式 ✨');
  };

  const handleAddPage = () => {
    const newPage: ScrapbookPage = {
      id: makeClientId('pg'),
      meetupId: meetup.id,
      pageIndex: pages.length,
      paperTheme: currentPage?.paperTheme || 'cream',
      items: [],
      version: 1,
      updatedAt: Date.now()
    };
    const nextPages = [...pages, newPage];
    setPages(nextPages);
    setCurrentIdx(nextPages.length - 1);
    setSelectedId(null);
  };

  const handleDeletePage = () => {
    if (pages.length <= 1) {
      onToast('至少保留一页手账哦');
      return;
    }
    if (!window.confirm(`确定删除第 ${currentIdx + 1} 页吗？`)) return;
    const next = pages.filter((_, idx) => idx !== currentIdx);
    setPages(next);
    setCurrentIdx(Math.max(0, currentIdx - 1));
    setSelectedId(null);
  };

  const scrollToPage = (idx: number) => {
    setCurrentIdx(idx);
    const el = scrollerRef.current;
    if (el) {
      const slot = el.children[idx] as HTMLElement | undefined;
      if (slot) {
        el.scrollTo({ left: slot.offsetLeft - el.offsetLeft, behavior: 'smooth' });
      }
    }
  };

  if (loading) {
    return <div className="paper-card" style={{ textAlign: 'center', padding: 40 }}>正在翻开手账...</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Top Book Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <button className="btn-soft" onClick={onBack} style={{ padding: '7px 12px', fontSize: 13 }}>
          <ArrowLeft size={15} />
          目录
        </button>

        <div style={{ textAlign: 'center', minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {meetup.title}
          </div>
          <div style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>
            第 {currentIdx + 1} / {pages.length} 页 · {editing ? '布置模式（已锁定翻页）' : '左右滑动翻阅'}
          </div>
        </div>

        {!editing ? (
          <button className="btn-primary" onClick={() => toggleEditing(true)} style={{ padding: '7px 14px', fontSize: 13 }}>
            <Edit3 size={14} />
            布置本页
          </button>
        ) : (
          <button className="btn-primary" onClick={handleSaveBook} disabled={saving} style={{ padding: '7px 14px', fontSize: 13 }}>
            <Check size={14} />
            {saving ? '保存中' : '保存'}
          </button>
        )}
      </div>

      {/* Book Canvas Area */}
      {!editing ? (
        <>
          <div
            ref={scrollerRef}
            className="scrapbook-scroller"
            onScroll={(e) => {
              if (restoringScrollRef.current) return;
              const el = e.currentTarget;
              const scrollLeft = el.scrollLeft;
              let closestIdx = currentIdx;
              let minDist = Infinity;
              for (let i = 0; i < el.children.length; i++) {
                const slot = el.children[i] as HTMLElement;
                const dist = Math.abs(slot.offsetLeft - el.offsetLeft - scrollLeft);
                if (dist < minDist) {
                  minDist = dist;
                  closestIdx = i;
                }
              }
              if (closestIdx !== currentIdx && closestIdx >= 0 && closestIdx < pages.length) {
                setCurrentIdx(closestIdx);
              }
            }}
          >
            {pages.map((page) => (
              <div key={page.id} className="scrapbook-page-slot">
                <ScrapbookCanvas
                  paperTheme={page.paperTheme}
                  items={page.items}
                  editing={false}
                  selectedId={null}
                  onSelect={() => {}}
                  onChangeItems={() => {}}
                  onPreviewPhoto={(url, caption) => setLightbox({ url, caption })}
                />
              </div>
            ))}
          </div>

          {/* Page Dots */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: 6 }}>
            {pages.map((p, idx) => (
              <button
                key={p.id}
                onClick={() => scrollToPage(idx)}
                style={{
                  width: idx === currentIdx ? 20 : 8,
                  height: 8,
                  borderRadius: 999,
                  background: idx === currentIdx ? 'var(--accent-peach)' : 'rgba(154,127,107,0.3)',
                  transition: 'all 0.2s ease'
                }}
              />
            ))}
          </div>
        </>
      ) : (
        /* Editing Single Page Workspace */
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
          {currentPage && (
            <ScrapbookCanvas
              paperTheme={currentPage.paperTheme}
              items={currentPage.items}
              editing={true}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onChangeItems={(nextItems) => updateCurrentPage((p) => ({ ...p, items: nextItems }))}
            />
          )}

          {/* Selected Element Inspector */}
          {selectedItem && (
            <div className="paper-card" style={{ width: '100%', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-secondary)' }}>
                  选中元素调整
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className="btn-soft"
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => updateSelectedItem({ zIndex: selectedItem.zIndex + 1 })}
                  >
                    <ArrowUpDown size={12} /> 上移一层
                  </button>
                  <button
                    className="btn-soft"
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => updateSelectedItem({ zIndex: Math.max(0, selectedItem.zIndex - 1) })}
                  >
                    下移一层
                  </button>
                  <button
                    className="btn-soft"
                    style={{ padding: '4px 10px', fontSize: 12, color: '#C84B31' }}
                    onClick={() => {
                      updateCurrentPage((p) => ({
                        ...p,
                        items: p.items.filter((it) => it.id !== selectedItem.id)
                      }));
                      setSelectedId(null);
                    }}
                  >
                    <Trash2 size={12} /> 删除
                  </button>
                </div>
              </div>

              {selectedItem.type === 'photo' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {(['polaroid', 'rounded', 'stamp', 'none'] as PhotoFrameStyle[]).map((style) => (
                      <button
                        key={style}
                        className={selectedItem.frameStyle === style ? 'btn-primary' : 'btn-soft'}
                        style={{ padding: '5px 10px', fontSize: 12 }}
                        onClick={() => updateSelectedItem({ frameStyle: style })}
                      >
                        {style === 'polaroid' ? '拍立得' : style === 'rounded' ? '圆角' : style === 'stamp' ? '邮票边' : '无边框'}
                      </button>
                    ))}
                  </div>
                  {selectedItem.frameStyle === 'polaroid' && (
                    <input
                      className="input-warm"
                      style={{ padding: '6px 10px', fontSize: 12 }}
                      placeholder="给拍立得底部写一句小注脚..."
                      value={selectedItem.caption || ''}
                      onChange={(e) => updateSelectedItem({ caption: e.target.value })}
                    />
                  )}
                </div>
              )}

              {selectedItem.type === 'text' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      className="btn-soft"
                      style={{ padding: '5px 10px', fontSize: 12 }}
                      onClick={() => {
                        setEditingTextId(selectedItem.id);
                        setTextDraft(selectedItem.text);
                        setTextBgDraft(selectedItem.bgStyle);
                        setShowTextModal(true);
                      }}
                    >
                      改文字内容
                    </button>
                    <button
                      className="btn-soft"
                      style={{ padding: '5px 10px', fontSize: 12 }}
                      onClick={() => updateSelectedItem({ fontScale: Math.max(2.4, selectedItem.fontScale - 0.5) })}
                    >
                      A-
                    </button>
                    <button
                      className="btn-soft"
                      style={{ padding: '5px 10px', fontSize: 12 }}
                      onClick={() => updateSelectedItem({ fontScale: Math.min(9.5, selectedItem.fontScale + 0.5) })}
                    >
                      A+
                    </button>
                    {(['none', 'note', 'tape', 'pill'] as TextBgStyle[]).map((bg) => (
                      <button
                        key={bg}
                        className={selectedItem.bgStyle === bg ? 'btn-primary' : 'btn-soft'}
                        style={{ padding: '4px 9px', fontSize: 12 }}
                        onClick={() => updateSelectedItem({ bgStyle: bg })}
                      >
                        {bg === 'none' ? '无底框' : bg === 'note' ? '便签底框' : bg === 'tape' ? '荧光底' : '胶囊'}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>字色：</span>
                    {TEXT_COLORS.map((c) => (
                      <button
                        key={c}
                        onClick={() => updateSelectedItem({ color: c })}
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: '50%',
                          background: c,
                          border: selectedItem.color === c ? '2.5px solid #E07A5F' : '1px solid rgba(0,0,0,0.2)'
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Creation Toolbar */}
          <div className="paper-card" style={{ width: '100%', padding: 12, display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            <input ref={photoInputRef} type="file" accept="image/*" multiple hidden onChange={handleAddPhotos} />
            <button
              className="btn-soft"
              style={{ fontSize: 13 }}
              disabled={uploading}
              onClick={() => photoInputRef.current?.click()}
            >
              <ImagePlus size={15} />
              {uploading ? '上传中...' : '加照片'}
            </button>

            <button
              className="btn-soft"
              style={{ fontSize: 13 }}
              onClick={() => {
                setEditingTextId(null);
                setTextDraft('');
                setTextBgDraft('none');
                setShowTextModal(true);
              }}
            >
              <Type size={15} />
              加文字
            </button>

            <button className="btn-soft" style={{ fontSize: 13 }} onClick={() => setShowStickerPicker((v) => !v)}>
              <Sticker size={15} />
              贴纸胶带
            </button>

            <button className="btn-soft" style={{ fontSize: 13 }} onClick={() => setShowPaperPicker((v) => !v)}>
              <Layers size={15} />
              纸张底纹
            </button>

            <button className="btn-soft" style={{ fontSize: 13 }} onClick={handleAutoTidy}>
              <Sparkles size={15} />
              自动排布
            </button>

            <button className="btn-soft" style={{ fontSize: 13 }} onClick={handleAddPage}>
              <Plus size={15} />
              加一页
            </button>

            <button className="btn-soft" style={{ fontSize: 13, color: '#C84B31' }} onClick={handleDeletePage}>
              <Trash2 size={15} />
              删本页
            </button>
          </div>

          {/* Page Switcher in Edit Mode */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
            {pages.map((p, idx) => (
              <button
                key={p.id}
                onClick={() => {
                  setCurrentIdx(idx);
                  setSelectedId(null);
                }}
                className={idx === currentIdx ? 'btn-primary' : 'btn-soft'}
                style={{ padding: '5px 12px', fontSize: 12 }}
              >
                第 {idx + 1} 页
              </button>
            ))}
          </div>

          {showStickerPicker && (
            <div className="paper-card" style={{ width: '100%', padding: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {STICKER_LIST.map((s) => (
                <button key={s.id} className="btn-soft" style={{ fontSize: 12 }} onClick={() => handleAddSticker(s.id)}>
                  {s.label}
                </button>
              ))}
            </div>
          )}

          {showPaperPicker && currentPage && (
            <div className="paper-card" style={{ width: '100%', padding: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {PAPER_THEMES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    updateCurrentPage((p) => ({ ...p, paperTheme: t.id }));
                    setShowPaperPicker(false);
                  }}
                  className={currentPage.paperTheme === t.id ? 'btn-primary' : 'btn-soft'}
                  style={{ fontSize: 12 }}
                >
                  <span
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: '50%',
                      background: t.swatch,
                      border: '1px solid rgba(0,0,0,0.2)',
                      display: 'inline-block'
                    }}
                  />
                  {t.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add/Edit Text Modal */}
      {showTextModal && (
        <div className="modal-backdrop" onClick={() => setShowTextModal(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 10px', fontSize: 17 }}>{editingTextId ? '修改手账文字' : '写一段手账文字'}</h3>
            <textarea
              className="input-warm"
              rows={4}
              placeholder="写下这次见面的心动瞬间..."
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              autoFocus
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
              <span style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>底框样式：</span>
              {(['none', 'note', 'tape', 'pill'] as TextBgStyle[]).map((bg) => (
                <button
                  key={bg}
                  type="button"
                  className={textBgDraft === bg ? 'btn-primary' : 'btn-soft'}
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={() => setTextBgDraft(bg)}
                >
                  {bg === 'none' ? '无底框' : bg === 'note' ? '便签底框' : bg === 'tape' ? '荧光底' : '胶囊'}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
              <button className="btn-soft" onClick={() => setShowTextModal(false)}>
                取消
              </button>
              <button className="btn-primary" onClick={handleConfirmText}>
                确定放到画布
              </button>
            </div>
          </div>
        </div>
      )}

      <Lightbox src={lightbox?.url || null} caption={lightbox?.caption} onClose={() => setLightbox(null)} />
    </div>
  );
};
