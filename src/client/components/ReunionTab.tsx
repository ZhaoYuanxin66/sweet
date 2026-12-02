import React, { useState } from 'react';
import { BookOpen, Calendar, Edit2, MapPin, Plus, Trash2 } from 'lucide-react';
import type { Meetup, PartnerRole } from '../../shared/types.js';
import { api } from '../lib/api.js';
import { todayYmd } from '../lib/geoWeather.js';
import { ScrapbookBook } from './ScrapbookBook.js';

interface ReunionTabProps {
  myRole: PartnerRole;
  meetups: Meetup[];
  onRefresh: () => Promise<void>;
  onEditingChange: (editing: boolean) => void;
  onToast: (msg: string) => void;
}

export const ReunionTab: React.FC<ReunionTabProps> = ({
  myRole,
  meetups,
  onRefresh,
  onEditingChange,
  onToast
}) => {
  const [activeMeetup, setActiveMeetup] = useState<Meetup | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMeetup, setEditingMeetup] = useState<Meetup | null>(null);
  const [title, setTitle] = useState('');
  const [meetDate, setMeetDate] = useState(todayYmd());
  const [city, setCity] = useState('');
  const [summary, setSummary] = useState('');
  const [saving, setSaving] = useState(false);

  if (activeMeetup) {
    return (
      <ScrapbookBook
        meetup={activeMeetup}
        myRole={myRole}
        onBack={() => {
          setActiveMeetup(null);
          onEditingChange(false);
          onRefresh();
        }}
        onEditingChange={onEditingChange}
        onToast={onToast}
      />
    );
  }

  const openCreate = () => {
    setEditingMeetup(null);
    setTitle('');
    setMeetDate(todayYmd());
    setCity('');
    setSummary('');
    setModalOpen(true);
  };

  const openEdit = (m: Meetup, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingMeetup(m);
    setTitle(m.title);
    setMeetDate(m.meetDate);
    setCity(m.city || '');
    setSummary(m.summary || '');
    setModalOpen(true);
  };

  const handleSaveMeetup = async () => {
    if (!title.trim()) {
      onToast('给这次见面起个名字吧');
      return;
    }
    setSaving(true);
    try {
      if (editingMeetup) {
        await api.updateMeetup(editingMeetup.id, {
          title: title.trim(),
          meetDate,
          city: city.trim() || null,
          summary: summary.trim() || null
        });
        onToast('见面信息已更新');
      } else {
        const res = await api.createMeetup({
          title: title.trim(),
          meetDate,
          city: city.trim() || null,
          summary: summary.trim() || null
        });
        onToast('新见面手账本已建好 ✨');
        setActiveMeetup(res.meetup);
      }
      setModalOpen(false);
      await onRefresh();
    } catch {
      onToast('保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="paper-card washi-tape" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700 }}>每次重逢纪念册</div>
          <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 2 }}>
            每次奔赴都值得做成一本专属画册，共 {meetups.length} 次重逢
          </div>
        </div>
        <button className="btn-primary" onClick={openCreate} style={{ flexShrink: 0 }}>
          <Plus size={15} />
          新建见面
        </button>
      </div>

      {meetups.map((m) => (
        <div
          key={m.id}
          className="paper-card"
          onClick={() => setActiveMeetup(m)}
          style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: 999,
                  background: 'var(--accent-sage-soft)',
                  color: '#3E6E58'
                }}
              >
                第 {m.meetNumber} 次见面
              </span>
              <span style={{ fontSize: 12, color: 'var(--ink-muted)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <Calendar size={11} /> {m.meetDate}
              </span>
              {m.city && (
                <span style={{ fontSize: 12, color: 'var(--ink-muted)', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                  <MapPin size={11} /> {m.city}
                </span>
              )}
            </div>

            <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 4 }}>{m.title}</div>
            {m.summary && (
              <div style={{ fontSize: 13, color: 'var(--ink-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {m.summary}
              </div>
            )}
            <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
              <BookOpen size={12} /> 共 {m.pageCount || 1} 页手账 · 点此翻开
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <button
              className="icon-btn"
              style={{ width: 32, height: 32 }}
              onClick={(e) => openEdit(m, e)}
              title="编辑信息"
            >
              <Edit2 size={13} />
            </button>
            <button
              className="icon-btn"
              style={{ width: 32, height: 32, color: '#C84B31' }}
              onClick={async (e) => {
                e.stopPropagation();
                if (window.confirm(`确定删除「${m.title}」整本手账吗？`)) {
                  await api.deleteMeetup(m.id);
                  await onRefresh();
                  onToast('已删除该次见面手账');
                }
              }}
              title="删除"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>
      ))}

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 14px', fontSize: 18 }}>{editingMeetup ? '编辑见面信息' : '记录一次新重逢'}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input
                className="input-warm"
                placeholder="给这次见面起个标题（如：南京周末看梧桐）"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <input
                  type="date"
                  className="input-warm"
                  value={meetDate}
                  onChange={(e) => setMeetDate(e.target.value)}
                />
                <input
                  className="input-warm"
                  placeholder="相聚城市"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
              </div>
              <textarea
                className="input-warm"
                rows={2}
                placeholder="一句话小简介（选填）"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button className="btn-soft" onClick={() => setModalOpen(false)}>
                  取消
                </button>
                <button className="btn-primary" onClick={handleSaveMeetup} disabled={saving}>
                  {saving ? '创建中...' : editingMeetup ? '保存修改' : '新建并翻开手账'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
