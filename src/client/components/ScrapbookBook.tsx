import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ImagePlus,
  Layers,
  Maximize2,
  Plus,
  Sparkles,
  Sticker,
  Trash2,
  Type,
  Undo2,
  X
} from 'lucide-react';
import type {
  CanvasItem,
  Meetup,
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

interface HistorySnapshot {
  pages: ScrapbookPage[];
  currentIdx: number;
}

const TEXT_COLORS = ['#3D322C', '#E07A5F', '#5E7C6D', '#B06A4B', '#4B6382', '#FFFFFF'];

function makeClientId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function clonePages(pages: ScrapbookPage[]): ScrapbookPage[] {
  return JSON.parse(JSON.stringify(pages)) as ScrapbookPage[];
}

export const ScrapbookBook: React.FC<ScrapbookBookProps> = ({
  meetup,
  myRole,
  onBack,
  onEditingChange,
  onToast
}) => {
  const [pages, setPages] = useState<ScrapbookPage[]>([]);
  const [baseUpdatedAt, setBaseUpdatedAt] = useState<number>(0);
  const [partnerEditingRole, setPartnerEditingRole] = useState<PartnerRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [editing, setEditing] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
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
  const [undoStack, setUndoStack] = useState<HistorySnapshot[]>([]);
  const [conflictState, setConflictState] = useState<{
    latestPages: ScrapbookPage[];
    bookUpdatedAt: number;
  } | null>(null);

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const fullScrollerRef = useRef<HTMLDivElement | null>(null);
  const restoringScrollRef = useRef(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await api.getScrapbookPages(meetup.id);
        if (!alive) return;
        setBaseUpdatedAt(res.bookUpdatedAt || 0);
        if (res.editingLock && res.editingLock.role !== myRole) {
          setPartnerEditingRole(res.editingLock.role);
        } else {
          setPartnerEditingRole(null);
        }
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
  }, [meetup.id, myRole]);

  // Heartbeat editing lock while in edit mode, release on exit
  useEffect(() => {
    if (!editing) return;
    api.sendScrapbookEditingHeartbeat(meetup.id, myRole, true).catch(() => {});
    const timer = window.setInterval(() => {
      api.sendScrapbookEditingHeartbeat(meetup.id, myRole, true).catch(() => {});
    }, 25_000);
    return () => {
      window.clearInterval(timer);
      api.sendScrapbookEditingHeartbeat(meetup.id, myRole, false).catch(() => {});
    };
  }, [editing, meetup.id, myRole]);

  const toggleEditing = (next: boolean) => {
    setEditing(next);
    setSelectedId(null);
    if (!next) {
      setUndoStack([]);
      setShowStickerPicker(false);
      setShowPaperPicker(false);
    }
    onEditingChange(next);
  };

  // Restore horizontal scroll position to currentIdx whenever returning to reading mode or entering fullscreen
  useEffect(() => {
    if (editing || loading) return;
    const el = fullScreen ? fullScrollerRef.current : scrollerRef.current;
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
  }, [editing, loading, fullScreen, pages.length]);

  const pushUndoSnapshot = () => {
    setUndoStack((prev) => [...prev.slice(-29), { pages: clonePages(pages), currentIdx }]);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setPages(last.pages);
    setCurrentIdx(Math.max(0, Math.min(last.currentIdx, last.pages.length - 1)));
    setSelectedId(null);
    onToast('已撤销上一步 ↩️');
  };

  const currentPage = pages[currentIdx];

  const updateCurrentPage = (updater: (page: ScrapbookPage) => ScrapbookPage, recordUndo = false) => {
    if (recordUndo) pushUndoSnapshot();
    setPages((prev) => prev.map((p, idx) => (idx === currentIdx ? updater(p) : p)));
  };

  const selectedItem = currentPage?.items.find((it) => it.id === selectedId) ?? null;

  const updateSelectedItem = (patch: Partial<CanvasItem>, recordUndo = true) => {
    if (!selectedId) return;
    updateCurrentPage(
      (p) => ({
        ...p,
        items: p.items.map((it) => (it.id === selectedId ? ({ ...it, ...patch } as CanvasItem) : it))
      }),
      recordUndo
    );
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
        myRole,
        baseUpdatedAt,
        false
      );
      if (!res.ok && res.conflict) {
        setConflictState({ latestPages: res.latestPages, bookUpdatedAt: res.bookUpdatedAt });
        return;
      }
      if (res.ok) {
        setPages(res.pages);
        setBaseUpdatedAt(res.bookUpdatedAt);
        setPartnerEditingRole(null);
        toggleEditing(false);
        onToast('手账排版已保存 ✨');
      }
    } catch {
      onToast('保存失败，请检查网络');
    } finally {
      setSaving(false);
    }
  };

  // Merge conflict safely by appending current edited page after partner's latest pages
  const handleMergeAppendConflict = async () => {
    if (!conflictState || !currentPage) return;
    setSaving(true);
    try {
      const appendedPage: ScrapbookPage = {
        ...clonePages([currentPage])[0],
        id: makeClientId('pg'),
        pageIndex: conflictState.latestPages.length
      };
      const merged = [...conflictState.latestPages, appendedPage];
      const res = await api.saveScrapbookPages(
        meetup.id,
        merged.map((p, idx) => ({
          id: p.id,
          pageIndex: idx,
          paperTheme: p.paperTheme,
          items: p.items,
          version: p.version
        })),
        myRole,
        conflictState.bookUpdatedAt,
        true
      );
      if (res.ok) {
        setPages(res.pages);
        setBaseUpdatedAt(res.bookUpdatedAt);
        setCurrentIdx(res.pages.length - 1);
        setConflictState(null);
        toggleEditing(false);
        onToast('已保留双方内容，你的本页已合并为新页 ✨');
      }
    } catch {
      onToast('合并保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadPartnerLatest = () => {
    if (!conflictState) return;
    setPages(conflictState.latestPages);
    setBaseUpdatedAt(conflictState.bookUpdatedAt);
    setCurrentIdx(Math.min(currentIdx, Math.max(0, conflictState.latestPages.length - 1)));
    setConflictState(null);
    toggleEditing(false);
    onToast('已同步为对方最新版本');
  };

  const handleAddPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length || !currentPage) return;
    setUploading(true);
    try {
      pushUndoSnapshot();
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
      updateCurrentPage((p) => ({ ...p, items: [...p.items, ...newItems] }), false);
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
    updateCurrentPage((p) => ({ ...p, items: [...p.items, item] }), true);
    setSelectedId(item.id);
    setShowStickerPicker(false);
  };

  const handleConfirmText = () => {
    if (!currentPage || !textDraft.trim()) {
      setShowTextModal(false);
      return;
    }
    if (editingTextId) {
      updateCurrentPage(
        (p) => ({
          ...p,
          items: p.items.map((it) =>
            it.id === editingTextId && it.type === 'text' ? { ...it, text: textDraft, bgStyle: textBgDraft } : it
          )
        }),
        true
      );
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
      updateCurrentPage((p) => ({ ...p, items: [...p.items, item] }), true);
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
    updateCurrentPage((p) => ({ ...p, items: updated }), true);
    onToast('已为你排好拍立得版式 ✨');
  };

  const handleAddPage = () => {
    pushUndoSnapshot();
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

  const handleMovePage = (delta: -1 | 1) => {
    const targetIdx = currentIdx + delta;
    if (targetIdx < 0 || targetIdx >= pages.length) return;
    pushUndoSnapshot();
    const next = [...pages];
    const [moved] = next.splice(currentIdx, 1);
    next.splice(targetIdx, 0, moved);
    setPages(next.map((p, idx) => ({ ...p, pageIndex: idx })));
    setCurrentIdx(targetIdx);
    onToast(delta < 0 ? `已将本页前移至第 ${targetIdx + 1} 页` : `已将本页后移至第 ${targetIdx + 1} 页`);
  };

  const handleDeletePage = () => {
    if (pages.length <= 1) {
      onToast('至少保留一页手账哦');
      return;
    }
    if (!window.confirm(`确定删除第 ${currentIdx + 1} 页吗？`)) return;
    pushUndoSnapshot();
    const next = pages.filter((_, idx) => idx !== currentIdx);
    setPages(next);
    setCurrentIdx(Math.max(0, currentIdx - 1));
    setSelectedId(null);
  };

  const scrollToPage = (idx: number, container?: HTMLDivElement | null) => {
    const safeIdx = Math.max(0, Math.min(idx, pages.length - 1));
    setCurrentIdx(safeIdx);
    const el = container ?? (fullScreen ? fullScrollerRef.current : scrollerRef.current);
    if (el) {
      const slot = el.children[safeIdx] as HTMLElement | undefined;
      if (slot) {
        el.scrollTo({ left: slot.offsetLeft - el.offsetLeft, behavior: 'smooth' });
      }
    }
  };

  const handleScrollerScroll = (el: HTMLDivElement) => {
    if (restoringScrollRef.current) return;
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
  };

  if (loading) {
    return <div className="paper-card" style={{ textAlign: 'center', padding: 40 }}>正在翻开手账...</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Partner Editing Notice */}
      {partnerEditingRole && !editing && (
        <div
          style={{
            background: '#FFF4DE',
            border: '1px solid #E9B872',
            borderRadius: 14,
            padding: '8px 12px',
            fontSize: 12,
            color: '#8A5A2B',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}
        >
          <AlertTriangle size={14} />
          对方刚才正在布置这本手账，建议稍等对方保存后再编辑哦
        </div>
      )}

      {/* Top Book Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <button className="btn-soft" onClick={onBack} style={{ padding: '7px 11px', fontSize: 13 }}>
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
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button
              className="icon-btn"
              onClick={() => setFullScreen(true)}
              style={{ width: 34, height: 34 }}
              title="全屏看手账"
            >
              <Maximize2 size={15} />
            </button>
            <button className="btn-primary" onClick={() => toggleEditing(true)} style={{ padding: '7px 12px', fontSize: 13 }}>
              <Edit3 size={14} />
              布置本页
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button
              className="btn-soft"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              style={{ padding: '7px 10px', fontSize: 12, opacity: undoStack.length === 0 ? 0.45 : 1 }}
              title="撤销上一步"
            >
              <Undo2 size={14} />
              撤销
            </button>
            <button className="btn-primary" onClick={handleSaveBook} disabled={saving} style={{ padding: '7px 13px', fontSize: 13 }}>
              <Check size={14} />
              {saving ? '保存中' : '保存'}
            </button>
          </div>
        )}
      </div>

      {/* Book Canvas Area */}
      {!editing ? (
        <>
          <div
            ref={scrollerRef}
            className="scrapbook-scroller"
            onScroll={(e) => handleScrollerScroll(e.currentTarget)}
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
              onBeforeMutate={pushUndoSnapshot}
              onChangeItems={(nextItems) => updateCurrentPage((p) => ({ ...p, items: nextItems }), false)}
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
                      updateCurrentPage(
                        (p) => ({
                          ...p,
                          items: p.items.filter((it) => it.id !== selectedItem.id)
                        }),
                        true
                      );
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
                      onChange={(e) => updateSelectedItem({ caption: e.target.value }, false)}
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

          {/* Page Switcher & Reorder Bar in Edit Mode */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, width: '100%' }}>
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
            {pages.length > 1 && (
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="btn-soft"
                  style={{ padding: '5px 12px', fontSize: 12, opacity: currentIdx === 0 ? 0.45 : 1 }}
                  disabled={currentIdx === 0}
                  onClick={() => handleMovePage(-1)}
                >
                  <ChevronLeft size={14} /> 前移一页
                </button>
                <button
                  className="btn-soft"
                  style={{ padding: '5px 12px', fontSize: 12, opacity: currentIdx === pages.length - 1 ? 0.45 : 1 }}
                  disabled={currentIdx === pages.length - 1}
                  onClick={() => handleMovePage(1)}
                >
                  后移一页 <ChevronRight size={14} />
                </button>
              </div>
            )}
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
                    updateCurrentPage((p) => ({ ...p, paperTheme: t.id }), true);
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

      {/* Fullscreen Immersive Scrapbook Reader */}
      {fullScreen && !editing && (
        <div
          className="lightbox-overlay"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(26, 20, 17, 0.94)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            zIndex: 120,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            paddingTop: 'calc(14px + env(safe-area-inset-top, 0px))',
            paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px' }}>
            <div style={{ color: '#FAF5EC', fontSize: 14, fontWeight: 700 }}>
              {meetup.title} · 第 {currentIdx + 1} / {pages.length} 页
            </div>
            <button
              onClick={() => setFullScreen(false)}
              className="icon-btn"
              style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', border: 'none' }}
              title="退出全屏"
            >
              <X size={18} />
            </button>
          </div>

          <div
            ref={fullScrollerRef}
            className="scrapbook-scroller"
            style={{ padding: '6px 0', alignItems: 'center', flex: 1 }}
            onScroll={(e) => handleScrollerScroll(e.currentTarget)}
          >
            {pages.map((page) => (
              <div key={page.id} className="scrapbook-page-slot" style={{ alignItems: 'center' }}>
                <ScrapbookCanvas
                  paperTheme={page.paperTheme}
                  items={page.items}
                  editing={false}
                  selectedId={null}
                  onSelect={() => {}}
                  onChangeItems={() => {}}
                  onPreviewPhoto={(url, caption) => setLightbox({ url, caption })}
                  fullScreen={true}
                />
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
            <button
              className="icon-btn"
              disabled={currentIdx === 0}
              onClick={() => scrollToPage(currentIdx - 1, fullScrollerRef.current)}
              style={{
                background: 'rgba(255,255,255,0.15)',
                color: '#fff',
                border: 'none',
                opacity: currentIdx === 0 ? 0.3 : 1
              }}
            >
              <ChevronLeft size={18} />
            </button>
            <div style={{ display: 'flex', gap: 6 }}>
              {pages.map((p, idx) => (
                <button
                  key={p.id}
                  onClick={() => scrollToPage(idx, fullScrollerRef.current)}
                  style={{
                    width: idx === currentIdx ? 20 : 8,
                    height: 8,
                    borderRadius: 999,
                    background: idx === currentIdx ? '#E07A5F' : 'rgba(255,255,255,0.35)',
                    transition: 'all 0.2s ease'
                  }}
                />
              ))}
            </div>
            <button
              className="icon-btn"
              disabled={currentIdx === pages.length - 1}
              onClick={() => scrollToPage(currentIdx + 1, fullScrollerRef.current)}
              style={{
                background: 'rgba(255,255,255,0.15)',
                color: '#fff',
                border: 'none',
                opacity: currentIdx === pages.length - 1 ? 0.3 : 1
              }}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      )}

      {/* Conflict Resolution Modal (Prevent Overwriting Partner's Work) */}
      {conflictState && (
        <div className="modal-backdrop">
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px', fontSize: 17, display: 'flex', alignItems: 'center', gap: 6, color: '#9E4B2E' }}>
              <AlertTriangle size={18} />
              对方刚刚更新了这本手账
            </h3>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
              为防止覆盖对方刚刚保存的排版，系统已暂停直接覆盖。你可以选择把你正在布置的这一页<b>追加为新的一页</b>合并保存，两边的心血都能完整留下！
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button className="btn-primary" disabled={saving} onClick={handleMergeAppendConflict}>
                ✨ 合并保存（把我的这一页追加在后面，零丢失）
              </button>
              <button className="btn-soft" disabled={saving} onClick={handleLoadPartnerLatest}>
                拉取对方最新版本（放弃我本次未保存的改动）
              </button>
              <button className="btn-soft" disabled={saving} onClick={() => setConflictState(null)}>
                先留在本页继续看
              </button>
            </div>
          </div>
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
