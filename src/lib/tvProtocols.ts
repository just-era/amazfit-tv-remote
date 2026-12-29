export type TvMode = 'ANDROID_TV' | 'SAMSUNG' | 'LG' | 'IR_BLASTER';

export type IrBrand =
  | 'SAMSUNG'
  | 'LG'
  | 'XIAOMI / MI TV'
  | 'SONY'
  | 'POLYTRON / TCL';

export type RemoteKeyCode =
  | 'POWER'
  | 'UP'
  | 'DOWN'
  | 'LEFT'
  | 'RIGHT'
  | 'OK'
  | 'BACK'
  | 'HOME'
  | 'VOL_UP'
  | 'VOL_DOWN'
  | 'MUTE'
  | 'CH_UP'
  | 'CH_DOWN'
  | 'PLAY_PAUSE'
  | 'PREV'
  | 'NEXT'
  | 'MENU'
  | 'INPUT';

export type QuickAppId = 'YOUTUBE' | 'NETFLIX' | 'SPOTIFY' | 'PRIME' | 'HDMI1';

export const TV_MODES: TvMode[] = ['ANDROID_TV', 'SAMSUNG', 'LG', 'IR_BLASTER'];

export const TV_MODE_LABELS: Record<TvMode, string> = {
  ANDROID_TV: 'Android TV / Google TV / Mi TV',
  SAMSUNG: 'Samsung Smart TV (Tizen)',
  LG: 'LG Smart TV (webOS)',
  IR_BLASTER: 'IR Blaster HP (Xiaomi/Redmi)',
};

export const IR_BRANDS: IrBrand[] = [
  'SAMSUNG',
  'LG',
  'XIAOMI / MI TV',
  'SONY',
  'POLYTRON / TCL',
];

export interface DiscoveredTv {
  name: string;
  ip: string;
  type: Exclude<TvMode, 'IR_BLASTER'>;
  discoveryProtocol: string;
  portInfo: string;
}

// Mirrors MiLinkClient.kt mapAndroidKeyCode
export const ANDROID_KEY_CODES: Record<RemoteKeyCode, number> = {
  UP: 19,
  DOWN: 20,
  LEFT: 21,
  RIGHT: 22,
  OK: 23,
  BACK: 4,
  HOME: 3,
  VOL_UP: 24,
  VOL_DOWN: 25,
  MUTE: 164,
  POWER: 26,
  CH_UP: 166,
  CH_DOWN: 167,
  PLAY_PAUSE: 85,
  PREV: 88,
  NEXT: 87,
  MENU: 82,
  INPUT: 178,
};

// Mirrors SamsungLgTvClient.kt mapSamsungKey
export const SAMSUNG_KEYS: Record<RemoteKeyCode, string> = {
  UP: 'KEY_UP',
  DOWN: 'KEY_DOWN',
  LEFT: 'KEY_LEFT',
  RIGHT: 'KEY_RIGHT',
  OK: 'KEY_ENTER',
  BACK: 'KEY_RETURN',
  HOME: 'KEY_HOME',
  VOL_UP: 'KEY_VOLUP',
  VOL_DOWN: 'KEY_VOLDOWN',
  MUTE: 'KEY_MUTE',
  POWER: 'KEY_POWER',
  CH_UP: 'KEY_CHUP',
  CH_DOWN: 'KEY_CHDOWN',
  PLAY_PAUSE: 'KEY_PLAY_PAUSE',
  PREV: 'KEY_REWIND',
  NEXT: 'KEY_FF',
  MENU: 'KEY_MENU',
  INPUT: 'KEY_SOURCE',
};

// Mirrors SamsungLgTvClient.kt sendLgKey
export const LG_SSAP_URIS: Partial<Record<RemoteKeyCode, string>> = {
  VOL_UP: 'ssap://audio/volumeUp',
  VOL_DOWN: 'ssap://audio/volumeDown',
  MUTE: 'ssap://audio/setMute',
  POWER: 'ssap://system/turnOff',
  CH_UP: 'ssap://tv/channelUp',
  CH_DOWN: 'ssap://tv/channelDown',
  PLAY_PAUSE: 'ssap://media.controls/play',
  PREV: 'ssap://media.controls/rewind',
  NEXT: 'ssap://media.controls/fastForward',
};

export const LG_POINTER_BUTTONS: Partial<Record<RemoteKeyCode, string>> = {
  UP: 'UP',
  DOWN: 'DOWN',
  LEFT: 'LEFT',
  RIGHT: 'RIGHT',
  OK: 'ENTER',
  BACK: 'BACK',
  HOME: 'HOME',
  MENU: 'MENU',
  INPUT: 'LIST',
};

