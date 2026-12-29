import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildAppLaunchPacket,
  buildKeyPacket,
  buildWolPacket,
  IR_BRANDS,
  isValidMac,
  TV_MODE_LABELS,
  TV_MODES,
  type DiscoveredTv,
  type IrBrand,
  type QuickAppId,
  type RemoteKeyCode,
  type TvMode,
} from './src/lib/tvProtocols.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || process.env.BRIDGE_PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

interface BridgeState {
  mode: TvMode;
  irBrand: IrBrand;
  ip: string;
  tvName: string;
  connected: boolean;
  lgMuted: boolean;
  connectionNote: string;
  lastKey: string;
  seqId: number;
  history: Array<{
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
  }>;
}

const state: BridgeState = {
  mode: 'ANDROID_TV',
  irBrand: 'SAMSUNG',
  ip: '',
  tvName: '',
  connected: false,
  lgMuted: false,
  connectionNote: 'Status: Belum terhubung ke TV',
  lastKey: '-',
  seqId: 1,
  history: [],
};

// Note: Cloud container cannot perform LAN mDNS/SSDP multicast UDP discovery (239.255.255.250:1900).
// Returns clearly labelled local-scan simulation entries when requested from the web companion.
const SIMULATED_LAN_TVS: DiscoveredTv[] = [
  {
    name: 'Mi TV 4A (Ruang Tamu)',
    ip: '192.168.1.15',
    type: 'ANDROID_TV',
    discoveryProtocol: 'mDNS _androidtvremote2._tcp',
    portInfo: 'MiLink 6091 / TLS 6466',
  },
  {
    name: 'Samsung QLED 55" (Kamar)',
    ip: '192.168.1.24',
    type: 'SAMSUNG',
    discoveryProtocol: 'SSDP 239.255.255.250:1900',
    portInfo: 'WSS 8002 / WS 8001',
  },
  {
    name: 'LG OLED webOS (Keluarga)',
    ip: '192.168.1.31',
    type: 'LG',
    discoveryProtocol: 'SSDP 239.255.255.250:1900',
    portInfo: 'SSAP WS 3000',
  },
];

