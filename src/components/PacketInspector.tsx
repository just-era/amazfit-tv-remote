import React from 'react';
import { Trash2, Radio } from 'lucide-react';

export interface HistoryEntry {
  id: number;
  time: string;
  source: 'watch' | 'phone' | 'http';
  key: string;
  transport: string;
  endpoint: string;
  payload: string;
  ok: boolean;
  carrierHz?: number;
  pulses?: number[];
}

interface PacketInspectorProps {
  history: HistoryEntry[];
  onClear: () => void;
}

function buildPulseSvgPoints(pulses: number[]): string {
  const width = 420;
  const highY = 10;
  const lowY = 38;
  const totalUs = pulses.reduce((sum, p) => sum + p, 0) || 1;
  let x = 0;
  const points: string[] = [`0,${lowY}`];

  pulses.slice(0, 68).forEach((dur, idx) => {
    const isMark = idx % 2 === 0;
    const y = isMark ? highY : lowY;
    const nextX = Math.min(width, x + (dur / totalUs) * width);
    points.push(`${x.toFixed(1)},${y}`, `${nextX.toFixed(1)},${y}`);
    x = nextX;
  });
  points.push(`${width},${lowY}`);
  return points.join(' ');
}

export const PacketInspector: React.FC<PacketInspectorProps> = ({
  history,
  onClear,
}) => {
  const latest = history[0];

  return (
    <div className="bg-[#0C1624] rounded-2xl p-4 border border-[#1B2F47] flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Radio className="w-4 h-4 text-[#00D4FF]" />
          <h2 className="text-sm font-semibold text-white">
            Protokol &amp; Log Sinyal TV
          </h2>
        </div>
        {history.length > 0 && (
          <button
            onClick={onClear}
            className="flex items-center gap-1 text-xs text-[#8CA6BE] hover:text-white px-2 py-1 rounded-lg bg-[#132030]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Bersihkan
          </button>
        )}
      </div>

      {!latest ? (
        <div className="text-xs text-[#6C859C] bg-[#060D17] rounded-xl p-4 border border-[#132236] text-center">
          Tekan tombol pada remote jam atau HP untuk melihat frame biner MiLink, JSON Samsung/LG, atau pulsa IR Blaster.
        </div>
      ) : (
        <>
          <div className="bg-[#060D17] rounded-xl p-3 border border-[#132236]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-semibold text-[#00E5FF]">
                {latest.transport}
              </span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  latest.ok
                    ? 'bg-[#0E2D26] text-[#00F5A0]'
                    : 'bg-[#3B2A12] text-[#FFCC44]'
                }`}
              >
                {latest.key} • {latest.ok ? 'TERKIRIM' : 'BELUM TERHUBUNG'}
              </span>
            </div>
            <div className="text-[11px] text-[#8CA6BE] mb-2 font-mono break-all">
              {latest.endpoint}
            </div>
            <pre className="text-[11px] leading-relaxed text-[#D0E8FF] font-mono whitespace-pre-wrap break-all bg-[#0A1422] p-2.5 rounded-lg border border-[#15283F] max-h-40 overflow-auto">
              {latest.payload}
            </pre>

            {latest.pulses && latest.pulses.length > 0 && (
              <div className="mt-2.5 pt-2 border-t border-[#15283F]">
                <div className="text-[11px] text-[#88E5FF] mb-1">
                  Gelombang IR ({(latest.carrierHz || 38000) / 1000} kHz • {latest.pulses.length} transisi μs)
                </div>
                <svg
                  viewBox="0 0 420 46"
                  className="w-full h-12 bg-[#040910] rounded-lg border border-[#15283F]"
                  preserveAspectRatio="none"
                >
                  <polyline
                    fill="none"
                    stroke="#00E59B"
                    strokeWidth="1.8"
                    points={buildPulseSvgPoints(latest.pulses)}
                  />
                </svg>
              </div>
            )}
          </div>

          <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
            {history.slice(0, 10).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between text-[11px] bg-[#0F1B2B] rounded-lg px-2.5 py-1.5 border border-[#17283D]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[#6C859C] font-mono">{item.time}</span>
                  <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-[#14263B] text-[#88E5FF]">
                    {item.source}
                  </span>
                  <span className="font-semibold text-white truncate">{item.key}</span>
                </div>
                <span className={item.ok ? 'text-[#00F5A0]' : 'text-[#FFCC44]'}>
                  {item.ok ? 'OK' : 'WAIT'}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