// Mirrors IrBlasterClient.kt exact command tables
const IR_SAMSUNG: Record<RemoteKeyCode, number> = {
  POWER: 0x02,
  VOL_UP: 0x07,
  VOL_DOWN: 0x0b,
  MUTE: 0x0f,
  CH_UP: 0x12,
  CH_DOWN: 0x10,
  UP: 0x60,
  DOWN: 0x61,
  LEFT: 0x65,
  RIGHT: 0x62,
  OK: 0x68,
  BACK: 0x58,
  HOME: 0x79,
  PLAY_PAUSE: 0x47,
  PREV: 0x45,
  NEXT: 0x48,
  MENU: 0x1a,
  INPUT: 0x01,
};

const IR_LG: Record<RemoteKeyCode, number> = {
  POWER: 0x08,
  VOL_UP: 0x02,
  VOL_DOWN: 0x03,
  MUTE: 0x09,
  CH_UP: 0x00,
  CH_DOWN: 0x01,
  UP: 0x40,
  DOWN: 0x41,
  LEFT: 0x07,
  RIGHT: 0x06,
  OK: 0x44,
  BACK: 0x28,
  HOME: 0x7c,
  PLAY_PAUSE: 0xb0,
  PREV: 0x8f,
  NEXT: 0x8e,
  MENU: 0x43,
  INPUT: 0x0b,
};

const IR_XIAOMI: Partial<Record<RemoteKeyCode, number>> = {
  POWER: 0x0a,
  VOL_UP: 0x1a,
  VOL_DOWN: 0x1e,
  MUTE: 0x0f,
  UP: 0x06,
  DOWN: 0x07,
  LEFT: 0x08,
  RIGHT: 0x09,
  OK: 0x05,
  BACK: 0x04,
  HOME: 0x03,
  PLAY_PAUSE: 0x05,
  CH_UP: 0x06,
  CH_DOWN: 0x07,
};

const IR_SONY: Partial<Record<RemoteKeyCode, number>> = {
  POWER: 0x15,
  VOL_UP: 0x12,
  VOL_DOWN: 0x13,
  MUTE: 0x14,
  CH_UP: 0x10,
  CH_DOWN: 0x11,
  UP: 0x74,
  DOWN: 0x75,
  LEFT: 0x34,
  RIGHT: 0x33,
  OK: 0x65,
  BACK: 0x62,
  HOME: 0x60,
  PLAY_PAUSE: 0x32,
  INPUT: 0x25,
};

const IR_POLYTRON: Partial<Record<RemoteKeyCode, number>> = {
  POWER: 0x12,
  VOL_UP: 0x1a,
  VOL_DOWN: 0x1e,
  MUTE: 0x10,
  CH_UP: 0x1b,
  CH_DOWN: 0x1f,
  UP: 0x42,
  DOWN: 0x43,
  LEFT: 0x44,
  RIGHT: 0x45,
  OK: 0x46,
  BACK: 0x47,
  HOME: 0x48,
  PLAY_PAUSE: 0x49,
};

