import React, { useState } from 'react';
import { Check, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { PartnerProfile, PartnerRole, WishItem } from '../../shared/types.js';
import { api } from '../lib/api.js';

interface WishlistTabProps {
  myRole: PartnerRole;
  partners: { him: PartnerProfile; her: PartnerProfile };
  wishes: WishItem[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export const WishlistTab: React.FC<WishlistTabProps> = ({
  myRole,
  partners,
  wishes,
  onRefresh,
  onToast
}) => {
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);
  const [burstId, setBurstId] = useState<string | null>(null);

  const total = wishes.length;
  const doneCount = wishes.filter((w) => w.isDone).length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  const pendingWishes = wishes.filter((w) => !w.isDone);
  const doneWishes = wishes.filter((w) => w.isDone);

  const handleAdd = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const title = draft.trim();
    if (!title) return;
    setAdding(true);
    try {
      await api.createWish(title, myRole);
      setDraft('');
      await onRefresh();
      onToast('小心愿已写进清单 ✨');
    } catch {
      onToast('添加失败，请重试');
    } finally {
      setAdding(false);
    }
  };

  const handleToggle = async (wish: WishItem) => {
    try {
      const willBeDone = !wish.isDone;
      if (willBeDone) {
        setBurstId(wish.id);
        window.setTimeout(() => setBurstId((cur) => (cur === wish.id ? null : cur)), 1100);
      }
      await api.toggleWish(wish.id);
      await onRefresh();
      if (willBeDone) onToast('又一起实现了一个小心愿 🎉');
    } catch {
      onToast('更新状态失败');
    }
  };

  const handleDelete = async (wish: WishItem) => {
    if (!window.confirm(`确定移除心愿「${wish.title}」吗？`)) return;
    try {
      await api.deleteWish(wish.id);
      await onRefresh();
    } catch {
      onToast('删除失败');
    }
  };

  const renderWishRow = (w: WishItem) => (
    <div
      key={w.id}
      className={`wish-row ${w.isDone ? 'is-done' : ''}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '12px 4px',
        borderBottom: '1px dashed rgba(154, 127, 107, 0.22)',
        position: 'relative'
      }}
    >
      {burstId === w.id && (
        <span className="heart-burst" aria-hidden="true">
          ✨❤️
        </span>
      )}

      <button
        type="button"
        onClick={() => handleToggle(w)}
        className={`wish-check ${w.isDone ? 'checked' : ''}`}
        aria-label={w.isDone ? '取消完成' : '标记完成'}
      >
        {w.isDone && <Check size={14} strokeWidth={3} />}
      </button>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          className="wish-title"
          style={{
            fontSize: 15,
            fontWeight: w.isDone ? 500 : 600,
            color: w.isDone ? 'var(--ink-muted)' : 'var(--ink-primary)',
            textDecoration: w.isDone ? 'line-through' : 'none',
            wordBreak: 'break-word'
          }}
        >
          {w.title}
        </div>
        <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
          {partners[w.createdBy].nickname} 写下
          {w.isDone && w.doneDate ? ` · 已于 ${w.doneDate} 实现 ✨` : ''}
        </div>
      </div>

      <button
        type="button"
        onClick={() => handleDelete(w)}
        style={{ color: 'var(--ink-muted)', padding: 6, flexShrink: 0 }}
        title="删除心愿"
      >
        <Trash2 size={14} />
      </button>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Progress & Composer Card */}
      <div className="paper-card washi-tape">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <div style={{ fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={16} color="var(--accent-peach)" />
            我们的心愿单
          </div>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-peach)' }}>
            已实现 {doneCount} / {total}
          </span>
        </div>

        {/* Smooth progress bar */}
        <div
          style={{
            height: 7,
            borderRadius: 999,
            background: '#F2E7D8',
            overflow: 'hidden',
            marginBottom: 14
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${pct}%`,
              borderRadius: 999,
              background: 'linear-gradient(90deg, #E9B872 0%, #E07A5F 100%)',
              transition: 'width 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)'
            }}
          />
        </div>

        <form onSubmit={handleAdd} style={{ display: 'flex', gap: 8 }}>
          <input
            className="input-warm"
            placeholder="写下想一起做的一件小事..."
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={80}
          />
          <button
            type="submit"
            className="btn-primary"
            disabled={adding || !draft.trim()}
            style={{ flexShrink: 0, padding: '10px 16px' }}
          >
            <Plus size={16} />
            添加
          </button>
        </form>
      </div>

      {/* Simple lined paper wish list */}
      <div className="paper-card paper-theme-lined" style={{ padding: '12px 18px 16px' }}>
        {total === 0 ? (
          <div style={{ textAlign: 'center', padding: '28px 12px', color: 'var(--ink-secondary)', fontSize: 14 }}>
            还没有写下心愿呢～<br />
            <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              比如“一起看一场海边日落”或“去对方城市吃最爱的小店”
            </span>
          </div>
        ) : (
          <>
            {pendingWishes.length > 0 && (
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 4 }}>
                  待实现（{pendingWishes.length}）
                </div>
                {pendingWishes.map(renderWishRow)}
              </div>
            )}

            {doneWishes.length > 0 && (
              <div style={{ marginTop: pendingWishes.length > 0 ? 16 : 0 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#5E8C75', marginBottom: 4 }}>
                  已实现的美好（{doneWishes.length}）
                </div>
                {doneWishes.map(renderWishRow)}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
