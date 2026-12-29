import React from 'react';
import { Volume2, VolumeX, Play, Pause, Tv, Power, MonitorPlay } from 'lucide-react';
import type { QuickAppId } from '../lib/tvProtocols';

export interface VirtualTvState {
  powerOn: boolean;
  screen: 'home' | 'app' | 'menu' | 'input';
  activeApp: QuickAppId | 'LIVE_TV';
  focusIdx: number;
  volume: number;
  muted: boolean;
  channel: number;
  playing: boolean;
  osdText: string;
  osdVisible: boolean;
}

export const TV_APPS: Array<{
  id: QuickAppId;
  name: string;
  color: string;
  subtitle: string;
}> = [
  { id: 'YOUTUBE', name: 'YouTube', color: 'from-[#9e1414] to-[#4f0b0b]', subtitle: '4K HDR Streaming' },
  { id: 'NETFLIX', name: 'Netflix', color: 'from-[#7a0e16] to-[#2e070a]', subtitle: 'Series & Movies' },
  { id: 'SPOTIFY', name: 'Spotify', color: 'from-[#0e5f2e] to-[#082c16]', subtitle: 'Music & Podcasts' },
  { id: 'PRIME', name: 'Prime Video', color: 'from-[#0b4b6e] to-[#072436]', subtitle: 'Originals & Live' },
  { id: 'HDMI1', name: 'HDMI 1', color: 'from-[#283c54] to-[#121c29]', subtitle: 'Set-Top Box / Console' },
];

interface VirtualTvScreenProps {
  tvState: VirtualTvState;
  tvName: string;
  connected: boolean;
  onQuickLaunch: (app: QuickAppId) => void;
}

