'use client';

import React, { Suspense, useMemo, useEffect, Component, ErrorInfo } from 'react';
import * as THREE from 'three';
import {useFrame} from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

/**
 * Standard registry of curated, self-contained .glb models in public/models/
 */
export const MODEL_PATHS = {
  // 1. Race Karts (Kenney Racing Kit)
  KARTS: {
    RED: '/models/karts/raceCarRed.glb',
    ORANGE: '/models/karts/raceCarOrange.glb',
    GREEN: '/models/karts/raceCarGreen.glb',
    WHITE: '/models/karts/raceCarWhite.glb',
  },
  // 2. Stylized Avatars (Kenney Mini-Characters & Blocky)
  CHARACTERS: {
    MALE_A: '/models/characters/character-male-a.glb',
    FEMALE_A: '/models/characters/character-female-a.glb',
    MALE_B: '/models/characters/character-male-b.glb',
    FEMALE_B: '/models/characters/character-female-b.glb',
    BLOCKY_A: '/models/characters/character-blocky-a.glb',
  },
  // 3. 3D Fish (Cute Fish Pack)
  FISH: {
    MINNOW: '/models/fish/fish_minnow.glb',
    BASS: '/models/fish/fish_bass.glb',
    LUNKER: '/models/fish/fish_lunker.glb',
    SWORDFISH: '/models/fish/fish_swordfish.glb',
  },
  // 4. Props & Circuit Architecture
  PROPS: {
    GRANDSTAND: '/models/props/grandstand.glb',
    OVERHEAD_ARCH: '/models/props/overhead_arch.glb',
    BARRIER_RED: '/models/props/barrier_red.glb',
    BARRIER_WHITE: '/models/props/barrier_white.glb',
    PYLON: '/models/props/pylon.glb',
    BOAT_ROW: '/models/props/boat_row.glb',
    BOAT_CUTTER: '/models/props/boat_cutter.glb',
    BUOY: '/models/props/buoy.glb',
    CARGO_PILE: '/models/props/cargo_pile.glb',
    LANTERN: '/models/props/lantern.glb',
    BUCKET: '/models/props/bucket_metal.glb',
    ANVIL: '/models/props/anvil.glb',
    ROPE: '/models/props/rope_bundle.glb',
  },
  // 5. Specialized Gameplay Items & Powerups
  ITEMS: {
    MYSTERY_BOX: '/models/prize_capsule.glb',
    BOOST_PAD: '/models/speed_strip.glb',
    GO_KART: '/models/karts/raceCarRed.glb',
    BUMPER_CAR: '/models/arena_buggy.glb',
    TURTLE_SHELL: '/models/impact_puck.glb',
    FISHING_ROD: '/models/fishing_rod.glb',
    FISHING_BOBBER: '/models/fishing_bobber.glb',
  },
} as const;

// Legacy alias registry for backwards-compatibility
export const SUPPORTED_MODELS = {
  KART: MODEL_PATHS.KARTS.RED,
  SUMO_KART: MODEL_PATHS.KARTS.ORANGE,
  FISH_BASS: MODEL_PATHS.FISH.BASS,
  FISH_MINNOW: MODEL_PATHS.FISH.MINNOW,
  FISH_LUNKER: MODEL_PATHS.FISH.LUNKER,
  GRANDSTAND: MODEL_PATHS.PROPS.GRANDSTAND,
  BARREL: MODEL_PATHS.PROPS.CARGO_PILE,
  CRATE: MODEL_PATHS.PROPS.CARGO_PILE,
} as const;

// Demand-load only the current game's assets. These lists also gate scene readiness.
const AVATAR_ASSETS = [MODEL_PATHS.CHARACTERS.MALE_A, MODEL_PATHS.CHARACTERS.FEMALE_A, MODEL_PATHS.CHARACTERS.MALE_B, MODEL_PATHS.CHARACTERS.FEMALE_B];
export const DRIFT_CORE_ASSETS = [...AVATAR_ASSETS, MODEL_PATHS.ITEMS.GO_KART, MODEL_PATHS.ITEMS.MYSTERY_BOX, MODEL_PATHS.ITEMS.BOOST_PAD, MODEL_PATHS.ITEMS.TURTLE_SHELL];
export const SUMO_CORE_ASSETS = [...AVATAR_ASSETS, MODEL_PATHS.ITEMS.BUMPER_CAR];

