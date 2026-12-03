import React, { useRef, useState } from 'react';
import { Bell, Download, KeyRound, LogOut, Save, UserCheck, X } from 'lucide-react';
import type { CoupleSettings, PartnerProfile, PartnerRole } from '../../shared/types.js';
import { api, clearAuthSession, setStoredPasscode, setStoredRole } from '../lib/api.js';
import { processImageFile } from '../lib/mediaUtils.js';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  myRole: PartnerRole;
  settings: CoupleSettings;
  partners: { him: PartnerProfile; her: PartnerProfile };
  onSaved: () => Promise<void>;
  onSwitchRole: (role: PartnerRole) => void;
  onLogout: () => void;
  onToast: (msg: string) => void;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  onClose,
  myRole,
  settings,
  partners,
  onSaved,
  onSwitchRole,
  onLogout,
  onToast
}) => {
  const isLocalDev =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  const [houseName, setHouseName] = useState(settings.houseName);
  const [anniversaryDate, setAnniversaryDate] = useState(settings.anniversaryDate);
  const [nextMeetDate, setNextMeetDate] = useState(settings.nextMeetDate || '');
  const [lastMeetDate, setLastMeetDate] = useState(settings.lastMeetDate || '');
  const [myNickname, setMyNickname] = useState(partners[myRole].nickname);
  const [newPasscode, setNewPasscode] = useState('');
  const [saving, setSaving] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateSettings({
        houseName: houseName.trim() || 'Sweet',
        anniversaryDate,
        nextMeetDate: nextMeetDate || null,
        lastMeetDate: lastMeetDate || null,
        newPasscode: newPasscode.trim() || undefined
      });
      if (newPasscode.trim()) {
        setStoredPasscode(newPasscode.trim());
      }
      if (myNickname.trim() && myNickname.trim() !== partners[myRole].nickname) {
        await api.updatePartner(myRole, { nickname: myNickname.trim() });
      }
      await onSaved();
      onToast('小屋设置已保存 ✨');
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await processImageFile(file);
      const rec = await api.uploadMedia({
        file: processed.thumbBlob,
        filename: 'avatar.jpg',
        kind: 'image',
        uploaderRole: myRole
      });
      await api.updatePartner(myRole, { avatarUrl: rec.url });
      await onSaved();
      onToast('头像已更新');
    } catch {
      onToast('头像上传失败');
    }
  };

  const handleEnablePush = async () => {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) {
      onToast('当前浏览器不支持推送通知（iPhone 需先添加到主屏幕后再点开）');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        onToast('未授予通知权限');
        return;
      }
      if (!settings.vapidPublicKey) {
        onToast('当前服务端暂未启用 Web Push 密钥');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const existingSub = await reg.pushManager.getSubscription();
      if (existingSub) {
        try {
          await existingSub.unsubscribe();
        } catch {
          // ignore
        }
      }
      const keyBytes = urlBase64ToUint8Array(settings.vapidPublicKey);
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes.buffer as ArrayBuffer
      });
      await api.subscribePush(myRole, sub.toJSON());
      await api.testPush(myRole);
      onToast('提醒已开启，已发送一条测试通知 🔔');
    } catch {
      onToast('开启通知失败，请确认使用 HTTPS 或已添加到桌面');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h3 style={{ margin: 0, fontSize: 18 }}>小屋设置与备份</h3>
          <button className="icon-btn" onClick={onClose} style={{ width: 32, height: 32 }}>
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12, color: 'var(--ink-secondary)', display: 'block', marginBottom: 4 }}>
              小屋名称
            </label>
            <input className="input-warm" value={houseName} onChange={(e) => setHouseName(e.target.value)} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'end' }}>
            <div>
              <label style={{ fontSize: 12, color: 'var(--ink-secondary)', display: 'block', marginBottom: 4 }}>
                我的昵称（当前身份：{myRole === 'him' ? '男生' : '女生'}）
              </label>
              <input className="input-warm" value={myNickname} onChange={(e) => setMyNickname(e.target.value)} />
            </div>
            <input ref={avatarInputRef} type="file" accept="image/*" hidden onChange={handleAvatarChange} />
            <button className="btn-soft" onClick={() => avatarInputRef.current?.click()} style={{ height: 42 }}>
              换头像
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, color: 'var(--ink-secondary)', display: 'block', marginBottom: 4 }}>
                在一起纪念日
              </label>
              <input
                type="date"
                className="input-warm"
                value={anniversaryDate}
                onChange={(e) => setAnniversaryDate(e.target.value)}
              />
            </div>
            <div>
              <label style={{ fontSize: 12, color: 'var(--ink-secondary)', display: 'block', marginBottom: 4 }}>
                下次约定见面日（可清空）
              </label>
              <input
                type="date"
                className="input-warm"
                value={nextMeetDate}
                onChange={(e) => setNextMeetDate(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12, color: 'var(--ink-secondary)', display: 'block', marginBottom: 4 }}>
              上次见面日期（未设下次见面时用于计算“距离上次见面 X 天”）
            </label>
            <input
              type="date"
              className="input-warm"
              value={lastMeetDate}
              onChange={(e) => setLastMeetDate(e.target.value)}
            />
          </div>

          <div>
            <label style={{ fontSize: 12, color: 'var(--ink-secondary)', display: 'block', marginBottom: 4 }}>
              修改恋爱暗号（留空则保持不变）
            </label>
            <div style={{ position: 'relative' }}>
              <KeyRound
                size={15}
                style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-muted)' }}
              />
              <input
                className="input-warm"
                type="password"
                placeholder="输入新暗号"
                value={newPasscode}
                onChange={(e) => setNewPasscode(e.target.value)}
                style={{ paddingLeft: 36 }}
              />
            </div>
          </div>

          <button className="btn-primary" onClick={handleSave} disabled={saving} style={{ marginTop: 4 }}>
            <Save size={15} />
            {saving ? '保存中...' : '保存设置'}
          </button>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 6 }}>
            <button className="btn-soft" onClick={handleEnablePush} style={{ fontSize: 13 }}>
              <Bell size={14} />
              开启手机提醒
            </button>
            <button
              className="btn-soft"
              style={{ fontSize: 13 }}
              onClick={async () => {
                try {
                  await api.downloadBackup();
                  onToast('备份 ZIP 已开始下载');
                } catch {
                  onToast('备份导出失败');
                }
              }}
            >
              <Download size={14} />
              一键打包备份
            </button>
          </div>

          {isLocalDev && (
            <button
              className="btn-soft"
              style={{ fontSize: 13, justifyContent: 'center' }}
              onClick={() => {
                const next: PartnerRole = myRole === 'him' ? 'her' : 'him';
                setStoredRole(next);
                onSwitchRole(next);
                onToast(`已切换为 ${partners[next].nickname} 的视角`);
              }}
            >
              <UserCheck size={14} />
              切换当前设备身份（仅本地测试可见）
            </button>
          )}

          <button
            type="button"
            style={{
              marginTop: 4,
              padding: '8px',
              fontSize: 12,
              color: 'var(--ink-muted)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5
            }}
            onClick={() => {
              if (window.confirm('退出后需要重新输入恋爱暗号并认领身份，确定退出吗？')) {
                clearAuthSession();
                onClose();
                onLogout();
              }
            }}
          >
            <LogOut size={13} />
            退出小屋（重新输入暗号）
          </button>
        </div>
      </div>
    </div>
  );
};
