import React, { useCallback, useEffect, useState } from 'react';
import { BookHeart, Camera, Home, ListChecks, Settings, Smartphone } from 'lucide-react';
import type { BootstrapPayload, PartnerRole } from '../shared/types.js';
import { AuthGate } from './components/AuthGate.js';
import { DailyTab } from './components/DailyTab.js';
import { HomeTab } from './components/HomeTab.js';
import { InstallGuideModal } from './components/InstallGuideModal.js';
import { ReunionTab } from './components/ReunionTab.js';
import { SettingsDrawer } from './components/SettingsDrawer.js';
import { WishlistTab } from './components/WishlistTab.js';
import { api, getStoredPasscode, getStoredRole } from './lib/api.js';
import { locateAndFetchWeather } from './lib/geoWeather.js';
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

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }, []);

  const loadBootstrap = useCallback(async () => {
    if (!passcode) return;
    // Read local IndexedDB cache immediately for instant first paint
    const cached = await cacheGet<BootstrapPayload>('bootstrap');
    if (cached && !data) {
      setData(cached);
    }
    try {
      const fresh = await api.bootstrap();
      setData(fresh);
      setAuthError(false);
      await cacheSet('bootstrap', fresh);
    } catch (err) {
      if (err instanceof Error && err.message.includes('401')) {
        setAuthError(true);
      }
    }
  }, [passcode]);

  useEffect(() => {
    if (passcode) loadBootstrap();
  }, [passcode, loadBootstrap]);

  const refreshLocationAndWeather = useCallback(async () => {
    if (!myRole) return;
    setLocating(true);
    try {
      const geo = await locateAndFetchWeather();
      const res = await api.updatePartner(myRole, {
        lat: geo.lat,
        lng: geo.lng,
        city: geo.city,
        weatherText: geo.weatherText,
        tempC: geo.tempC
      });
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
    } catch {
      // Quietly keep last saved location & weather if GPS unavailable
    } finally {
      setLocating(false);
    }
  }, [myRole]);

  useEffect(() => {
    if (passcode && myRole && data) {
      refreshLocationAndWeather();
    }
  }, [passcode, myRole]);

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
            onRefreshLocation={refreshLocationAndWeather}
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
