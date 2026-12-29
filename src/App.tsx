import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Tv,
  Watch,
  Search,
  Smartphone,
  Wifi,
  Zap,
  Bookmark,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  IR_BRANDS,
  TV_MODE_LABELS,
  TV_MODES,
  type DiscoveredTv,
  type IrBrand,
  type QuickAppId,
  type RemoteKeyCode,
  type TvMode,
} from './lib/tvProtocols';
import { WatchSimulator } from './components/WatchSimulator';
import { PacketInspector, type HistoryEntry } from './components/PacketInspector';
import {
  TV_APPS,
  VirtualTvScreen,
  type VirtualTvState,
} from './components/VirtualTvScreen';

interface TvProfile {
  id: string;
  name: string;
  mode: TvMode;
  ip: string;
  mac: string;
  irBrand: IrBrand;
}

interface MacroItem {
  id: string;
  name: string;
  steps: RemoteKeyCode[];
}

const DEFAULT_PROFILES: TvProfile[] = [
  {
    id: 'living-room',
    name: 'Mi TV Ruang Tamu',
    mode: 'ANDROID_TV',
    ip: '192.168.1.15',
    mac: 'AA:BB:CC:11:22:33',
    irBrand: 'XIAOMI / MI TV',
  },
  {
    id: 'bedroom-lg',
    name: 'LG OLED Kamar',
    mode: 'LG',
    ip: '192.168.1.31',
    mac: 'AA:BB:CC:44:55:66',
    irBrand: 'LG',
  },
];

const DEFAULT_MACROS: MacroItem[] = [
  { id: 'movie-night', name: 'Nonton Santai', steps: ['POWER', 'HOME', 'RIGHT', 'OK'] },
  { id: 'quiet-mode', name: 'Mode Tenang', steps: ['VOL_DOWN', 'VOL_DOWN', 'MUTE'] },
  { id: 'switch-hdmi', name: 'Pindah Input', steps: ['INPUT', 'DOWN', 'OK'] },
];

