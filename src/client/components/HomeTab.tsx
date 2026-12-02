import React, { useState } from 'react';
import { Calendar, Heart, MapPin, Navigation, RefreshCw, Sparkles } from 'lucide-react';
import type { CoupleSettings, Meetup, PartnerProfile, PartnerRole, PokeRecord } from '../../shared/types.js';
import { formatDaysBetween, todayYmd } from '../lib/geoWeather.js';

interface HomeTabProps {
  myRole: PartnerRole;
  settings: CoupleSettings;
  partners: { him: PartnerProfile; her: PartnerProfile };
  meetups: Meetup[];
  recentPokes: PokeRecord[];
  distanceKm: number | null;
  isReunited: boolean;
  locating: boolean;
  onRefreshLocation: () => void;
  onUpdateStatus: (emoji: string, text: string) => Promise<void>;
  onUpdateManualCity: (city: string) => Promise<void>;
  onPoke: (msg: string) => Promise<void>;
  onOpenDateQuickEdit: () => void;
}

const STATUS_PRESETS = [
  { emoji: '💭', text: '在想你' },
  { emoji: '📚', text: '认真学习中' },
  { emoji: '💻', text: '忙碌搬砖中' },
  { emoji: '🍚', text: '干饭时刻' },
  { emoji: '🚶', text: '出门散步' },
  { emoji: '🌙', text: '准备睡觉啦' }
];