async function startServer() {
  const app = express();
  app.use(express.json());

  // Mirrors TvRemoteBridgeServer.kt GET /status
  app.get('/status', (_req, res) => {
    res.json({
      bridgeOk: true,
      connected: state.connected,
      tvName: state.tvName || TV_MODE_LABELS[state.mode],
      tvType: state.mode,
      ip: state.ip,
      irBrand: state.irBrand,
      connectionNote: state.connectionNote,
      lastKey: state.lastKey,
      history: state.history.slice(0, 20),
    });
  });

  // Mirrors TvRemoteBridgeServer.kt POST /key?code=...
  app.post('/key', (req, res) => {
    const code = String(req.query.code || req.body?.code || '').toUpperCase() as RemoteKeyCode;
    const source = (req.body?.source === 'watch' || req.body?.source === 'phone'
      ? req.body.source
      : 'http') as 'watch' | 'phone' | 'http';

    if (!code) {
      res.status(400).json({ ok: false, error: 'Kode tombol kosong' });
      return;
    }

    if (state.mode === 'LG' && code === 'MUTE') {
      state.lgMuted = !state.lgMuted;
    }

    const packet = buildKeyPacket(
      state.mode,
      code,
      state.ip,
      state.irBrand,
      state.seqId,
      state.lgMuted,
    );
    state.seqId += 2;
    state.lastKey = code;

    const ok = state.connected && !(state.mode === 'IR_BLASTER' && !packet.ir);
    const entry = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      time: new Date().toLocaleTimeString('id-ID', { hour12: false }),
      source,
      key: code,
      transport: packet.transport,
      endpoint: packet.endpoint,
      payload: packet.payload,
      ok,
      carrierHz: packet.ir?.carrierHz,
      pulses: packet.ir?.pulses,
    };
    state.history.unshift(entry);
    if (state.history.length > 40) state.history.length = 40;

    res.json({
      ok,
      tvName: state.tvName || TV_MODE_LABELS[state.mode],
      error: ok
        ? ''
        : state.mode === 'IR_BLASTER' && !packet.ir
          ? `Tombol ${code} tidak ada di profil ${state.irBrand}`
          : 'TV belum terhubung',
      packet: entry,
    });
  });

  app.get('/api/scan', (_req, res) => {
    res.json({
      simulated: true,
      note: 'Scan UDP mDNS/SSDP LAN tidak dapat menjangkau Wi-Fi lokal dari browser/server cloud — menampilkan perangkat simulasi untuk uji protokol.',
      tvs: SIMULATED_LAN_TVS,
    });
  });

  app.post('/api/mode', (req, res) => {
    const mode = String(req.body?.mode || '') as TvMode;
    const irBrand = req.body?.irBrand ? (String(req.body.irBrand) as IrBrand) : state.irBrand;
    if (!TV_MODES.includes(mode)) {
      res.status(400).json({ ok: false, error: 'Mode tidak dikenal' });
      return;
    }
    state.mode = mode;
    if (IR_BRANDS.includes(irBrand)) {
      state.irBrand = irBrand;
    }
    if (mode === 'IR_BLASTER') {
      state.connected = true;
      state.tvName = `IR ${state.irBrand}`;
      state.connectionNote = `IR Blaster aktif (${state.irBrand}) — simulasi pulsa 38/40 kHz siap!`;
    } else {
      state.connected = false;
      state.tvName = '';
      state.connectionNote = `Mode: ${TV_MODE_LABELS[mode]} — tap HUBUNGKAN untuk mulai`;
    }
    res.json({ ok: true, state });
  });

  app.post('/api/connect', (req, res) => {
    const mode = (TV_MODES.includes(req.body?.mode) ? req.body.mode : state.mode) as TvMode;
    const ip = String(req.body?.ip || '').trim();
    const tvName = String(req.body?.tvName || '').trim();
    const irBrand = IR_BRANDS.includes(req.body?.irBrand) ? (req.body.irBrand as IrBrand) : state.irBrand;

    state.mode = mode;
    state.irBrand = irBrand;

    if (mode === 'IR_BLASTER') {
      state.connected = true;
      state.tvName = `IR ${irBrand}`;
      state.connectionNote = `IR Blaster aktif (${irBrand}) — arahkan HP ke TV (mode simulasi web)`;
      res.json({ ok: true, needsPairing: false, tvName: state.tvName, message: state.connectionNote });
      return;
    }

    if (!ip) {
      res.status(400).json({ ok: false, error: 'Scan Wi-Fi atau ketik IP TV dulu' });
      return;
    }

    state.ip = ip;
    state.tvName = tvName || `${mode} (${ip})`;

    if (mode === 'ANDROID_TV' && req.body?.forcePairing) {
      state.connected = false;
      state.connectionNote = `Meminta kode pairing 6 karakter di layar TV (${ip})...`;
      res.json({ ok: false, needsPairing: true, tvName: state.tvName, message: state.connectionNote });
      return;
    }

    state.connected = true;
    state.connectionNote =
      mode === 'ANDROID_TV'
        ? `TERHUBUNG via MiLink (${ip}) — Tanpa PIN, siap dikontrol! (simulasi web)`
        : mode === 'SAMSUNG'
          ? `Samsung TV (${ip}) siap dikontrol via WSS 8002 (simulasi web)`
          : `LG webOS TV (${ip}) siap dikontrol via SSAP 3000 (simulasi web)`;

    res.json({ ok: true, needsPairing: false, tvName: state.tvName, message: state.connectionNote });
  });

  app.post('/api/pair', (req, res) => {
    const pin = String(req.body?.pin || '').trim().toUpperCase();
    if (!/^[0-9A-F]{6}$/.test(pin)) {
      res.status(400).json({ ok: false, error: 'Kode PIN harus 6 karakter hex (contoh: A1B2C3)' });
      return;
    }
    state.connected = true;
    state.connectionNote = `Pairing Android TV v2 berhasil (${state.ip}, PIN ${pin}) — siap dikontrol! (simulasi web)`;
    res.json({ ok: true, tvName: state.tvName, message: state.connectionNote });
  });

  app.post('/api/launch', (req, res) => {
    const appId = String(req.body?.app || '').toUpperCase() as QuickAppId;
    const validApps: QuickAppId[] = ['YOUTUBE', 'NETFLIX', 'SPOTIFY', 'PRIME', 'HDMI1'];
    if (!validApps.includes(appId)) {
      res.status(400).json({ ok: false, error: 'Aplikasi tidak dikenal' });
      return;
    }
    const packet = buildAppLaunchPacket(state.mode, appId, state.ip);
    const ok = state.connected && state.mode !== 'IR_BLASTER';
    const entry = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      time: new Date().toLocaleTimeString('id-ID', { hour12: false }),
      source: 'phone' as const,
      key: `APP_${appId}`,
      transport: packet.transport,
      endpoint: packet.endpoint,
      payload: packet.payload,
      ok,
    };
    state.lastKey = `APP_${appId}`;
    state.history.unshift(entry);
    if (state.history.length > 40) state.history.length = 40;
    res.json({
      ok,
      error: ok
        ? ''
        : state.mode === 'IR_BLASTER'
          ? 'Quick App hanya tersedia untuk Smart TV Wi-Fi'
          : 'TV belum terhubung',
      packet: entry,
    });
  });

  app.post('/api/wol', (req, res) => {
    const mac = String(req.body?.mac || '').trim();
    if (!isValidMac(mac)) {
      res.status(400).json({ ok: false, error: 'Format MAC tidak valid (contoh: AA:BB:CC:DD:EE:FF)' });
      return;
    }
    const packet = buildWolPacket(mac);
    const entry = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      time: new Date().toLocaleTimeString('id-ID', { hour12: false }),
      source: 'phone' as const,
      key: 'WOL_MAGIC',
      transport: packet.transport,
      endpoint: packet.endpoint,
      payload: packet.payload,
      ok: true,
    };
    state.lastKey = 'WOL_MAGIC';
    state.history.unshift(entry);
    if (state.history.length > 40) state.history.length = 40;
    res.json({ ok: true, message: `Magic packet WoL dikirim ke ${mac.toUpperCase()} (simulasi web)`, packet: entry });
  });

  app.post('/api/clear-history', (_req, res) => {
    state.history = [];
    res.json({ ok: true });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, host: '0.0.0.0', port: PORT },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Amazfit Smart TV Remote bridge & web app listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