const STORAGE_PROFILES_KEY = 'amazfit_tv_profiles_v1';
const STORAGE_MACROS_KEY = 'amazfit_tv_macros_v1';

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function App() {
  const [modeIdx, setModeIdx] = useState<number>(0);
  const [irBrandIdx, setIrBrandIdx] = useState<number>(0);
  const [ip, setIp] = useState<string>('');
  const [mac, setMac] = useState<string>('AA:BB:CC:11:22:33');
  const [tvName, setTvName] = useState<string>('');
  const [connected, setConnected] = useState<boolean>(false);
  const [statusText, setStatusText] = useState<string>('Status: Belum terhubung ke TV');
  const [lastKey, setLastKey] = useState<string>('-');
  const [discovered, setDiscovered] = useState<DiscoveredTv[]>([]);
  const [scanNote, setScanNote] = useState<string>('');
  const [scanning, setScanning] = useState<boolean>(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [toast, setToast] = useState<string>('');

  // Multi-TV Profiles & Macros (persisted in localStorage)
  const [profiles, setProfiles] = useState<TvProfile[]>(() =>
    loadJson(STORAGE_PROFILES_KEY, DEFAULT_PROFILES),
  );
  const [macros, setMacros] = useState<MacroItem[]>(() =>
    loadJson(STORAGE_MACROS_KEY, DEFAULT_MACROS),
  );
  const [macroName, setMacroName] = useState<string>('');
  const [macroStepsInput, setMacroStepsInput] = useState<string>('HOME, RIGHT, OK');
  const [runningMacroId, setRunningMacroId] = useState<string>('');

  // Virtual TV preview state
  const [tvState, setTvState] = useState<VirtualTvState>({
    powerOn: true,
    screen: 'home',
    activeApp: 'YOUTUBE',
    focusIdx: 0,
    volume: 32,
    muted: false,
    channel: 1,
    playing: true,
    osdText: 'READY',
    osdVisible: false,
  });
  const osdTimerRef = useRef<number | null>(null);

  // Android TV Remote v2 6-char hex pairing modal
  const [pairOpen, setPairOpen] = useState<boolean>(false);
  const [pairPin, setPairPin] = useState<string>('');
  const [pairError, setPairError] = useState<string>('');

  const mode: TvMode = TV_MODES[modeIdx];
  const irBrand: IrBrand = IR_BRANDS[irBrandIdx];

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_PROFILES_KEY, JSON.stringify(profiles));
    } catch {
      // ignore storage quota errors
    }
  }, [profiles]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_MACROS_KEY, JSON.stringify(macros));
    } catch {
      // ignore storage quota errors
    }
  }, [macros]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 2600);
  }, []);

  const flashOsd = useCallback((text: string) => {
    setTvState((prev) => ({ ...prev, osdText: text, osdVisible: true }));
    if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
    osdTimerRef.current = window.setTimeout(() => {
      setTvState((prev) => ({ ...prev, osdVisible: false }));
    }, 2000);
  }, []);

  const applyKeyToVirtualTv = useCallback(
    (code: RemoteKeyCode) => {
      setTvState((prev) => {
        if (code === 'POWER') {
          return { ...prev, powerOn: !prev.powerOn, osdText: prev.powerOn ? 'STANDBY' : 'ON', osdVisible: true };
        }
        if (!prev.powerOn) return prev;
        switch (code) {
          case 'HOME':
            return { ...prev, screen: 'home', osdText: 'HOME', osdVisible: true };
          case 'BACK':
            return { ...prev, screen: 'home', osdText: 'BACK', osdVisible: true };
          case 'MENU':
            return { ...prev, screen: prev.screen === 'menu' ? 'home' : 'menu', osdText: 'MENU', osdVisible: true };
          case 'INPUT':
            return { ...prev, screen: prev.screen === 'input' ? 'home' : 'input', osdText: 'INPUT / SOURCE', osdVisible: true };
          case 'LEFT':
            return { ...prev, focusIdx: (prev.focusIdx + TV_APPS.length - 1) % TV_APPS.length, osdText: 'LEFT', osdVisible: true };
          case 'RIGHT':
            return { ...prev, focusIdx: (prev.focusIdx + 1) % TV_APPS.length, osdText: 'RIGHT', osdVisible: true };
          case 'UP':
            return { ...prev, focusIdx: Math.max(0, prev.focusIdx - 1), osdText: 'UP', osdVisible: true };
          case 'DOWN':
            return { ...prev, focusIdx: (prev.focusIdx + 1) % TV_APPS.length, osdText: 'DOWN', osdVisible: true };
          case 'OK': {
            const chosen = TV_APPS[prev.focusIdx] || TV_APPS[0];
            return {
              ...prev,
              screen: 'app',
              activeApp: chosen.id,
              playing: true,
              osdText: `OPEN ${chosen.name.toUpperCase()}`,
              osdVisible: true,
            };
          }
          case 'VOL_UP':
            return { ...prev, muted: false, volume: Math.min(100, prev.volume + 5), osdText: `VOL ${Math.min(100, prev.volume + 5)}`, osdVisible: true };
          case 'VOL_DOWN':
            return { ...prev, muted: false, volume: Math.max(0, prev.volume - 5), osdText: `VOL ${Math.max(0, prev.volume - 5)}`, osdVisible: true };
          case 'MUTE':
            return { ...prev, muted: !prev.muted, osdText: prev.muted ? 'UNMUTE' : 'MUTED', osdVisible: true };
          case 'CH_UP':
            return { ...prev, screen: 'app', activeApp: 'LIVE_TV', channel: prev.channel >= 20 ? 1 : prev.channel + 1, osdText: `CH ${prev.channel >= 20 ? 1 : prev.channel + 1}`, osdVisible: true };
          case 'CH_DOWN':
            return { ...prev, screen: 'app', activeApp: 'LIVE_TV', channel: prev.channel <= 1 ? 20 : prev.channel - 1, osdText: `CH ${prev.channel <= 1 ? 20 : prev.channel - 1}`, osdVisible: true };
          case 'PLAY_PAUSE':
            return { ...prev, playing: !prev.playing, osdText: prev.playing ? 'PAUSE' : 'PLAY', osdVisible: true };
          case 'PREV':
            return { ...prev, osdText: 'REWIND / PREV', osdVisible: true };
          case 'NEXT':
            return { ...prev, osdText: 'FAST FWD / NEXT', osdVisible: true };
          default:
            return prev;
        }
      });
      if (osdTimerRef.current) window.clearTimeout(osdTimerRef.current);
      osdTimerRef.current = window.setTimeout(() => {
        setTvState((prev) => ({ ...prev, osdVisible: false }));
      }, 1800);
    },
    [],
  );

  const syncStatus = useCallback(async () => {
    try {
      const res = await fetch('/status');
      if (!res.ok) return;
      const data = await res.json();
      setConnected(Boolean(data.connected));
      if (data.tvType && TV_MODES.includes(data.tvType)) {
        setModeIdx(TV_MODES.indexOf(data.tvType));
      }
      if (data.irBrand && IR_BRANDS.includes(data.irBrand)) {
        setIrBrandIdx(IR_BRANDS.indexOf(data.irBrand));
      }
      if (data.ip) setIp(data.ip);
      if (data.tvName) setTvName(data.tvName);
      if (data.connectionNote) setStatusText(data.connectionNote);
      if (data.lastKey) setLastKey(data.lastKey);
      if (Array.isArray(data.history)) setHistory(data.history);
    } catch {
      // ignore offline poll
    }
  }, []);

  useEffect(() => {
    syncStatus();
  }, [syncStatus]);

  const sendKey = useCallback(
    async (code: RemoteKeyCode, source: 'watch' | 'phone') => {
      setLastKey(code);
      try {
        const res = await fetch(`/key?code=${encodeURIComponent(code)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, source }),
        });
        const data = await res.json();
        if (data.packet) {
          setHistory((prev) => [data.packet as HistoryEntry, ...prev].slice(0, 40));
        }
        if (data.ok) {
          applyKeyToVirtualTv(code);
        } else {
          showToast(data.error || 'Hubungkan ke TV dulu ya!');
        }
      } catch {
        showToast('Bridge lokal tidak merespons');
      }
    },
    [applyKeyToVirtualTv, showToast],
  );

  const handleQuickLaunch = useCallback(
    async (appId: QuickAppId) => {
      try {
        const res = await fetch('/api/launch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ app: appId }),
        });
        const data = await res.json();
        if (data.packet) {
          setHistory((prev) => [data.packet as HistoryEntry, ...prev].slice(0, 40));
        }
        if (data.ok) {
          setLastKey(`APP_${appId}`);
          setTvState((prev) => ({
            ...prev,
            powerOn: true,
            screen: 'app',
            activeApp: appId,
            playing: true,
            focusIdx: Math.max(0, TV_APPS.findIndex((a) => a.id === appId)),
          }));
          flashOsd(`LAUNCH ${appId}`);
        } else {
          showToast(data.error || 'Hubungkan Smart TV dulu');
        }
      } catch {
        showToast('Gagal membuka aplikasi TV');
      }
    },
    [flashOsd, showToast],
  );

  const handleWol = async () => {
    try {
      const res = await fetch('/api/wol', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mac }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'MAC address tidak valid');
        return;
      }
      if (data.packet) {
        setHistory((prev) => [data.packet as HistoryEntry, ...prev].slice(0, 40));
      }
      setTvState((prev) => ({ ...prev, powerOn: true }));
      flashOsd('WOL WAKE');
      showToast(data.message);
    } catch {
      showToast('Gagal mengirim Wake-on-LAN');
    }
  };

  const cycleMode = async () => {
    const nextIdx = (modeIdx + 1) % TV_MODES.length;
    const nextMode = TV_MODES[nextIdx];
    setModeIdx(nextIdx);
    try {
      const res = await fetch('/api/mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: nextMode, irBrand }),
      });
      const data = await res.json();
      if (data.state) {
        setConnected(Boolean(data.state.connected));
        setTvName(data.state.tvName || '');
        setStatusText(data.state.connectionNote);
      }
    } catch {
      showToast('Gagal mengganti mode');
    }
  };

  const handleScan = async () => {
    setScanning(true);
    setStatusText('Mencari Smart TV di Wi-Fi yang sama...');
    try {
      const res = await fetch('/api/scan');
      const data = await res.json();
      setDiscovered(data.tvs || []);
      setScanNote(data.note || '');
      if (data.tvs?.length) {
        setStatusText(`Ditemukan ${data.tvs.length} Smart TV — tap untuk hubungkan!`);
      }
    } catch {
      setStatusText('Gagal menjalankan scan TV');
    } finally {
      setScanning(false);
    }
  };

  const connectTo = async (
    targetMode: TvMode,
    targetIp: string,
    targetName?: string,
    forcePairing?: boolean,
    explicitIrBrand?: IrBrand,
  ) => {
    let brandToUse = explicitIrBrand || irBrand;
    if (targetMode === 'IR_BLASTER' && !targetName && !explicitIrBrand) {
      const nextBrandIdx = (irBrandIdx + 1) % IR_BRANDS.length;
      setIrBrandIdx(nextBrandIdx);
      brandToUse = IR_BRANDS[nextBrandIdx];
    } else if (explicitIrBrand) {
      const idx = IR_BRANDS.indexOf(explicitIrBrand);
      if (idx >= 0) setIrBrandIdx(idx);
    }

    try {
      const res = await fetch('/api/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: targetMode,
          ip: targetIp,
          tvName: targetName || '',
          irBrand: brandToUse,
          forcePairing: Boolean(forcePairing),
        }),
      });
      const data = await res.json();
      if (data.needsPairing) {
        setConnected(false);
        setStatusText(data.message);
        setPairError('');
        setPairPin('');
        setPairOpen(true);
        return;
      }
      if (!res.ok) {
        showToast(data.error || 'Gagal menghubungkan TV');
        return;
      }
      setConnected(Boolean(data.ok));
      setTvName(data.tvName || '');
      setStatusText(data.message || 'Terhubung');
    } catch {
      showToast('Gagal menghubungi bridge server');
    }
  };

  const saveCurrentProfile = () => {
    const cleanIp = ip.trim();
    if (mode !== 'IR_BLASTER' && !cleanIp) {
      showToast('Isi IP TV dulu sebelum menyimpan profil');
      return;
    }
    const newProfile: TvProfile = {
      id: `prof_${Date.now()}`,
      name: tvName || (mode === 'IR_BLASTER' ? `IR ${irBrand}` : `${mode} (${cleanIp})`),
      mode,
      ip: cleanIp,
      mac: mac.trim() || 'AA:BB:CC:11:22:33',
      irBrand,
    };
    setProfiles((prev) => [newProfile, ...prev].slice(0, 8));
    showToast(`Profil "${newProfile.name}" disimpan`);
  };

  const runMacro = async (macro: MacroItem) => {
    if (!connected) {
      showToast('Hubungkan TV dulu sebelum menjalankan macro');
      return;
    }
    setRunningMacroId(macro.id);
    for (const step of macro.steps) {
      await sendKey(step, 'phone');
      await new Promise((r) => window.setTimeout(r, 260));
    }
    setRunningMacroId('');
    flashOsd(`MACRO: ${macro.name.toUpperCase()}`);
  };

  const addMacro = (e: React.FormEvent) => {
    e.preventDefault();
    const validCodes: RemoteKeyCode[] = [
      'POWER', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'OK', 'BACK', 'HOME',
      'VOL_UP', 'VOL_DOWN', 'MUTE', 'CH_UP', 'CH_DOWN', 'PLAY_PAUSE', 'PREV', 'NEXT', 'MENU', 'INPUT',
    ];
    const parsed = macroStepsInput
      .split(/[,\s]+/)
      .map((s) => s.trim().toUpperCase())
      .filter((s): s is RemoteKeyCode => validCodes.includes(s as RemoteKeyCode));
    if (!macroName.trim() || parsed.length === 0) {
      showToast('Masukkan nama macro dan minimal 1 kode tombol valid');
      return;
    }
    setMacros((prev) => [
      ...prev,
      { id: `macro_${Date.now()}`, name: macroName.trim(), steps: parsed },
    ]);
    setMacroName('');
    showToast('Macro baru ditambahkan');
  };

  const submitPairing = async (e: React.FormEvent) => {
    e.preventDefault();
    setPairError('');
    try {
      const res = await fetch('/api/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pairPin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPairError(data.error || 'PIN tidak valid');
        return;
      }
      setConnected(true);
      setStatusText(data.message);
      setPairOpen(false);
      showToast('Pairing berhasil! TV siap dikontrol.');
    } catch {
      setPairError('Gagal mengirim PIN');
    }
  };

  const clearHistory = async () => {
    setHistory([]);
    await fetch('/api/clear-history', { method: 'POST' }).catch(() => {});
  };

  const watchStatusLabel = connected
    ? (tvName || TV_MODE_LABELS[mode]).slice(0, 16)
    : 'PILIH TV DI HP';

  return (
    <div className="min-h-screen bg-[#060D17] text-white px-4 py-6 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header matching MainActivity.kt */}
        <header className="text-center">
          <div className="inline-flex items-center gap-2.5 mb-2">
            <Tv className="w-7 h-7 text-[#00D4FF]" />
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#00D4FF]">
              AMAZFIT SMART TV REMOTE
            </h1>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
            <span className="inline-flex items-center gap-1.5 text-xs text-[#88E5FF] bg-[#0E2233] px-3 py-1.5 rounded-xl border border-[#1B3A54]">
              <Watch className="w-3.5 h-3.5" />
              Bridge Jam Aktif (/status &amp; /key) • 28 Model Amazfit + Wear OS • WoL &amp; Macro
            </span>
          </div>
        </header>

        {/* Live Virtual TV Preview */}
        <VirtualTvScreen
          tvState={tvState}
          tvName={tvName || TV_MODE_LABELS[mode]}
          connected={connected}
          onQuickLaunch={handleQuickLaunch}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Android Companion Bridge Replica */}
          <section className="lg:col-span-7 bg-[#0B1420] rounded-3xl p-5 border border-[#182B42] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#8CA6BE]">
                <Smartphone className="w-4 h-4 text-[#00D4FF]" />
                Android Companion Bridge
              </div>
              <button
                onClick={saveCurrentProfile}
                className="flex items-center gap-1 text-[11px] text-[#00E59B] hover:text-white bg-[#0E2D26] px-2.5 py-1 rounded-lg border border-[#1D5447]"
              >
                <Bookmark className="w-3 h-3" />
                Simpan Profil
              </button>
            </div>

            {/* Connection Status Banner */}
            <div
              className={`text-sm font-medium text-center px-4 py-3 rounded-2xl bg-[#131E2E] border border-[#1F3147] ${
                connected ? 'text-[#00F5A0]' : 'text-[#FFCC44]'
              }`}
            >
              {statusText}
            </div>

            {/* Saved Multi-TV Profiles */}
            {profiles.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {profiles.map((p) => (
                  <div
                    key={p.id}
                    className="inline-flex items-center rounded-xl bg-[#102033] border border-[#1D344F] overflow-hidden"
                  >
                    <button
                      onClick={() => {
                        setModeIdx(TV_MODES.indexOf(p.mode));
                        setIp(p.ip);
                        setMac(p.mac);
                        setTvName(p.name);
                        connectTo(p.mode, p.ip, p.name, false, p.irBrand);
                      }}
                      className="px-2.5 py-1.5 text-xs text-[#D0E8FF] hover:bg-[#1A3352] transition-colors"
                    >
                      {p.name}
                    </button>
                    <button
                      onClick={() => setProfiles((prev) => prev.filter((item) => item.id !== p.id))}
                      aria-label={`Hapus ${p.name}`}
                      className="px-1.5 py-1.5 text-[#6C859C] hover:text-[#FF6B7A] border-l border-[#1D344F]"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* 1-Tap Wi-Fi Scan Button */}
            <button
              onClick={handleScan}
              disabled={scanning}
              className="w-full h-12 rounded-full bg-[#00D4FF] hover:bg-[#22DBFF] text-[#041320] font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-70"
            >
              <Search className="w-4 h-4" />
              {scanning ? 'MEMINDAI WI-FI...' : 'CARI SMART TV DI WI-FI'}
            </button>

            {scanNote && (
              <div className="text-[11px] text-[#8CA6BE] bg-[#0E1A2A] px-3 py-2 rounded-xl border border-[#1D324D] flex items-start gap-2">
                <Wifi className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#00D4FF]" />
                <span>{scanNote}</span>
              </div>
            )}

            {/* Discovered TVs */}
            {discovered.length > 0 && (
              <div className="space-y-2">
                {discovered.map((tv) => (
                  <button
                    key={tv.ip}
                    onClick={() => {
                      const nextModeIdx = TV_MODES.indexOf(tv.type);
                      setModeIdx(nextModeIdx >= 0 ? nextModeIdx : 0);
                      setIp(tv.ip);
                      setTvName(tv.name);
                      connectTo(tv.type, tv.ip, tv.name);
                    }}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[#0E2D26] hover:bg-[#143F35] border border-[#1D5447] text-[#00F5A0] text-sm flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="font-medium truncate">
                      {tv.name} • {tv.ip}
                    </span>
                    <span className="text-[11px] font-mono bg-[#081C17] px-2 py-0.5 rounded shrink-0">
                      {tv.type}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Mode Switcher */}
            <button
              onClick={cycleMode}
              className="w-full h-11 rounded-2xl bg-[#14263B] hover:bg-[#1C3450] border border-[#233E5E] text-white text-sm font-medium px-4 transition-colors"
            >
              {mode === 'IR_BLASTER'
                ? `Mode: IR Blaster (${irBrand}) — Tap ganti`
                : `Mode: ${TV_MODE_LABELS[mode]} — Tap ganti`}
            </button>

            {/* Manual IP + Connect Row */}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={ip}
                onChange={(e) => setIp(e.target.value)}
                disabled={mode === 'IR_BLASTER'}
                placeholder={
                  mode === 'IR_BLASTER'
                    ? 'IR Blaster SIAP (tanpa IP!)'
                    : 'IP TV (misal 192.168.1.15)'
                }
                className="flex-1 h-12 rounded-2xl bg-[#0F1D2E] border border-[#203754] px-4 text-sm text-white placeholder-[#6C859C] focus:outline-none focus:border-[#00D4FF] disabled:opacity-60"
              />
              <button
                onClick={() => connectTo(mode, ip)}
                className="sm:w-40 h-12 rounded-2xl bg-[#00E59B] hover:bg-[#1CF0AC] text-[#041320] font-bold text-sm transition-colors"
              >
                {mode === 'IR_BLASTER' ? 'GANTI MEREK IR' : 'HUBUNGKAN'}
              </button>
            </div>

            {/* Wake-on-LAN Row */}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={mac}
                onChange={(e) => setMac(e.target.value)}
                placeholder="MAC Address TV (AA:BB:CC:DD:EE:FF)"
                className="flex-1 h-10 rounded-xl bg-[#0F1D2E] border border-[#1E334D] px-3.5 text-xs font-mono text-white placeholder-[#6C859C] focus:outline-none focus:border-[#00D4FF]"
              />
              <button
                onClick={handleWol}
                className="sm:w-40 h-10 rounded-xl bg-[#1F3550] hover:bg-[#2A476B] border border-[#2E4F75] text-[#88E5FF] text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Zap className="w-3.5 h-3.5" />
                Wake-on-LAN
              </button>
            </div>

            {mode === 'ANDROID_TV' && (
              <div className="flex justify-end">
                <button
                  onClick={() =>
                    connectTo('ANDROID_TV', ip || '192.168.1.15', tvName || 'Android TV', true)
                  }
                  className="text-xs text-[#00D4FF] hover:underline"
                >
                  Uji dialog Pairing 6 karakter (Remote v2 TLS 6467)
                </button>
              </div>
            )}

            {/* Quick App Launcher */}
            <div>
              <div className="text-[11px] uppercase tracking-wide text-[#8CA6BE] mb-2">
                Pintasan Aplikasi &amp; Input
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {TV_APPS.map((app) => (
                  <button
                    key={app.id}
                    onClick={() => handleQuickLaunch(app.id)}
                    className={`h-9 rounded-xl text-xs font-semibold text-white bg-gradient-to-br ${app.color} border border-white/10 hover:brightness-110 transition`}
                  >
                    {app.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Phone Remote Pad (matching MainActivity.kt + MENU / INPUT) */}
            <div className="pt-1">
              <div className="text-center text-xs text-[#8CA6BE] mb-2.5">
                Tombol terakhir: <span className="text-white font-semibold">{lastKey}</span>
              </div>
              <div className="space-y-2">
                {(
                  [
                    [
                      ['POWER', 'POWER'],
                      ['▲ UP', 'UP'],
                      ['🔇 MUTE', 'MUTE'],
                    ],
                    [
                      ['◀ LEFT', 'LEFT'],
                      ['● OK', 'OK'],
                      ['▶ RIGHT', 'RIGHT'],
                    ],
                    [
                      ['↩ BACK', 'BACK'],
                      ['▼ DOWN', 'DOWN'],
                      ['⌂ HOME', 'HOME'],
                    ],
                    [
                      ['🔉 VOL -', 'VOL_DOWN'],
                      ['⏯ PLAY', 'PLAY_PAUSE'],
                      ['🔊 VOL +', 'VOL_UP'],
                    ],
                    [
                      ['☰ MENU', 'MENU'],
                      ['CH +', 'CH_UP'],
                      ['⇄ INPUT', 'INPUT'],
                    ],
                  ] as Array<Array<[string, RemoteKeyCode]>>
                ).map((row, rIdx) => (
                  <div key={rIdx} className="grid grid-cols-3 gap-2">
                    {row.map(([label, code]) => {
                      const isOk = code === 'OK';
                      const isPower = code === 'POWER';
                      return (
                        <button
                          key={code}
                          onClick={() => sendKey(code, 'phone')}
                          className={`h-11 rounded-2xl text-sm transition-colors ${
                            isOk
                              ? 'bg-[#00C8FF] hover:bg-[#26D2FF] text-[#041320] font-bold'
                              : isPower
                                ? 'bg-[#7A1622] hover:bg-[#991D2C] text-white font-semibold'
                                : 'bg-[#142233] hover:bg-[#1E334D] text-white'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {/* Live Protocol & IR Waveform Inspector */}
            <PacketInspector history={history} onClear={clearHistory} />
          </section>

          {/* Right Column: Interactive Watch Simulator + Macros */}
          <aside className="lg:col-span-5 space-y-6">
            <div className="bg-[#0B1420] rounded-3xl p-5 border border-[#182B42]">
              <WatchSimulator
                connected={connected}
                statusText={watchStatusLabel}
                onSendKey={sendKey}
              />
            </div>

            {/* Macro / Button Sequence Panel */}
            <div className="bg-[#0B1420] rounded-3xl p-5 border border-[#182B42] space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-[#8CA6BE]">
                Macro Tombol Otomatis
              </div>
              <div className="space-y-2">
                {macros.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 bg-[#0F1B2B] border border-[#1C3048] rounded-xl px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{m.name}</div>
                      <div className="text-[10px] font-mono text-[#6C859C] truncate">
                        {m.steps.join(' → ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => runMacro(m)}
                        disabled={runningMacroId !== ''}
                        className="h-8 px-2.5 rounded-lg bg-[#00C8FF] hover:bg-[#26D2FF] text-[#041320] text-xs font-bold flex items-center gap-1 disabled:opacity-60"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        {runningMacroId === m.id ? '...' : 'Run'}
                      </button>
                      <button
                        onClick={() => setMacros((prev) => prev.filter((item) => item.id !== m.id))}
                        aria-label={`Hapus macro ${m.name}`}
                        className="h-8 w-8 rounded-lg bg-[#182534] text-[#8CA6BE] hover:text-[#FF6B7A] flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <form onSubmit={addMacro} className="space-y-2 pt-2 border-t border-[#182B42]">
                <input
                  type="text"
                  value={macroName}
                  onChange={(e) => setMacroName(e.target.value)}
                  placeholder="Nama macro (misal: Buka TV Malam)"
                  className="w-full h-9 rounded-xl bg-[#060D17] border border-[#203754] px-3 text-xs text-white placeholder-[#6C859C] focus:outline-none focus:border-[#00D4FF]"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={macroStepsInput}
                    onChange={(e) => setMacroStepsInput(e.target.value)}
                    placeholder="POWER, HOME, OK"
                    className="flex-1 h-9 rounded-xl bg-[#060D17] border border-[#203754] px-3 text-xs font-mono text-white placeholder-[#6C859C] focus:outline-none focus:border-[#00D4FF]"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3 rounded-xl bg-[#00E59B] text-[#041320] text-xs font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah
                  </button>
                </div>
              </form>
            </div>
          </aside>
        </div>
      </div>

      {/* Android TV Pairing Modal */}
      {pairOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={submitPairing}
            className="w-full max-w-sm bg-[#0E1A2A] border border-[#233E5E] rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div>
              <h3 className="text-lg font-bold text-[#00D4FF]">Pairing Android TV</h3>
              <p className="text-xs text-[#8CA6BE] mt-1">
                Masukkan kode 6 karakter hex yang muncul di layar TV (protokol TLS 6467).
              </p>
            </div>
            <input
              type="text"
              maxLength={6}
              value={pairPin}
              onChange={(e) => setPairPin(e.target.value.toUpperCase())}
              placeholder="Contoh: A1B2C3"
              className="w-full h-11 rounded-xl bg-[#060D17] border border-[#233E5E] px-3 text-center tracking-widest font-mono text-base text-white focus:outline-none focus:border-[#00D4FF]"
            />
            {pairError && (
              <div className="text-xs text-[#FF6B7A] text-center">{pairError}</div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPairOpen(false)}
                className="px-4 h-10 rounded-xl bg-[#182534] text-sm text-[#D0E8FF]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 h-10 rounded-xl bg-[#00C8FF] text-sm font-bold text-[#041320]"
              >
                Pasangkan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-[#132236] border border-[#264366] text-[#FFCC44] text-xs font-medium px-4 py-2.5 rounded-full shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
