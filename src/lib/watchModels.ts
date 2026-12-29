export type WatchShape = 'round' | 'square';

export interface WatchModel {
  id: string;
  name: string;
  designWidth: number;
  shape: WatchShape;
  deviceSources: number[];
  os: 'Zepp OS 3.0+' | 'Wear OS';
}

// Directly sourced from watch-zepp/app.json (28 Amazfit models) + Wear OS companion
export const WATCH_MODELS: WatchModel[] = [
  { id: 'balance', name: 'Balance', designWidth: 480, shape: 'round', deviceSources: [8519936, 8519937, 8519939], os: 'Zepp OS 3.0+' },
  { id: 'balance-2', name: 'Balance 2', designWidth: 480, shape: 'round', deviceSources: [9568512, 9568513, 9568515, 9572608, 9572609, 9572611], os: 'Zepp OS 3.0+' },
  { id: 'balance-2-xt', name: 'Balance 2 XT', designWidth: 480, shape: 'round', deviceSources: [10486016, 10486017, 10486019], os: 'Zepp OS 3.0+' },
  { id: 'balance-3', name: 'Balance 3', designWidth: 480, shape: 'round', deviceSources: [11141376, 11141377, 11141379, 11145472, 11145473, 11145475], os: 'Zepp OS 3.0+' },
  { id: 'balance-ultra', name: 'Balance Ultra', designWidth: 480, shape: 'round', deviceSources: [11075840, 11075841, 11092224, 11092225], os: 'Zepp OS 3.0+' },
  { id: 't-rex-ultra', name: 'T-Rex Ultra', designWidth: 454, shape: 'round', deviceSources: [6553856, 6553857], os: 'Zepp OS 3.0+' },
  { id: 't-rex-3', name: 'T-Rex 3', designWidth: 480, shape: 'round', deviceSources: [8716544, 8716545, 8716547], os: 'Zepp OS 3.0+' },
  { id: 't-rex-3-pro', name: 'T-Rex 3 Pro', designWidth: 480, shape: 'round', deviceSources: [10551552, 10551553, 10551555], os: 'Zepp OS 3.0+' },
  { id: 't-rex-3-pro-44mm', name: 'T-Rex 3 Pro 44mm', designWidth: 466, shape: 'round', deviceSources: [10682624, 10682625, 10682627], os: 'Zepp OS 3.0+' },
  { id: 't-rex-ultra-2', name: 'T-Rex Ultra 2', designWidth: 480, shape: 'round', deviceSources: [10879232, 10879233, 10879235], os: 'Zepp OS 3.0+' },
  { id: 't-rex-dual-solar', name: 'T-Rex Dual Solar', designWidth: 466, shape: 'round', deviceSources: [11403520, 11403521], os: 'Zepp OS 3.0+' },
  { id: 'cheetah-round', name: 'Cheetah Round', designWidth: 454, shape: 'round', deviceSources: [8192256, 8192257], os: 'Zepp OS 3.0+' },
  { id: 'cheetah-pro', name: 'Cheetah Pro', designWidth: 480, shape: 'round', deviceSources: [8126720, 8126721, 8126727], os: 'Zepp OS 3.0+' },
  { id: 'cheetah-square', name: 'Cheetah Square', designWidth: 390, shape: 'square', deviceSources: [8257792, 8257793], os: 'Zepp OS 3.0+' },
  { id: 'cheetah-2-pro', name: 'Cheetah 2 Pro', designWidth: 466, shape: 'round', deviceSources: [11010304, 11010305, 11010307], os: 'Zepp OS 3.0+' },
  { id: 'cheetah-2-ultra', name: 'Cheetah 2 Ultra', designWidth: 480, shape: 'round', deviceSources: [9961728, 9961729, 9978112, 9978113], os: 'Zepp OS 3.0+' },
  { id: 'active', name: 'Active', designWidth: 390, shape: 'square', deviceSources: [8323328, 8323329], os: 'Zepp OS 3.0+' },
  { id: 'active-edge', name: 'Active Edge', designWidth: 360, shape: 'round', deviceSources: [8388864, 8388865], os: 'Zepp OS 3.0+' },
  { id: 'active-2-round', name: 'Active 2 Round', designWidth: 466, shape: 'round', deviceSources: [8913152, 8913153, 8913155, 8913159, 10092800, 10092801, 10092803, 10092807, 10617091], os: 'Zepp OS 3.0+' },
  { id: 'active-2-square', name: 'Active 2 Square', designWidth: 390, shape: 'square', deviceSources: [10223872, 10223873, 10223875], os: 'Zepp OS 3.0+' },
  { id: 'active-max', name: 'Active Max', designWidth: 480, shape: 'round', deviceSources: [10813697, 10813699], os: 'Zepp OS 3.0+' },
  { id: 'active-3-premium', name: 'Active 3 Premium', designWidth: 466, shape: 'round', deviceSources: [10944768, 10944769, 10944771, 10948867], os: 'Zepp OS 3.0+' },
  { id: 'gtr-4', name: 'GTR 4', designWidth: 466, shape: 'round', deviceSources: [7930112, 7930113, 7864577], os: 'Zepp OS 3.0+' },
  { id: 'gts-4', name: 'GTS 4', designWidth: 390, shape: 'square', deviceSources: [7995648, 7995649], os: 'Zepp OS 3.0+' },
  { id: 'falcon', name: 'Falcon', designWidth: 416, shape: 'round', deviceSources: [414, 415], os: 'Zepp OS 3.0+' },
  { id: 'bip-5-unity', name: 'Bip 5 Unity', designWidth: 320, shape: 'square', deviceSources: [8782081, 8782088, 8782089], os: 'Zepp OS 3.0+' },
  { id: 'bip-6', name: 'Bip 6', designWidth: 390, shape: 'square', deviceSources: [9765120, 9765121, 10158337], os: 'Zepp OS 3.0+' },
  { id: 'bip-max', name: 'Bip Max', designWidth: 432, shape: 'square', deviceSources: [11206915], os: 'Zepp OS 3.0+' },
  { id: 'wear-os', name: 'Wear OS Companion', designWidth: 454, shape: 'round', deviceSources: [], os: 'Wear OS' },
];
