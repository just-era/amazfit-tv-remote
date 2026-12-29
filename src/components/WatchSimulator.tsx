import React, { useState } from 'react';
import { WATCH_MODELS, type WatchModel } from '../lib/watchModels';
import type { RemoteKeyCode } from '../lib/tvProtocols';

interface WatchSimulatorProps {
  connected: boolean;
  statusText: string;
  onSendKey: (code: RemoteKeyCode, source: 'watch') => void;
}

export const WatchSimulator: React.FC<WatchSimulatorProps> = ({
  connected,
  statusText,
  onSendKey,
}) => {
  const [selectedId, setSelectedId] = useState<string>('balance');
  const [tab, setTab] = useState<'dpad' | 'media'>('dpad');
  const [buzzing, setBuzzing] = useState(false);

  const model: WatchModel =
    WATCH_MODELS.find((m) => m.id === selectedId) || WATCH_MODELS[0];

  const handlePress = (code: RemoteKeyCode) => {
    setBuzzing(true);
    window.setTimeout(() => setBuzzing(false), 120);
    onSendKey(code, 'watch');
  };

  const handleCrownWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) < 4) return;
    handlePress(e.deltaY < 0 ? 'VOL_UP' : 'VOL_DOWN');
  };

  const isWearOs = model.os === 'Wear OS';
  const isSquare = model.shape === 'square';
  const statusColor = connected ? '#00E5FF' : '#FFCC44';

  return (
    <div className="flex flex-col items-center">
      {/* Model Selector */}
      <div className="w-full mb-4 bg-[#0E1A2A] rounded-2xl p-3 border border-[#1B2F47]">
        <div className="flex items-center justify-between gap-2 mb-2">
          <label
            htmlFor="watch-model"
            className="text-xs font-semibold tracking-wide text-[#88E5FF] uppercase"
          >
            Model Jam ({WATCH_MODELS.length - 1} Amazfit + Wear OS)
          </label>
          <span className="text-[11px] text-[#8CA6BE]">
            {model.os} • {model.designWidth}px • {isSquare ? 'Square' : 'Round'}
          </span>
        </div>
        <select
          id="watch-model"
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="w-full bg-[#060D17] text-white text-sm rounded-xl px-3 py-2 border border-[#213B59] focus:outline-none focus:border-[#00D4FF]"
        >
          <optgroup label="Amazfit (Zepp OS 3.0+)">
            {WATCH_MODELS.filter((m) => m.os !== 'Wear OS').map((m) => (
              <option key={m.id} value={m.id}>
                Amazfit {m.name} ({m.designWidth}px {m.shape})
              </option>
            ))}
          </optgroup>
          <optgroup label="Android Watch">
            <option value="wear-os">Wear OS Companion (454px round)</option>
          </optgroup>
        </select>
      </div>

      {/* Physical Watch Bezel */}
      <div
        onWheel={handleCrownWheel}
        title="Scroll pada jam untuk mensimulasikan putaran Digital Crown (VOL + / -)"
        className={`relative flex items-center justify-center transition-transform duration-75 ${
          buzzing ? 'scale-[0.985]' : 'scale-100'
        }`}
        style={{
          width: isSquare ? 316 : 340,
          height: isSquare ? 364 : 340,
          borderRadius: isSquare ? 64 : 9999,
          background: 'linear-gradient(145deg, #273242, #0d131c)',
          boxShadow: buzzing
            ? '0 0 0 4px rgba(0, 229, 255, 0.35), 0 22px 48px rgba(0,0,0,0.65)'
            : '0 0 0 2px rgba(255,255,255,0.08), 0 22px 48px rgba(0,0,0,0.65)',
          padding: 16,
        }}
      >
        {/* Digital Crown */}
        <div
          className="absolute -right-2 top-1/3 w-2.5 h-12 rounded-r-md bg-gradient-to-b from-[#3c4b61] to-[#1a222d] border border-white/10"
          aria-hidden="true"
        />

        {/* Pure AMOLED Watch Screen (#000000 matching watch-zepp/page/index.js) */}
        <div
          className="w-full h-full bg-black overflow-hidden flex flex-col items-center justify-between py-4 px-4 select-none"
          style={{
            borderRadius: isSquare ? 48 : 9999,
            border: '1px solid rgba(255,255,255,0.06)',
          }}
        >
          {isWearOs ? (
            /* Exact WearTvRemoteActivity.kt layout */
            <div className="w-full h-full flex flex-col justify-center gap-2 px-3">
              <div className="text-center text-xs font-semibold text-[#00D4FF] truncate mb-1">
                {statusText}
              </div>
              {tab === 'dpad' ? (
                <>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() => handlePress('POWER')}
                      className="h-11 rounded-2xl bg-[#7A1622] hover:bg-[#9c1d2d] text-white text-xs font-semibold"
                    >
                      ⏻
                    </button>
                    <button
                      onClick={() => handlePress('UP')}
                      className="h-11 rounded-2xl bg-[#152333] hover:bg-[#233a54] text-white text-sm"
                    >
                      ▲
                    </button>
                    <button
                      onClick={() => setTab('media')}
                      className="h-11 rounded-2xl bg-[#103044] hover:bg-[#194966] text-[#00E5FF] text-xs font-semibold"
                    >
                      VOL
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() => handlePress('LEFT')}
                      className="h-11 rounded-2xl bg-[#152333] hover:bg-[#233a54] text-white text-sm"
                    >
                      ◀
                    </button>
                    <button
                      onClick={() => handlePress('OK')}
                      className="h-11 rounded-2xl bg-[#00C8FF] hover:bg-[#00a8d6] text-[#041320] text-xs font-bold"
                    >
                      OK
                    </button>
                    <button
                      onClick={() => handlePress('RIGHT')}
                      className="h-11 rounded-2xl bg-[#152333] hover:bg-[#233a54] text-white text-sm"
                    >
                      ▶
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() => handlePress('BACK')}
                      className="h-11 rounded-2xl bg-[#152333] hover:bg-[#233a54] text-white text-xs"
                    >
                      ↩
                    </button>
                    <button
                      onClick={() => handlePress('DOWN')}
                      className="h-11 rounded-2xl bg-[#152333] hover:bg-[#233a54] text-white text-sm"
                    >
                      ▼
                    </button>
                    <button
                      onClick={() => handlePress('HOME')}
                      className="h-11 rounded-2xl bg-[#152333] hover:bg-[#233a54] text-white text-xs"
                    >
                      ⌂
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() => handlePress('POWER')}
                      className="h-11 rounded-2xl bg-[#7A1622] hover:bg-[#9c1d2d] text-white text-xs font-semibold"
                    >
                      ⏻
                    </button>
                    <button
                      onClick={() => handlePress('MUTE')}
                      className="h-11 rounded-2xl bg-[#152333] hover:bg-[#233a54] text-white text-[11px]"
                    >
                      MUTE
                    </button>
                    <button
                      onClick={() => setTab('dpad')}
                      className="h-11 rounded-2xl bg-[#103044] hover:bg-[#194966] text-[#00E5FF] text-xs font-semibold"
                    >
                      PAD
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() => handlePress('VOL_DOWN')}
                      className="h-11 rounded-2xl bg-[#152333] hover:bg-[#233a54] text-white text-[11px]"
                    >
                      VOL-
                    </button>
                    <button
                      onClick={() => handlePress('PLAY_PAUSE')}
                      className="h-11 rounded-2xl bg-[#00C8FF] hover:bg-[#00a8d6] text-[#041320] text-xs font-bold"
                    >
                      ⏯
                    </button>
                    <button
                      onClick={() => handlePress('VOL_UP')}
                      className="h-11 rounded-2xl bg-[#152333] hover:bg-[#233a54] text-white text-[11px]"
                    >
                      VOL+
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() => handlePress('CH_DOWN')}
                      className="h-11 rounded-2xl bg-[#152333] hover:bg-[#233a54] text-white text-[11px]"
                    >
                      CH-
                    </button>
                    <button
                      onClick={() => handlePress('PREV')}
                      className="h-11 rounded-2xl bg-[#152333] hover:bg-[#233a54] text-white text-xs"
                    >
                      ⏮
                    </button>
                    <button
                      onClick={() => handlePress('CH_UP')}
                      className="h-11 rounded-2xl bg-[#152333] hover:bg-[#233a54] text-white text-[11px]"
                    >
                      CH+
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            /* Exact watch-zepp/page/index.js layout */
            <>
              {/* Status label */}
              <div
                className="text-[11px] font-semibold tracking-wide text-center truncate w-44 mt-1"
                style={{ color: statusColor }}
              >
                {statusText.slice(0, 18)}
              </div>

              {/* Top Pills: POWER + Tab Switch */}
              <div className="flex items-center justify-center gap-2.5 w-full">
                <button
                  onClick={() => handlePress('POWER')}
                  className="px-4 h-8 rounded-full bg-[#5C1118] active:bg-[#B81D2B] hover:bg-[#7A1822] text-[#FF6B7A] text-[11px] font-semibold tracking-wide transition-colors"
                >
                  POWER
                </button>
                <button
                  onClick={() => setTab(tab === 'dpad' ? 'media' : 'dpad')}
                  className="px-3.5 h-8 rounded-full bg-[#102A3D] active:bg-[#1C4A6B] hover:bg-[#163851] text-[#00E5FF] text-[11px] font-semibold tracking-wide transition-colors"
                >
                  {tab === 'dpad' ? 'VOL / CH' : 'D-PAD'}
                </button>
              </div>

              {tab === 'dpad' ? (
                /* Circular D-Pad + OK */
                <div className="relative w-44 h-44 flex items-center justify-center my-0.5">
                  <button
                    onClick={() => handlePress('UP')}
                    aria-label="Up"
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-14 h-11 rounded-2xl bg-[#132030] active:bg-[#008FB3] hover:bg-[#1B2D44] text-white text-lg flex items-center justify-center transition-colors"
                  >
                    ▲
                  </button>
                  <button
                    onClick={() => handlePress('DOWN')}
                    aria-label="Down"
                    className="absolute bottom-0 left-1/2 -translate-x-1/2 w-14 h-11 rounded-2xl bg-[#132030] active:bg-[#008FB3] hover:bg-[#1B2D44] text-white text-lg flex items-center justify-center transition-colors"
                  >
                    ▼
                  </button>
                  <button
                    onClick={() => handlePress('LEFT')}
                    aria-label="Left"
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-11 h-14 rounded-2xl bg-[#132030] active:bg-[#008FB3] hover:bg-[#1B2D44] text-white text-lg flex items-center justify-center transition-colors"
                  >
                    ◀
                  </button>
                  <button
                    onClick={() => handlePress('RIGHT')}
                    aria-label="Right"
                    className="absolute right-0 top-1/2 -translate-y-1/2 w-11 h-14 rounded-2xl bg-[#132030] active:bg-[#008FB3] hover:bg-[#1B2D44] text-white text-lg flex items-center justify-center transition-colors"
                  >
                    ▶
                  </button>
                  <button
                    onClick={() => handlePress('OK')}
                    className="w-16 h-16 rounded-full bg-[#00C8FF] active:bg-[#008AB3] hover:bg-[#26D2FF] text-[#041320] text-lg font-bold flex items-center justify-center shadow-lg shadow-cyan-500/20 transition-colors"
                  >
                    OK
                  </button>
                </div>
              ) : (
                /* Media / Volume / Channel Grid */
                <div className="grid grid-cols-3 gap-2 w-full px-2 my-1">
                  <button
                    onClick={() => handlePress('VOL_UP')}
                    className="h-16 rounded-2xl bg-[#103044] active:bg-[#0099CC] hover:bg-[#17435E] text-[#00E5FF] text-xs font-bold transition-colors"
                  >
                    VOL +
                  </button>
                  <button
                    onClick={() => handlePress('MUTE')}
                    className="h-16 rounded-2xl bg-[#2B1D28] active:bg-[#6E2A4A] hover:bg-[#3F293B] text-[#FF88AA] text-[11px] font-bold transition-colors"
                  >
                    MUTE
                  </button>
                  <button
                    onClick={() => handlePress('CH_UP')}
                    className="h-16 rounded-2xl bg-[#182534] active:bg-[#2D4866] hover:bg-[#22354A] text-white text-xs font-bold transition-colors"
                  >
                    CH +
                  </button>
                  <button
                    onClick={() => handlePress('VOL_DOWN')}
                    className="h-16 rounded-2xl bg-[#103044] active:bg-[#0099CC] hover:bg-[#17435E] text-[#00E5FF] text-xs font-bold transition-colors"
                  >
                    VOL -
                  </button>
                  <button
                    onClick={() => handlePress('PLAY_PAUSE')}
                    className="h-16 rounded-2xl bg-[#00C8FF] active:bg-[#008AB3] hover:bg-[#26D2FF] text-[#041320] text-xs font-bold transition-colors"
                  >
                    PLAY
                  </button>
                  <button
                    onClick={() => handlePress('CH_DOWN')}
                    className="h-16 rounded-2xl bg-[#182534] active:bg-[#2D4866] hover:bg-[#22354A] text-white text-xs font-bold transition-colors"
                  >
                    CH -
                  </button>
                </div>
              )}

              {/* Bottom Row */}
              <div className="flex items-center justify-center gap-3 w-full mb-1">
                {tab === 'dpad' ? (
                  <>
                    <button
                      onClick={() => handlePress('BACK')}
                      className="px-4 h-9 rounded-full bg-[#182534] active:bg-[#2A4059] hover:bg-[#22354A] text-[#D0E8FF] text-[11px] font-semibold transition-colors"
                    >
                      BACK
                    </button>
                    <button
                      onClick={() => handlePress('HOME')}
                      className="px-4 h-9 rounded-full bg-[#182534] active:bg-[#2A4059] hover:bg-[#22354A] text-[#D0E8FF] text-[11px] font-semibold transition-colors"
                    >
                      HOME
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => handlePress('PREV')}
                      className="px-3.5 h-9 rounded-full bg-[#162230] active:bg-[#273E57] hover:bg-[#203247] text-[#D0E8FF] text-[11px] font-semibold transition-colors"
                    >
                      ⏮ PREV
                    </button>
                    <button
                      onClick={() => handlePress('NEXT')}
                      className="px-3.5 h-9 rounded-full bg-[#162230] active:bg-[#273E57] hover:bg-[#203247] text-[#D0E8FF] text-[11px] font-semibold transition-colors"
                    >
                      NEXT ⏭
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Subtle watch deviceSource metadata footer */}
      <div className="mt-3 text-[11px] text-[#6C859C] text-center max-w-xs space-y-0.5">
        <div>
          {model.deviceSources.length > 0
            ? `deviceSource IDs: ${model.deviceSources.slice(0, 3).join(', ')}${model.deviceSources.length > 3 ? ` (+${model.deviceSources.length - 3})` : ''}`
            : 'Wearable MessageClient path: /tv_key'}
        </div>
        <div className="text-[#4E6982]">Scroll mouse di jam = putar Digital Crown (VOL +/-)</div>
      </div>
    </div>
  );
};