export const HomeTab: React.FC<HomeTabProps> = ({
  myRole,
  settings,
  partners,
  meetups,
  recentPokes,
  distanceKm,
  isReunited,
  locating,
  onRefreshLocation,
  onUpdateStatus,
  onUpdateManualCity,
  onPoke,
  onOpenDateQuickEdit
}) => {
  const [editingStatus, setEditingStatus] = useState(false);
  const [customEmoji, setCustomEmoji] = useState(partners[myRole].statusEmoji || '☀️');
  const [customText, setCustomText] = useState(partners[myRole].statusText || '');
  const [editingCity, setEditingCity] = useState(false);
  const [cityInput, setCityInput] = useState(partners[myRole].city || '');
  const [pokeBusy, setPokeBusy] = useState(false);
  const [pokeBurst, setPokeBurst] = useState(false);

  const today = todayYmd();
  const togetherDays = Math.max(1, formatDaysBetween(settings.anniversaryDate, today) + 1);

  // Countdown rule:
  // If nextMeetDate exists and >= today -> show countdown to next meet
  // Otherwise -> compute max(lastMeetDate, past meetup dates) -> show "距离上次见面 X 天"
  let meetLabel = '距离上次见面';
  let meetValue = '尚未记录';
  let meetSub = '点击卡片设置下次见面日';

  if (settings.nextMeetDate && settings.nextMeetDate >= today) {
    const diff = formatDaysBetween(today, settings.nextMeetDate);
    if (diff === 0) {
      meetLabel = '奔赴重逢日';
      meetValue = '就是今天 ✨';
      meetSub = `约定日期：${settings.nextMeetDate}`;
    } else {
      meetLabel = '距离下次见面还有';
      meetValue = `${diff} 天`;
      meetSub = `约定日期：${settings.nextMeetDate}`;
    }
  } else {
    const pastDates: string[] = [];
    if (settings.lastMeetDate && settings.lastMeetDate <= today) {
      pastDates.push(settings.lastMeetDate);
    }
    for (const m of meetups) {
      const refDate = m.endDate && m.endDate <= today ? m.endDate : m.meetDate;
      if (refDate <= today) pastDates.push(refDate);
    }
    if (pastDates.length > 0) {
      pastDates.sort();
      const latestPast = pastDates[pastDates.length - 1];
      const daysSince = Math.max(0, formatDaysBetween(latestPast, today));
      meetLabel = '距离上次见面';
      meetValue = `${daysSince} 天`;
      meetSub = `上次重逢：${latestPast} · 点此定下次`;
    }
  }

  const otherRole: PartnerRole = myRole === 'him' ? 'her' : 'him';
  const me = partners[myRole];
  const partner = partners[otherRole];

  const handlePokeClick = async () => {
    setPokeBusy(true);
    setPokeBurst(true);
    try {
      await onPoke(`轻轻戳了戳${partner.nickname}，好想你呀 💌`);
    } finally {
      setPokeBusy(false);
      setTimeout(() => setPokeBurst(false), 1200);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Reunited Celebration Banner (< 1 km) */}
      {isReunited && (
        <div
          className="paper-card"
          style={{
            background: 'linear-gradient(135deg, #FFF3D6 0%, #FDE5DC 100%)',
            border: '1.5px solid #E9B872',
            textAlign: 'center',
            padding: '14px 16px'
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 700, color: '#9E4B2E' }}>
            ✨ 终于在同一片天空下 · 奔现重逢中 ✨
          </div>
          <div style={{ fontSize: 12, color: '#7A543E', marginTop: 2 }}>
            GPS 显示你们此刻相距不到 1 公里，好好拥抱吧！
          </div>
        </div>
      )}

      {/* Time & Countdown Card */}
      <div className="paper-card washi-tape" onClick={onOpenDateQuickEdit} style={{ cursor: 'pointer' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1px 1fr', alignItems: 'center', gap: 12 }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginBottom: 4 }}>我们在一起已经</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--accent-peach)', lineHeight: 1.1 }}>
              {togetherDays} <span style={{ fontSize: 14, fontWeight: 600 }}>天</span>
            </div>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 6 }}>
              始于 {settings.anniversaryDate}
            </div>
          </div>

          <div style={{ height: 54, background: 'var(--border-warm)' }} />

          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginBottom: 4 }}>{meetLabel}</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--ink-primary)', lineHeight: 1.15 }}>
              {meetValue}
            </div>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 6, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <Calendar size={11} />
              {meetSub}
            </div>
          </div>
        </div>
      </div>

      {/* Dual City GPS + Weather + Status Card */}
      <div className="paper-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 700 }}>
            <Navigation size={15} color="var(--accent-peach)" />
            双城实时天气与距离
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                fontSize: 12,
                fontWeight: 700,
                padding: '3px 10px',
                borderRadius: 999,
                background: isReunited ? '#FDE5DC' : 'var(--accent-sage-soft)',
                color: isReunited ? 'var(--accent-peach)' : '#3E6E58'
              }}
            >
              {distanceKm !== null ? (isReunited ? '0 km · 同城' : `相隔 ${distanceKm} km`) : '等待双方定位'}
            </span>
            <button
              onClick={onRefreshLocation}
              disabled={locating}
              className="icon-btn"
              style={{ width: 30, height: 30 }}
              title="刷新我的 GPS 与天气"
            >
              <RefreshCw size={13} className={locating ? 'spin' : ''} />
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {[partners.him, partners.her].map((p) => {
            const isMe = p.role === myRole;
            return (
              <div
                key={p.role}
                style={{
                  background: p.role === 'him' ? '#F5F8FB' : '#FDF4F1',
                  borderRadius: 16,
                  padding: '12px',
                  border: isMe ? '1.5px solid rgba(224, 122, 95, 0.35)' : '1px solid var(--border-warm)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: '50%',
                      background: p.role === 'him' ? '#DDEAF6' : '#FADAD1',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 17,
                      overflow: 'hidden',
                      flexShrink: 0
                    }}
                  >
                    {p.avatarUrl ? (
                      <img src={p.avatarUrl} alt={p.nickname} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : p.role === 'him' ? (
                      '👦🏻'
                    ) : (
                      '👧🏻'
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {p.nickname} {isMe && <span style={{ fontSize: 10, color: 'var(--accent-peach)' }}>(我)</span>}
                    </div>
                    <div
                      onClick={() => {
                        if (isMe) {
                          setCityInput(p.city || '');
                          setEditingCity(true);
                        }
                      }}
                      style={{
                        fontSize: 12,
                        color: 'var(--ink-secondary)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 3,
                        cursor: isMe ? 'pointer' : 'default'
                      }}
                      title={isMe ? '点击可手动微调城市名' : undefined}
                    >
                      <MapPin size={11} />
                      <span>{p.city || '未知城市'}</span>
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink-primary)', marginBottom: 6 }}>
                  {p.weatherText || '🌤️ --'}{' '}
                  {p.tempC !== null && p.tempC !== undefined ? `${p.tempC}°C` : ''}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (isMe) {
                      setCustomEmoji(p.statusEmoji || '💭');
                      setCustomText(p.statusText || '');
                      setEditingStatus(true);
                    }
                  }}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    background: 'rgba(255, 255, 255, 0.78)',
                    borderRadius: 10,
                    padding: '6px 8px',
                    fontSize: 12,
                    color: 'var(--ink-secondary)',
                    border: '1px dashed rgba(154, 127, 107, 0.25)',
                    cursor: isMe ? 'pointer' : 'default'
                  }}
                >
                  <span>{p.statusEmoji || '💭'} </span>
                  <span>{p.statusText || '点击设置此刻状态'}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Poke ("想你了 · 戳一戳") Card */}
      <div className="paper-card" style={{ position: 'relative', overflow: 'hidden' }}>
        {pokeBurst && (
          <div
            style={{
              position: 'absolute',
              right: 28,
              top: 16,
              fontSize: 22,
              animation: 'floatHeart 1.1s ease-out forwards',
              pointerEvents: 'none'
            }}
          >
            💌✨
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={16} color="var(--accent-peach)" />
              想你了 · 戳一戳
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 2 }}>
              点一下给 {partner.nickname} 发去一记温柔小提醒
            </div>
          </div>
          <button className="btn-primary" onClick={handlePokeClick} disabled={pokeBusy} style={{ flexShrink: 0 }}>
            <Heart size={15} fill="currentColor" />
            {pokeBusy ? '飞过去中...' : `戳 ${partner.nickname}`}
          </button>
        </div>

        {recentPokes.length > 0 && (
          <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px dashed var(--border-warm)', fontSize: 12, color: 'var(--ink-secondary)' }}>
            最近互动：{partners[recentPokes[0].fromRole].nickname} · {recentPokes[0].message}（
            {new Date(recentPokes[0].createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}）
          </div>
        )}
      </div>

      {/* Edit Status Modal */}
      {editingStatus && (
        <div className="modal-backdrop" onClick={() => setEditingStatus(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 12px', fontSize: 17 }}>更新此刻小状态</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              {STATUS_PRESETS.map((preset) => (
                <button
                  key={preset.text}
                  type="button"
                  className="btn-soft"
                  style={{ fontSize: 13 }}
                  onClick={async () => {
                    await onUpdateStatus(preset.emoji, preset.text);
                    setEditingStatus(false);
                  }}
                >
                  {preset.emoji} {preset.text}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <input
                className="input-warm"
                style={{ width: 64, textAlign: 'center' }}
                value={customEmoji}
                onChange={(e) => setCustomEmoji(e.target.value)}
                maxLength={4}
              />
              <input
                className="input-warm"
                placeholder="或者自己写一句小状态..."
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn-soft" onClick={() => setEditingStatus(false)}>
                取消
              </button>
              <button
                className="btn-primary"
                onClick={async () => {
                  await onUpdateStatus(customEmoji || '☀️', customText.trim() || '在想你');
                  setEditingStatus(false);
                }}
              >
                保存状态
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual City Fine-tune Modal */}
      {editingCity && (
        <div className="modal-backdrop" onClick={() => setEditingCity(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px', fontSize: 17 }}>微调当前城市显示</h3>
            <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--ink-secondary)' }}>
              室内定位不准时可以手动写城市名（距离仍按 GPS 计算）
            </p>
            <input
              className="input-warm"
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
              placeholder="例如：上海市"
              style={{ marginBottom: 14 }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn-soft" onClick={() => setEditingCity(false)}>
                取消
              </button>
              <button
                className="btn-primary"
                onClick={async () => {
                  if (cityInput.trim()) await onUpdateManualCity(cityInput.trim());
                  setEditingCity(false);
                }}
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
