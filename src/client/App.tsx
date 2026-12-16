import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookHeart, Camera, Heart, Home, ListChecks, Settings, Smartphone, X } from 'lucide-react';
import type { BootstrapPayload, PartnerRole, PokeRecord } from '../shared/types.js';
import { AuthGate } from './components/AuthGate.js';
import { DailyTab } from './components/DailyTab.js';
import { HomeTab } from './components/HomeTab.js';
import { InstallGuideModal } from './components/InstallGuideModal.js';
import { ReunionTab } from './components/ReunionTab.js';
import { SettingsDrawer } from './components/SettingsDrawer.js';
import { WishlistTab } from './components/WishlistTab.js';
import { api, getStoredPasscode, getStoredRole } from './lib/api.js';
import { getQuickGpsCoords } from './lib/geoWeather.js';
import { cacheGet, cacheSet } from './lib/localCache.js';

type TabKey = 'home' | 'daily' | 'reunion' | 'wishes';

export default function App() {
  const [passcode, setPasscode] = useState<string>(() => getStoredPasscode());
  const [myRole, setMyRole] = useState<PartnerRole | null>(() => getStoredRole());
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [tab, setTab] = useState<TabKey>('home');
  const [wideStudio, setWideStudio] = useState(false);
  const [locating, setLocating] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [authError, setAuthError] = useState(false);
  const [incomingPoke, setIncomingPoke] = useState<PokeRecord | null>(null);
  const initializedPokeRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }, []);

  const loadBootstrap = useCallback(async (silent = false) => {
    if (!passcode) return;
    // Read local IndexedDB cache immediately for instant first paint
    if (!silent) {
      const cached = await cacheGet<BootstrapPayload>('bootstrap');
      if (cached && !data) {
        setData(cached);
      }
    }
    try {
      const fresh = await api.bootstrap();
      setData(fresh);
      setAuthError(false);
      await cacheSet('bootstrap', fresh);

      // Detect newly arrived poke from partner in real time
      if (myRole && fresh.recentPokes.length > 0) {
        const latest = fresh.recentPokes[0];
        const storageKey = `sweet_last_seen_poke_${myRole}`;
        const lastSeenId = localStorage.getItem(storageKey);

        if (!initializedPokeRef.current) {
          initializedPokeRef.current = true;
          if (!lastSeenId) {
            localStorage.setItem(storageKey, latest.id);
          } else if (latest.id !== lastSeenId && latest.fromRole !== myRole) {
            localStorage.setItem(storageKey, latest.id);
            setIncomingPoke(latest);
            try {
              navigator.vibrate?.([60, 40, 60]);
            } catch {
              // ignore
            }
          }
        } else if (latest.id !== lastSeenId) {
          localStorage.setItem(storageKey, latest.id);
          if (latest.fromRole !== myRole) {
            setIncomingPoke(latest);
            try {
              navigator.vibrate?.([60, 40, 60]);
            } catch {
              // ignore
            }
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('401')) {
        setAuthError(true);
      }
    }
  }, [passcode, myRole]);

  useEffect(() => {
    if (passcode) loadBootstrap();
  }, [passcode, loadBootstrap]);

  // Auto-dismiss incoming poke banner after 4.5 seconds so it never lingers on screen
  useEffect(() => {
    if (!incomingPoke) return;
    const timer = window.setTimeout(() => {
      setIncomingPoke((cur) => (cur?.id === incomingPoke.id ? null : cur));
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [incomingPoke]);

  // Real-time auto-sync every 4 seconds when visible (and immediate sync on returning to app)
  useEffect(() => {
    if (!passcode || !myRole) return;
    const syncNow = () => {
      if (document.visibilityState === 'visible' && !wideStudio) {
        loadBootstrap(true);
      }
    };
    const timer = window.setInterval(syncNow, 4000);
    window.addEventListener('focus', syncNow);
    document.addEventListener('visibilitychange', syncNow);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', syncNow);
      document.removeEventListener('visibilitychange', syncNow);
    };
  }, [passcode, myRole, wideStudio, loadBootstrap]);

  const initialGeoDoneRef = useRef(false);

  const refreshLocationAndWeather = useCallback(
    async (manual = false) => {
      if (!myRole) return;
      setLocating(true);
      try {
        const coords = await getQuickGpsCoords(5000);
        const res = await api.refreshWeatherAndLocation(myRole, coords);
        setData((prev) =>
          prev
            ? {
                ...prev,
                partners: res.partners,
                distanceKm: res.distanceKm,
                isReunited: res.isReunited
              }
            : prev
        );
        if (manual) {
          if (res.usedGps) {
            showToast('已更新最新位置与双城天气 ✨');
          } else if (res.myUpdated || res.otherUpdated) {
            showToast('定位未响应，已按上次位置更新双城实时天气 🌤️');
          } else {
            showToast('请先允许定位权限，或点击城市名手动设置');
          }
        }
      } catch {
        if (manual) showToast('刷新失败，请检查网络连接');
      } finally {
        setLocating(false);
      }
    },
    [myRole, showToast]
  );

  useEffect(() => {
    if (passcode && myRole && data && !initialGeoDoneRef.current) {
      initialGeoDoneRef.current = true;
      refreshLocationAndWeather(false);
    }
  }, [passcode, myRole, data, refreshLocationAndWeather]);

  if (!passcode || authError) {
    return (
      <AuthGate
        mode="passcode"
        onUnlocked={(code) => {
          setPasscode(code);
          setAuthError(false);
        }}
        onPickedRole={() => {}}
      />
    );
  }

  if (!data) {
    return (
      <div className="app-shell" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="paper-card" style={{ padding: '28px 36px', textAlign: 'center' }}>
          正在打开小屋门锁...
        </div>
      </div>
    );
  }

  if (!myRole) {
    return (
      <AuthGate
        mode="pick_role"
        partners={data.partners}
        onUnlocked={() => {}}
        onPickedRole={(r) => setMyRole(r)}
      />
    );
  }

  return (
    <div className={`app-shell ${wideStudio ? 'wide-studio' : ''}`}>
      {toast && <div className="toast-float">{toast}</div>}

      {/* Real-time Incoming Poke Celebration Banner */}
      {incomingPoke && (
        <div className="poke-banner" role="alert">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
            <div className="poke-banner-icon">💌</div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#9E4B2E' }}>
                {data.partners[incomingPoke.fromRole].nickname} 刚刚戳了戳你！
              </div>
              <div style={{ fontSize: 12, color: '#6E5144', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {incomingPoke.message || '此刻超级想你哦 ✨'}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <button
              className="btn-primary"
              style={{ padding: '6px 12px', fontSize: 12 }}
              onClick={async () => {
                const senderName = data.partners[incomingPoke.fromRole].nickname;
                setIncomingPoke(null);
                await api.sendPoke(myRole, `回戳了${senderName}一下，我也想你 💗`);
                await loadBootstrap(true);
                showToast('已温柔回戳对方 💗');
              }}
            >
              <Heart size={12} fill="currentColor" />
              回戳
            </button>
            <button
              onClick={() => setIncomingPoke(null)}
              style={{ color: '#9E7866', padding: 4 }}
              aria-label="关闭"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Top Header */}
      <header className="top-header">
        <div className="brand-title">
          <span>🏡 {data.settings.houseName}</span>
          <span className="brand-badge">{data.partners[myRole].nickname}</span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="icon-btn" onClick={() => setInstallOpen(true)} title="装到手机桌面">
            <Smartphone size={17} />
          </button>
          <button className="icon-btn" onClick={() => setSettingsOpen(true)} title="小屋设置">
            <Settings size={17} />
          </button>
        </div>
      </header>

      {/* Active Tab Content */}
      <main key={tab} className="tab-stage">
        {tab === 'home' && (
          <HomeTab
            myRole={myRole}
            settings={data.settings}
            partners={data.partners}
            meetups={data.meetups}
            recentPokes={data.recentPokes}
            distanceKm={data.distanceKm}
            isReunited={data.isReunited}
            locating={locating}
            onRefreshLocation={() => refreshLocationAndWeather(true)}
            onUpdateStatus={async (emoji, text) => {
              await api.updatePartner(myRole, { statusEmoji: emoji, statusText: text });
              await loadBootstrap();
              showToast('状态已更新');
            }}
            onUpdateManualCity={async (city) => {
              await api.updatePartner(myRole, { city });
              await loadBootstrap();
              showToast('城市已更新');
            }}
            onPoke={async (msg) => {
              await api.sendPoke(myRole, msg);
              await loadBootstrap();
              showToast('已戳一戳对方 💌');
            }}
            onOpenDateQuickEdit={() => setSettingsOpen(true)}
          />
        )}

        {tab === 'daily' && (
          <DailyTab
            myRole={myRole}
            partners={data.partners}
            posts={data.dailyPosts}
            onRefresh={loadBootstrap}
            onToast={showToast}
          />
        )}

        {tab === 'reunion' && (
          <ReunionTab
            myRole={myRole}
            meetups={data.meetups}
            onRefresh={loadBootstrap}
            onEditingChange={setWideStudio}
            onToast={showToast}
          />
        )}

        {tab === 'wishes' && (
          <WishlistTab
            myRole={myRole}
            partners={data.partners}
            wishes={data.wishes || []}
            onRefresh={loadBootstrap}
            onToast={showToast}
          />
        )}
      </main>

      {/* Bottom 4-Tab Floating Navigation */}
      {!wideStudio && (
        <div className="bottom-nav-wrap">
          <nav className="bottom-nav">
            <button className={`nav-item ${tab === 'home' ? 'active' : ''}`} onClick={() => setTab('home')}>
              <Home size={15} />
              小屋
            </button>
            <button className={`nav-item ${tab === 'daily' ? 'active' : ''}`} onClick={() => setTab('daily')}>
              <Camera size={15} />
              日常
            </button>
            <button className={`nav-item ${tab === 'reunion' ? 'active' : ''}`} onClick={() => setTab('reunion')}>
              <BookHeart size={15} />
              重逢
            </button>
            <button className={`nav-item ${tab === 'wishes' ? 'active' : ''}`} onClick={() => setTab('wishes')}>
              <ListChecks size={15} />
              心愿
            </button>
          </nav>
        </div>
      )}

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        myRole={myRole}
        settings={data.settings}
        partners={data.partners}
        onSaved={loadBootstrap}
        onSwitchRole={(r) => setMyRole(r)}
        onLogout={() => {
          setPasscode('');
          setMyRole(null);
          setData(null);
        }}
        onToast={showToast}
      />

      <InstallGuideModal open={installOpen} onClose={() => setInstallOpen(false)} />
    </div>
  );
}
