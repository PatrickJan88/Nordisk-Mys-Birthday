export type CakeDesignId = 'gustavus' | 'daisy' | 'bear' | 'gingerbread';
export type CandleCount = 1 | 5 | 7 | 9;
export type CameraPreset = 'table' | 'closeup' | 'hearth' | 'tv' | 'window';

export interface SceneSnapshot {
  litCount: number;
  totalCandles: number;
  hasLitAny: boolean;
  matchLit: boolean;
  wishRevealed: boolean;
  hurraBeat: 0 | 1 | 2 | 3;
  webglError: string | null;
}

export interface SceneCallbacks {
  onStateChange: (snapshot: SceneSnapshot) => void;
  onWishTriggered: () => void;
}

export interface SceneController {
  setCakeDesign: (design: CakeDesignId) => void;
  setCandleCount: (count: CandleCount) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  setMuted: (muted: boolean) => void;
  toggleMatch: () => void;
  strikeMatch: () => void;
  putAwayMatch: () => void;
  lightAll: () => void;
  blowOutAll: () => void;
  resetWish: () => void;
  dispose: () => void;
}

export interface CakeDesignInfo {
  id: CakeDesignId;
  label: string;
  shortLabel: string;
  subtitle: string;
  swatchHex: string;
}

export const CAKE_DESIGNS: Record<CakeDesignId, CakeDesignInfo> = {
  gustavus: {
    id: 'gustavus',
    label: 'Gustavus Crown',
    shortLabel: 'Gustavus',
    subtitle: 'Swedish Gustavus Crown Cake',
    swatchHex: '#d7b555',
  },
  daisy: {
    id: 'daisy',
    label: 'Midnight Daisy',
    shortLabel: 'Daisy',
    subtitle: 'Frosted Blue Daisy Cake',
    swatchHex: '#4f7396',
  },
  bear: {
    id: 'bear',
    label: 'Reindeer & Tree',
    shortLabel: 'Reindeer',
    subtitle: 'Double-Deck Reindeer & Tree Cake',
    swatchHex: '#c8322c',
  },
  gingerbread: {
    id: 'gingerbread',
    label: 'Gingerbread',
    shortLabel: 'Village',
    subtitle: 'Winter Gingerbread Village Cake',
    swatchHex: '#9e2f2b',
  },
};

export const CAKE_DESIGN_LIST: CakeDesignId[] = [
  'bear',
  'gustavus',
  'daisy',
  'gingerbread',
];
