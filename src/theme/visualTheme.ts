/**
 * MotionParty: Centralized Studio-Toybox Visual Theme
 * Calibrated PBR material, lighting, and atmosphere tokens that harmonize
 * with our warm #FFFDF7 / #000000 Neo-Arcade tactile HUD.
 */

export interface PBRMaterialToken {
  color: string;
  roughness: number;
  metalness: number;
}

export interface AtmosphereTheme {
  skyColor: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  ambientColor: string;
  ambientIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  envPreset: 'park' | 'sunset' | 'city' | 'forest' | 'dawn';
}

export type AtmospherePresetKey = 'coastal' | 'arena' | 'lagoon' | 'plaza';

export const VISUAL_THEME = {
  // 1. Asphalt & Curbs
  asphalt: {
    color: '#2B2E38', // Warm Slate Charcoal
    roughness: 0.78,
    metalness: 0.08,
  } as PBRMaterialToken,
  pitApron: {
    color: '#3A3F4D', // Pit Apron Charcoal
    roughness: 0.82,
    metalness: 0.05,
  } as PBRMaterialToken,
  curbRed: {
    color: '#E64833', // Terracotta Red Curbs
    roughness: 0.42,
    metalness: 0.12,
  } as PBRMaterialToken,
  curbWhite: {
    color: '#FFFDF7', // Warm Ivory Curbs
    roughness: 0.42,
    metalness: 0.12,
  } as PBRMaterialToken,

  // 2. Terrain & Foliage
  turfEmerald: {
    color: '#3B945E', // Lush Emerald Turf
    roughness: 0.85,
    metalness: 0.02,
  } as PBRMaterialToken,
  turfSage: {
    color: '#68B678', // Sunlit Sage Meadow
    roughness: 0.82,
    metalness: 0.02,
  } as PBRMaterialToken,
  sandCoastal: {
    color: '#F2D08B', // Warm Coastal Sand
    roughness: 0.92,
    metalness: 0.02,
  } as PBRMaterialToken,
  cliffLimestone: {
    color: '#7D8491', // Cliff Limestone
    roughness: 0.88,
    metalness: 0.06,
  } as PBRMaterialToken,

  // 3. Water & Sumo Arena Surfaces
  waterShallow: '#2EC4B6', // Shallow Tropical Turquoise
  waterDeep: '#0F6BAE',    // Deep Lagoon Azure
  waterFoam: '#F8FDFF',    // Shoreline White Foam
  sumoDeck: {
    color: '#232733', // Anodized Gunmetal Deck
    roughness: 0.45,
    metalness: 0.35,
  } as PBRMaterialToken,

  // 4. Emissive HDR Accents (> 1.2 intensity for bloom pass)
  emissive: {
    neonGreen: {
      color: '#00E676',
      emissive: '#00E676',
      emissiveIntensity: 2.2,
    },
    skyCyan: {
      color: '#00C2FF',
      emissive: '#00C2FF',
      emissiveIntensity: 2.0,
    },
    blazeOrange: {
      color: '#FF4D00',
      emissive: '#FF4D00',
      emissiveIntensity: 2.0,
    },
    hotPink: {
      color: '#FF1493',
      emissive: '#FF1493',
      emissiveIntensity: 2.4,
    },
    trophyYellow: {
      color: '#FFD600',
      emissive: '#FFD600',
      emissiveIntensity: 2.2,
    },
  },

  // 5. Contact Shadow Calibration
  contactShadow: {
    color: '#0D131A',
    opacity: 0.42,
    scale: 110,
    blur: 2.0,
    far: 6,
    resolution: 512,
  },
} as const;

export const ATMOSPHERE_PRESETS: Record<AtmospherePresetKey, AtmosphereTheme> = {
  coastal: {
    skyColor: '#4DA6FF',
    fogColor: '#CBE8FF',
    fogNear: 85,
    fogFar: 300,
    sunColor: '#FFF2D6',
    sunIntensity: 1.8,
    sunPosition: [45, 75, 35],
    ambientColor: '#E6F4FF',
    ambientIntensity: 0.45,
    hemiSkyColor: '#4DA6FF',
    hemiGroundColor: '#58B236',
    hemiIntensity: 0.6,
    envPreset: 'park',
  },
  arena: {
    skyColor: '#8AD8FF',
    fogColor: '#8AD8FF',
    fogNear: 65,
    fogFar: 240,
    sunColor: '#FFF6E5',
    sunIntensity: 2.2,
    sunPosition: [45, 75, 35],
    ambientColor: '#E6F4FF',
    ambientIntensity: 0.35,
    hemiSkyColor: '#D8F3FF',
    hemiGroundColor: '#2B2E38',
    hemiIntensity: 0.55,
    envPreset: 'park',
  },
  lagoon: {
    skyColor: '#C7EFCF',
    fogColor: '#C7EFCF',
    fogNear: 55,
    fogFar: 180,
    sunColor: '#FFF6E5',
    sunIntensity: 2.2,
    sunPosition: [45, 75, 35],
    ambientColor: '#EBF9EE',
    ambientIntensity: 0.35,
    hemiSkyColor: '#D8F3FF',
    hemiGroundColor: '#82B29A',
    hemiIntensity: 0.55,
    envPreset: 'sunset',
  },
  plaza: {
    skyColor: '#BCE6FF',
    fogColor: '#BCE6FF',
    fogNear: 50,
    fogFar: 180,
    sunColor: '#FFF6E5',
    sunIntensity: 2.2,
    sunPosition: [45, 75, 35],
    ambientColor: '#E6F4FF',
    ambientIntensity: 0.35,
    hemiSkyColor: '#D8F3FF',
    hemiGroundColor: '#F2D08B',
    hemiIntensity: 0.55,
    envPreset: 'park',
  },
};

// Bowling's sunlit maple / enamel palette.
export const BOWLING_MATERIALS = {
 wood: {color:'#FFF9E9',roughness:.28,metalness:.04},
 ivory: {color:'#FFF9E9',roughness:.24,metalness:.03},
 stripe: {color:'#DC4552',roughness:.3,metalness:.05},
 ball: {color:'#DF397C',roughness:.2,metalness:.18},
 gutter: {color:'#424B56',roughness:.5,metalness:.24},
 wall: {color:'#E6DCC6',roughness:.85,metalness:0},
 ink:'#252B31', sky:'#BDE8ED', sun:'#FFF4DA',
};

export const ARCHERY_MATERIALS={
 sky:'#BDE8ED',sun:'#FFF2D1',leaf:'#6C9C43',leafLight:'#A2BF65',grass:'#89B95B',
 wood:'#D3AB70',bark:'#8E6841',ivory:'#FFF9E9',ink:'#273D39',cyan:'#29BDE0',
 rings:['#F7DA62','#D84B4A','#45A8CF','#293D42','#FFF9E9'],
};