function writeInt32BE(target: number[], value: number) {
  target.push((value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff);
}

function writeInt64ZeroBE(target: number[]) {
  target.push(0, 0, 0, 0, 0, 0, 0, 0);
}

function toHex(bytes: number[]): string {
  return bytes.map((b) => (b & 0xff).toString(16).padStart(2, '0').toUpperCase()).join(' ');
}

export function buildMiLinkFrameHex(seqId: number, key: RemoteKeyCode, action: 0 | 1): string {
  const keyCode = ANDROID_KEY_CODES[key];
  const tlv: number[] = [];
  tlv.push(1); writeInt32BE(tlv, 0);
  tlv.push(2); writeInt32BE(tlv, action);
  tlv.push(3); writeInt32BE(tlv, keyCode);
  tlv.push(4); writeInt32BE(tlv, 0);
  tlv.push(5); writeInt32BE(tlv, 0);
  tlv.push(6); writeInt32BE(tlv, 0);
  tlv.push(7); writeInt64ZeroBE(tlv);
  tlv.push(8); writeInt64ZeroBE(tlv);
  tlv.push(10); writeInt32BE(tlv, -1);
  tlv.push(11); writeInt32BE(tlv, 0x101);

  const body: number[] = [];
  body.push(1); // code = 1 (send)
  writeInt32BE(body, seqId);
  body.push((tlv.length >>> 8) & 0xff, tlv.length & 0xff);
  body.push(...tlv);

  const frame: number[] = [];
  frame.push(4); // FRAME_KEY = 4
  frame.push((body.length >>> 8) & 0xff, body.length & 0xff);
  frame.push(...body);
  return toHex(frame);
}

export interface IrPulseResult {
  protocol: string;
  carrierHz: number;
  addressHex: string;
  commandHex: string;
  pulses: number[];
}

export function buildIrPulses(brand: IrBrand, key: RemoteKeyCode): IrPulseResult | null {
  if (brand === 'SAMSUNG') {
    const cmd = IR_SAMSUNG[key];
    if (cmd === undefined) return null;
    const pulses: number[] = [4500, 4500];
    const bytes = [0x07, 0x07, cmd & 0xff, (~cmd) & 0xff];
    for (const b of bytes) {
      for (let bit = 0; bit < 8; bit++) {
        pulses.push(560, ((b >> bit) & 1) === 1 ? 1690 : 560);
      }
    }
    pulses.push(560);
    return {
      protocol: 'Samsung 32-bit',
      carrierHz: 38000,
      addressHex: '0x0707',
      commandHex: `0x${cmd.toString(16).padStart(2, '0').toUpperCase()}`,
      pulses,
    };
  }

  if (brand === 'SONY') {
    const cmd = IR_SONY[key];
    if (cmd === undefined) return null;
    const addr = 0x01;
    const frame = ((addr & 0x1f) << 7) | (cmd & 0x7f);
    const pulses: number[] = [2400];
    for (let bit = 0; bit < 12; bit++) {
      pulses.push(600, ((frame >> bit) & 1) === 1 ? 1200 : 600);
    }
    return {
      protocol: 'Sony SIRC 12-bit',
      carrierHz: 40000,
      addressHex: '0x01',
      commandHex: `0x${cmd.toString(16).padStart(2, '0').toUpperCase()}`,
      pulses,
    };
  }

  const addr = brand === 'LG' ? 0x04 : brand === 'XIAOMI / MI TV' ? 0x86 : 0x00;
  const cmd =
    brand === 'LG'
      ? IR_LG[key]
      : brand === 'XIAOMI / MI TV'
        ? IR_XIAOMI[key]
        : IR_POLYTRON[key];
  if (cmd === undefined) return null;

  const pulses: number[] = [9000, 4500];
  const bytes = [addr & 0xff, (~addr) & 0xff, cmd & 0xff, (~cmd) & 0xff];
  for (const b of bytes) {
    for (let bit = 0; bit < 8; bit++) {
      pulses.push(560, ((b >> bit) & 1) === 1 ? 1690 : 560);
    }
  }
  pulses.push(560);
  return {
    protocol: 'NEC',
    carrierHz: 38000,
    addressHex: `0x${addr.toString(16).padStart(2, '0').toUpperCase()}`,
    commandHex: `0x${cmd.toString(16).padStart(2, '0').toUpperCase()}`,
    pulses,
  };
}

export interface KeyPacketPreview {
  transport: string;
  endpoint: string;
  payload: string;
  ir?: IrPulseResult | null;
}

export function buildKeyPacket(
  mode: TvMode,
  key: RemoteKeyCode,
  ip: string,
  irBrand: IrBrand,
  seqId: number,
  lgMuted = false,
): KeyPacketPreview {
  const targetIp = ip.trim() || '192.168.1.15';
  if (mode === 'ANDROID_TV') {
    return {
      transport: 'MiLink TCP / Android TV Remote v2',
      endpoint: `${targetIp}:6091 (fallback TLS 6466)`,
      payload: `ACTION_DOWN (keycode=${ANDROID_KEY_CODES[key]}):\n${buildMiLinkFrameHex(seqId, key, 0)}\nACTION_UP (keycode=${ANDROID_KEY_CODES[key]}):\n${buildMiLinkFrameHex(seqId + 1, key, 1)}`,
    };
  }
  if (mode === 'SAMSUNG') {
    return {
      transport: 'Samsung Tizen WebSocket',
      endpoint: `wss://${targetIp}:8002/api/v2/channels/samsung.remote.control`,
      payload: JSON.stringify(
        {
          method: 'ms.remote.control',
          params: {
            Cmd: 'Click',
            DataOfCmd: SAMSUNG_KEYS[key],
            Option: 'false',
            TypeOfRemote: 'SendRemoteKey',
          },
        },
        null,
        2,
      ),
    };
  }
  if (mode === 'LG') {
    const uri = LG_SSAP_URIS[key];
    if (uri) {
      const obj: Record<string, unknown> = {
        type: 'request',
        id: `k_${Date.now()}`,
        uri,
      };
      if (key === 'MUTE') obj.payload = { mute: lgMuted };
      return {
        transport: 'LG webOS SSAP WebSocket',
        endpoint: `ws://${targetIp}:3000`,
        payload: JSON.stringify(obj, null, 2),
      };
    }
    const ptr = LG_POINTER_BUTTONS[key] || key;
    return {
      transport: 'LG webOS Pointer Input Socket',
      endpoint: `ws://${targetIp}:3000/pointer`,
      payload: `type:button\\nname:${ptr}\\n\\n`,
    };
  }

  const ir = buildIrPulses(irBrand, key);
  return {
    transport: ir ? `ConsumerIrManager (${ir.protocol})` : 'ConsumerIrManager',
    endpoint: ir ? `${ir.carrierHz / 1000} kHz • addr=${ir.addressHex} cmd=${ir.commandHex}` : 'Key not mapped',
    payload: ir
      ? `pulses[${ir.pulses.length}] (μs): ${ir.pulses.slice(0, 18).join(', ')}${ir.pulses.length > 18 ? ', ...' : ''}`
      : `Tombol ${key} tidak tersedia di profil IR ${irBrand}`,
    ir,
  };
}

export function buildAppLaunchPacket(
  mode: TvMode,
  app: QuickAppId,
  ip: string,
): KeyPacketPreview {
  const targetIp = ip.trim() || '192.168.1.15';
  if (mode === 'SAMSUNG') {
    const samsungIds: Record<QuickAppId, string> = {
      YOUTUBE: '111299001912',
      NETFLIX: '3201907018807',
      SPOTIFY: '3201606009684',
      PRIME: '3201512006785',
      HDMI1: 'KEY_HDMI1',
    };
    return {
      transport: 'Samsung Tizen App Launch',
      endpoint: `wss://${targetIp}:8002/api/v2/channels/samsung.remote.control`,
      payload:
        app === 'HDMI1'
          ? JSON.stringify(
              {
                method: 'ms.remote.control',
                params: {
                  Cmd: 'Click',
                  DataOfCmd: 'KEY_HDMI1',
                  Option: 'false',
                  TypeOfRemote: 'SendRemoteKey',
                },
              },
              null,
              2,
            )
          : JSON.stringify(
              {
                method: 'ms.channel.emit',
                params: {
                  event: 'ed.apps.launch',
                  to: 'host',
                  data: { appId: samsungIds[app], action_type: 'DEEP_LINK' },
                },
              },
              null,
              2,
            ),
    };
  }
  if (mode === 'LG') {
    const lgIds: Record<QuickAppId, string> = {
      YOUTUBE: 'youtube.leanback.v4',
      NETFLIX: 'netflix',
      SPOTIFY: 'spotify-beehive',
      PRIME: 'amazon',
      HDMI1: 'com.webos.app.hdmi1',
    };
    return {
      transport: 'LG webOS Launcher',
      endpoint: `ws://${targetIp}:3000`,
      payload: JSON.stringify(
        {
          type: 'request',
          id: `app_${Date.now()}`,
          uri: 'ssap://system.launcher/launch',
          payload: { id: lgIds[app] },
        },
        null,
        2,
      ),
    };
  }
  const androidLinks: Record<QuickAppId, string> = {
    YOUTUBE: 'https://www.youtube.com/tv',
    NETFLIX: 'https://www.netflix.com',
    SPOTIFY: 'spotify://',
    PRIME: 'https://app.primevideo.com',
    HDMI1: 'content://android.media.tv/passthrough/hdmi1',
  };
  return {
    transport: 'Android TV Remote v2 App Link',
    endpoint: `tls://${targetIp}:6466 (RemoteAppLinkLaunchRequest)`,
    payload: JSON.stringify({ app_link: androidLinks[app] }, null, 2),
  };
}

export function isValidMac(mac: string): boolean {
  return /^([0-9A-Fa-f]{2}[:\-]){5}[0-9A-Fa-f]{2}$/.test(mac.trim());
}

export function buildWolPacket(mac: string): KeyPacketPreview {
  const clean = mac.trim().replace(/-/g, ':').toUpperCase();
  const octets = clean.split(':').join(' ');
  return {
    transport: 'Wake-on-LAN (Magic Packet)',
    endpoint: 'UDP 255.255.255.255:9 (102 bytes)',
    payload: `FF FF FF FF FF FF\n${octets} (×16)`,
  };
}