interface ErrorBoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ModelErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, _errorInfo: ErrorInfo) {
    console.debug('[ModelAsset] Falling back to procedural geometry for asset:', error.message);
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export interface NormalizedGLBProps {
  url: string;
  targetLength?: number;
  targetHeight?: number;
  targetWidth?: number;
  rotationYOffset?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  tintColor?: string;
  castShadow?: boolean;
  receiveShadow?: boolean;
  readAnimation?:()=>string;
  fallback?: React.ReactNode;
}

/** Independent mixer per figure. Crossfades keep a change of action from snapping bones. */
function ModelMotion({root,clips,read}:{root:THREE.Object3D;clips:THREE.AnimationClip[];read:()=>string}){
  const mixer=useMemo(()=>new THREE.AnimationMixer(root),[root]);
  const byName=useMemo(()=>new Map(clips.map(clip=>[clip.name,clip])),[clips]);
  const current=React.useRef<THREE.AnimationAction|null>(null);
  useEffect(()=>()=>{current.current=null;mixer.stopAllAction();mixer.uncacheRoot(root);},[mixer,root]);
  useFrame((_,dt)=>{
    for(let parent:THREE.Object3D|null=root;parent;parent=parent.parent){if(!parent.visible)return;}
    const clip=byName.get(read());
    if(!clip)return;
    if(clip!==current.current?.getClip()){
      const action=mixer.clipAction(clip);
      const previous=current.current;
      const once=['jump','drive','die','fall','holding-right','interact-right','emote-yes'].includes(action.getClip().name);
      action.reset().setLoop(once?THREE.LoopOnce:THREE.LoopRepeat,once?1:Infinity);
      action.clampWhenFinished=once;
      action.play();
      if(previous)action.crossFadeFrom(previous,.12,false);
      current.current=action;
    }
    mixer.update(Math.min(dt,.08));
  });
  return null;
}

function NormalizedGLBInner({
  url,
  targetLength,
  targetHeight,
  targetWidth,
  rotationYOffset = 0,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  tintColor,
  castShadow = true,
  receiveShadow = true, readAnimation,
}: NormalizedGLBProps) {
  const { scene, animations } = useGLTF(url);

  // 1. Deep clone using SkeletonUtils so multiple instances never detach
  const clonedScene = useMemo(() => {
    const clone = SkeletonUtils.clone(scene);

    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        m.castShadow = castShadow;
        m.receiveShadow = receiveShadow;

        // Clone materials for this instance so tinting is independent
        if (m.material) {
          if (Array.isArray(m.material)) {
            m.material = m.material.map((mat) => {
              const clonedMat = mat.clone();
              applyTint(clonedMat, tintColor);
              if ('envMapIntensity' in clonedMat) {
                (clonedMat as THREE.MeshStandardMaterial).envMapIntensity = 1.15;
              }
              return clonedMat;
            });
          } else {
            m.material = m.material.clone();
            applyTint(m.material, tintColor);
            if ('envMapIntensity' in m.material) {
              (m.material as THREE.MeshStandardMaterial).envMapIntensity = 1.15;
            }
          }
        }
      }
    });

    return clone;
  }, [scene, castShadow, receiveShadow, tintColor]);

  useEffect(() => () => {
    const materials = new Set<THREE.Material>();
    clonedScene.traverse(child => {
      const mesh = child as THREE.Mesh;
      if(mesh.isMesh) (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(m => materials.add(m));
    });
    materials.forEach(material => material.dispose());
  }, [clonedScene]);

  // 2. Measure unscaled bounding box
  const { size, center, min } = useMemo(() => {
    const box = new THREE.Box3().setFromObject(clonedScene);
    const sz = new THREE.Vector3();
    const ctr = new THREE.Vector3();
    box.getSize(sz);
    box.getCenter(ctr);
    return { size: sz, center: ctr, min: box.min };
  }, [clonedScene]);

  // 3. Compute uniform scale factor based on specified target dimension
  const uniformScale = useMemo(() => {
    if (targetLength && size.z > 0) return targetLength / size.z;
    if (targetHeight && size.y > 0) return targetHeight / size.y;
    if (targetWidth && size.x > 0) return targetWidth / size.x;
    return 1.0;
  }, [targetLength, targetHeight, targetWidth, size]);

  // 4. Center X and Z at origin (0, 0), and flush bottom Y exactly at 0
  const innerOffset: [number, number, number] = useMemo(() => {
    return [-center.x, -min.y, -center.z];
  }, [center, min]);

  const userScale: [number, number, number] = useMemo(() => {
    return Array.isArray(scale)
      ? [scale[0] * uniformScale, scale[1] * uniformScale, scale[2] * uniformScale]
      : [scale * uniformScale, scale * uniformScale, scale * uniformScale];
  }, [scale, uniformScale]);

  return (
    <group position={position} rotation={rotation} scale={userScale}>
      <group position={innerOffset} rotation={[0, rotationYOffset, 0]}>
        <primitive object={clonedScene} />
        {readAnimation && animations.length>0 && <ModelMotion root={clonedScene} clips={animations} read={readAnimation}/>}
      </group>
    </group>
  );
}

/**
 * Helper to apply team color tinting to primary paint material
 * while preserving black tires, glass, eyes, and metal accents.
 */
function applyTint(mat: THREE.Material, tintColor?: string) {
  if (!tintColor) return;

  if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshBasicMaterial) {
    const name = mat.name.toLowerCase();

    // Preserve non-paint parts on Go-Karts, Bumper Cars, and Props
    const isTireOrGlass =
      name.includes('tire') ||
      name.includes('wheel') ||
      name.includes('black') ||
      name.includes('soot') ||
      name.includes('pedal') ||
      name.includes('light') ||
      name.includes('cartire') ||
      name.includes('glass') ||
      name.includes('eyes') ||
      name.includes('grey') ||
      name.includes('dark') ||
      name.includes('chair') ||
      name.includes('seat');

    if (isTireOrGlass) {
      return;
    }

    // Paint materials (e.g. 'red', 'orange', 'green', 'white', 'goldfish_main', 'clownfish_main')
    mat.color.set(tintColor);
    if ('roughness' in mat) {
      mat.roughness = Math.max(0.35, mat.roughness);
    }
  }
}

/**
 * Normalized 3D .glb Component with Box3 auto-scaling, grounding, shadow handling, and error fallback
 */
export function NormalizedGLB(props: NormalizedGLBProps) {
  return (
    <ModelErrorBoundary fallback={props.fallback ?? null}>
      <Suspense fallback={props.fallback ?? null}>
        <NormalizedGLBInner {...props} />
      </Suspense>
    </ModelErrorBoundary>
  );
}

// Backwards-compatible alias for existing code
export const ModelAsset = NormalizedGLB;
