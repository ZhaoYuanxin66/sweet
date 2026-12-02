import React, { useState } from 'react';
import { Heart, Lock, Sparkles } from 'lucide-react';
import type { PartnerProfile, PartnerRole } from '../../shared/types.js';
import { api, setStoredPasscode, setStoredRole } from '../lib/api.js';

interface AuthGateProps {
  mode: 'passcode' | 'pick_role';
  partners?: { him: PartnerProfile; her: PartnerProfile };
  onUnlocked: (passcode: string) => void;
  onPickedRole: (role: PartnerRole) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({ mode, partners, onUnlocked, onPickedRole }) => {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    setError('');
    try {
      await api.verifyPasscode(code.trim());
      setStoredPasscode(code.trim());
      onUnlocked(code.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : '暗号不对哦');
    } finally {
      setLoading(false);
    }
  };

  if (mode === 'pick_role' && partners) {
    return (
      <div className="app-shell" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="paper-card washi-tape" style={{ width: '100%', textAlign: 'center', padding: '28px 20px' }}>
          <div style={{ fontSize: 32, marginBottom: 6 }}>🏡</div>
          <h2 style={{ margin: '0 0 8px', fontSize: 21 }}>欢迎回家，今天你是？</h2>
          <p style={{ margin: '0 0 22px', color: 'var(--ink-secondary)', fontSize: 14 }}>
            点选你的身份头像，本台手机以后就会记住你啦
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            {(['him', 'her'] as PartnerRole[]).map((role) => {
              const p = partners[role];
              return (
                <button
                  key={role}
                  onClick={() => {
                    setStoredRole(role);
                    onPickedRole(role);
                  }}
                  style={{
                    background: role === 'him' ? '#F3F7FA' : '#FDF2EE',
                    border: '1.5px solid var(--border-warm)',
                    borderRadius: 20,
                    padding: '20px 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 10
                  }}
                >
                  <div
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: '50%',
                      background: role === 'him' ? '#DDEAF6' : '#FADAD1',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 28,
                      overflow: 'hidden'
                    }}
                  >
                    {p.avatarUrl ? (
                      <img src={p.avatarUrl} alt={p.nickname} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : role === 'him' ? (
                      '👦🏻'
                    ) : (
                      '👧🏻'
                    )}
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>我是 {p.nickname}</div>
                  <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                    {role === 'him' ? '男生视角' : '女生视角'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <form
        onSubmit={handleSubmit}
        className="paper-card washi-tape"
        style={{ width: '100%', textAlign: 'center', padding: '32px 22px' }}
      >
        <div
          style={{
            width: 58,
            height: 58,
            borderRadius: '50%',
            background: 'var(--accent-peach-soft)',
            color: 'var(--accent-peach)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 14
          }}
        >
          <Heart size={28} fill="currentColor" />
        </div>
        <h1 style={{ margin: '0 0 6px', fontSize: 22 }}>Sweet 专属小屋</h1>
        <p style={{ margin: '0 0 20px', color: 'var(--ink-secondary)', fontSize: 14 }}>
          输入你们约定的恋爱暗号，推开这扇门
        </p>

        <div style={{ position: 'relative', marginBottom: 12 }}>
          <Lock
            size={16}
            style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-muted)' }}
          />
          <input
            className="input-warm"
            type="password"
            placeholder="输入恋爱暗号（初始默认 520）"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            style={{ paddingLeft: 40, textAlign: 'center', letterSpacing: 2 }}
            autoFocus
          />
        </div>

        {error && (
          <div style={{ color: '#C84B31', fontSize: 13, marginBottom: 12, fontWeight: 500 }}>{error}</div>
        )}

        <button className="btn-primary" type="submit" disabled={loading} style={{ width: '100%', padding: '12px 18px' }}>
          <Sparkles size={16} />
          {loading ? '正在开门...' : '推门进去'}
        </button>
      </form>
    </div>
  );
};