export const VirtualTvScreen: React.FC<VirtualTvScreenProps> = ({
  tvState,
  tvName,
  connected,
  onQuickLaunch,
}) => {
  const currentApp = TV_APPS.find((a) => a.id === tvState.activeApp);

  return (
    <div className="bg-[#0B1420] rounded-3xl p-4 border border-[#182B42]">
      <div className="flex items-center justify-between mb-2.5 px-1">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#8CA6BE]">
          <MonitorPlay className="w-4 h-4 text-[#00D4FF]" />
          Preview Layar TV Virtual
        </div>
        <span className="text-[11px] text-[#6C859C]">
          CH {String(tvState.channel).padStart(2, '0')} • {tvState.muted ? 'MUTE' : `VOL ${tvState.volume}`}
        </span>
      </div>

      {/* Bezel */}
      <div className="relative rounded-2xl bg-black border-[6px] border-[#16202e] aspect-video overflow-hidden shadow-2xl select-none">
        {!tvState.powerOn ? (
          <div className="w-full h-full flex flex-col items-center justify-center bg-[#030508] text-[#4c5e73]">
            <Power className="w-8 h-8 mb-2 opacity-60" />
            <div className="text-xs tracking-widest uppercase">TV Standby</div>
            <div className="text-[10px] mt-1 text-[#374657]">
              Tekan POWER atau kirim Wake-on-LAN untuk menyalakan
            </div>
            <div className="absolute bottom-2 right-3 w-1.5 h-1.5 rounded-full bg-[#ff4b5c]/80" />
          </div>
        ) : (
          <div className="w-full h-full relative bg-gradient-to-br from-[#071321] via-[#0c1d33] to-[#050a12] p-4 flex flex-col justify-between">
            {/* Top TV Bar */}
            <div className="flex items-center justify-between text-[11px]">
              <div className="flex items-center gap-1.5 text-[#88E5FF] font-semibold">
                <Tv className="w-3.5 h-3.5" />
                <span>{tvName || 'Smart TV'}</span>
                {!connected && (
                  <span className="text-[10px] text-[#FFCC44] ml-1">(Offline)</span>
                )}
              </div>
              <div className="text-[#8CA6BE] font-mono">
                {tvState.screen === 'app' && currentApp ? currentApp.name : tvState.screen === 'input' ? 'SOURCE' : tvState.screen === 'menu' ? 'SETTINGS' : 'HOME'}
              </div>
            </div>

            {/* TV Screen Content */}
            {tvState.screen === 'home' && (
              <div className="my-auto">
                <div className="text-[11px] text-[#8CA6BE] mb-2">
                  Gunakan D-Pad jam/HP lalu tekan OK
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {TV_APPS.map((app, idx) => {
                    const focused = idx === tvState.focusIdx;
                    return (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => onQuickLaunch(app.id)}
                        className={`rounded-xl p-2.5 text-left bg-gradient-to-br ${app.color} transition-all duration-150 ${
                          focused
                            ? 'ring-2 ring-[#00E5FF] scale-105 shadow-lg shadow-cyan-500/25'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                      >
                        <div className="text-[11px] font-bold text-white truncate">
                          {app.name}
                        </div>
                        <div className="text-[9px] text-white/70 truncate mt-0.5">
                          {app.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {tvState.screen === 'app' && (
              <div
                className={`my-auto rounded-2xl p-4 bg-gradient-to-br ${
                  currentApp ? currentApp.color : 'from-[#10253a] to-[#08131f]'
                } border border-white/10 flex items-center justify-between`}
              >
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-white/70">
                    {tvState.activeApp === 'LIVE_TV'
                      ? `Live TV • Channel ${String(tvState.channel).padStart(2, '0')}`
                      : currentApp?.name}
                  </div>
                  <div className="text-lg font-bold text-white mt-0.5">
                    {tvState.activeApp === 'HDMI1'
                      ? 'Input HDMI 1 Aktif'
                      : tvState.playing
                        ? 'Sedang Memutar...'
                        : 'Dijeda (Paused)'}
                  </div>
                  <div className="text-[11px] text-white/70 mt-1">
                    Tekan HOME untuk kembali • CH +/- ganti saluran
                  </div>
                </div>
                <div className="w-11 h-11 rounded-full bg-black/30 flex items-center justify-center border border-white/15">
                  {tvState.playing ? (
                    <Play className="w-5 h-5 text-white fill-white" />
                  ) : (
                    <Pause className="w-5 h-5 text-white" />
                  )}
                </div>
              </div>
            )}

            {tvState.screen === 'menu' && (
              <div className="my-auto bg-[#08111c]/90 border border-[#1E3652] rounded-xl p-3 max-w-xs">
                <div className="text-xs font-bold text-[#00E5FF] mb-1.5">Menu Pengaturan TV</div>
                {['Gambar: Standar HDR', 'Audio: Surround 5.1', 'Jaringan: Wi-Fi 5GHz', 'Wake-on-LAN: Aktif'].map(
                  (label, idx) => (
                    <div
                      key={label}
                      className={`text-[11px] px-2 py-1 rounded ${
                        idx === tvState.focusIdx % 4
                          ? 'bg-[#00C8FF]/20 text-[#00E5FF] font-semibold'
                          : 'text-[#8CA6BE]'
                      }`}
                    >
                      {label}
                    </div>
                  ),
                )}
              </div>
            )}

            {tvState.screen === 'input' && (
              <div className="my-auto bg-[#08111c]/90 border border-[#1E3652] rounded-xl p-3 max-w-xs">
                <div className="text-xs font-bold text-[#00E5FF] mb-1.5">Pilih Input / Source</div>
                {['HDMI 1 (eARC)', 'HDMI 2 (Console)', 'TV Digital (Antenna)', 'Screen Mirror'].map(
                  (label, idx) => (
                    <div
                      key={label}
                      className={`text-[11px] px-2 py-1 rounded ${
                        idx === tvState.focusIdx % 4
                          ? 'bg-[#00E59B]/20 text-[#00F5A0] font-semibold'
                          : 'text-[#8CA6BE]'
                      }`}
                    >
                      {label}
                    </div>
                  ),
                )}
              </div>
            )}

            {/* Bottom OSD Bar (Volume / Status) */}
            <div className="flex items-center justify-between gap-3">
              <div
                className={`text-[10px] font-mono px-2 py-0.5 rounded bg-black/50 text-[#00E5FF] transition-opacity ${
                  tvState.osdVisible ? 'opacity-100' : 'opacity-0'
                }`}
              >
                {tvState.osdText}
              </div>
              <div className="flex items-center gap-2 bg-black/50 px-2.5 py-1 rounded-full">
                {tvState.muted ? (
                  <VolumeX className="w-3.5 h-3.5 text-[#FF6B7A]" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[#00E59B]" />
                )}
                <div className="w-20 h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      tvState.muted ? 'bg-[#FF6B7A]' : 'bg-[#00E59B]'
                    }`}
                    style={{ width: `${tvState.muted ? 0 : tvState.volume}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono text-white w-5 text-right">
                  {tvState.muted ? '0' : tvState.volume}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
