import * as THREE from 'three';
import { VISUAL_THEME } from '@/theme/visualTheme';

/**
 * MotionParty: Procedural PBR Texture Generator
 * Generates memoized, deterministic tileable THREE.CanvasTexture maps
 * (RepeatWrapping, anisotropy = 8) for asphalt, stadium turf, timber planks, and hex armor.
 */

interface CachedTextureSet {
  map?: THREE.CanvasTexture | null;
  roughnessMap?: THREE.CanvasTexture | null;
  bumpMap?: THREE.CanvasTexture | null;
}

const textureCache = new Map<string, CachedTextureSet>();

function createTileableCanvas(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, width, height);
  return canvas;
}

function makeTexture(canvas: HTMLCanvasElement | null, repeatX = 1, repeatY = 1): THREE.CanvasTexture | null {
  if (!canvas) return null;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1. Asphalt Micro-Grain: Warm slate charcoal with fine mineral speckles and bump grain
 */
export function getAsphaltTextures(repeatX = 12, repeatY = 12): {
  map: THREE.CanvasTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
  bumpMap: THREE.CanvasTexture | null;
} {
  const cacheKey = `asphalt_${repeatX}_${repeatY}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)! as {
      map: THREE.CanvasTexture | null;
      roughnessMap: THREE.CanvasTexture | null;
      bumpMap: THREE.CanvasTexture | null;
    };
  }

  // Albedo
  const albedoCanvas = createTileableCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = VISUAL_THEME.asphalt.color;
    ctx.fillRect(0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const noise = (Math.random() - 0.5) * 22;
      data[i] = Math.min(255, Math.max(0, data[i] + noise));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise));
    }
    ctx.putImageData(imgData, 0, 0);
  });

  // Roughness & Bump map
  const bumpCanvas = createTileableCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
    }
    ctx.putImageData(imgData, 0, 0);
  });

  const result = {
    map: makeTexture(albedoCanvas, repeatX, repeatY),
    roughnessMap: makeTexture(bumpCanvas, repeatX, repeatY),
    bumpMap: makeTexture(bumpCanvas, repeatX, repeatY),
  };

  textureCache.set(cacheKey, result);
  return result;
}

/**
 * 2. Mowed Stadium Turf Stripes: Alternating emerald & sage fairway stripes with blade micro-texture
 */
export function getMowedTurfTextures(repeatX = 16, repeatY = 16): {
  map: THREE.CanvasTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
} {
  const cacheKey = `turf_${repeatX}_${repeatY}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)! as {
      map: THREE.CanvasTexture | null;
      roughnessMap: THREE.CanvasTexture | null;
    };
  }

  const albedoCanvas = createTileableCanvas(256, 256, (ctx, w, h) => {
    const stripeWidth = w / 4;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? VISUAL_THEME.turfEmerald.color : VISUAL_THEME.turfSage.color;
      ctx.fillRect(i * stripeWidth, 0, stripeWidth, h);
    }

    // Grass fiber noise
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const noise = (Math.random() - 0.5) * 18;
      data[i] = Math.min(255, Math.max(0, data[i] + noise * 0.7));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise * 0.6));
    }
    ctx.putImageData(imgData, 0, 0);
  });

  const roughnessCanvas = createTileableCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#D6D6D6'; // High roughness for grass
    ctx.fillRect(0, 0, w, h);
  });

  const result = {
    map: makeTexture(albedoCanvas, repeatX, repeatY),
    roughnessMap: makeTexture(roughnessCanvas, repeatX, repeatY),
  };

  textureCache.set(cacheKey, result);
  return result;
}

/**
 * 3. Timber Boardwalk Planks: Weathered wood planks with seam grooves and peg rivets
 */
export function getTimberPlankTextures(repeatX = 4, repeatY = 8): {
  map: THREE.CanvasTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
  bumpMap: THREE.CanvasTexture | null;
} {
  const cacheKey = `timber_${repeatX}_${repeatY}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)! as {
      map: THREE.CanvasTexture | null;
      roughnessMap: THREE.CanvasTexture | null;
      bumpMap: THREE.CanvasTexture | null;
    };
  }

  const albedoCanvas = createTileableCanvas(256, 256, (ctx, w, h) => {
    const plankHeight = h / 4;
    const woodTones = ['#8D6E53', '#9A7B60', '#836449', '#A27D5C'];

    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = woodTones[i % woodTones.length];
      ctx.fillRect(0, i * plankHeight, w, plankHeight - 4);

      // Dark seam gap
      ctx.fillStyle = '#2A1F18';
      ctx.fillRect(0, i * plankHeight + plankHeight - 4, w, 4);

      // Peg rivets
      ctx.fillStyle = '#1E1611';
      ctx.beginPath();
      ctx.arc(24, i * plankHeight + plankHeight / 2, 3, 0, Math.PI * 2);
      ctx.arc(w - 24, i * plankHeight + plankHeight / 2, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wood grain lines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
    for (let y = 0; y < h; y += 3) {
      if (Math.random() > 0.4) {
        ctx.fillRect(0, y, w, 1);
      }
    }
  });

  const bumpCanvas = createTileableCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#CCCCCC';
    ctx.fillRect(0, 0, w, h);

    const plankHeight = h / 4;
    ctx.fillStyle = '#111111';
    for (let i = 0; i < 4; i++) {
      // Deep seam depression
      ctx.fillRect(0, i * plankHeight + plankHeight - 4, w, 4);
    }
  });

  const result = {
    map: makeTexture(albedoCanvas, repeatX, repeatY),
    roughnessMap: makeTexture(bumpCanvas, repeatX, repeatY),
    bumpMap: makeTexture(bumpCanvas, repeatX, repeatY),
  };

  textureCache.set(cacheKey, result);
  return result;
}

/**
 * 4. Hex-Armor Metallic Plates: Anodized gunmetal hexagonal plates with beveled seams
 */
export function getHexArmorTextures(repeatX = 8, repeatY = 8): {
  map: THREE.CanvasTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
  bumpMap: THREE.CanvasTexture | null;
} {
  const cacheKey = `hex_${repeatX}_${repeatY}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)! as {
      map: THREE.CanvasTexture | null;
      roughnessMap: THREE.CanvasTexture | null;
      bumpMap: THREE.CanvasTexture | null;
    };
  }

  const albedoCanvas = createTileableCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = VISUAL_THEME.sumoDeck.color;
    ctx.fillRect(0, 0, w, h);

    // Draw hexagonal grid lines
    ctx.strokeStyle = '#12141A';
    ctx.lineWidth = 3;
    const r = 24;
    const dx = r * Math.sqrt(3);
    const dy = r * 1.5;

    for (let y = -r; y < h + r; y += dy) {
      const row = Math.floor(y / dy);
      const xOffset = row % 2 === 0 ? 0 : dx / 2;
      for (let x = -r - xOffset; x < w + r; x += dx) {
        ctx.beginPath();
        for (let a = 0; a < 6; a++) {
          const angle = (Math.PI / 3) * a + Math.PI / 6;
          const px = x + r * Math.cos(angle);
          const py = y + r * Math.sin(angle);
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  });

  const bumpCanvas = createTileableCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#CCCCCC';
    ctx.fillRect(0, 0, w, h);

    // Recessed dark seams
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 4;
    const r = 24;
    const dx = r * Math.sqrt(3);
    const dy = r * 1.5;

    for (let y = -r; y < h + r; y += dy) {
      const row = Math.floor(y / dy);
      const xOffset = row % 2 === 0 ? 0 : dx / 2;
      for (let x = -r - xOffset; x < w + r; x += dx) {
        ctx.beginPath();
        for (let a = 0; a < 6; a++) {
          const angle = (Math.PI / 3) * a + Math.PI / 6;
          const px = x + r * Math.cos(angle);
          const py = y + r * Math.sin(angle);
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  });

  const result = {
    map: makeTexture(albedoCanvas, repeatX, repeatY),
    roughnessMap: makeTexture(bumpCanvas, repeatX, repeatY),
    bumpMap: makeTexture(bumpCanvas, repeatX, repeatY),
  };

  textureCache.set(cacheKey, result);
  return result;
}

/** Owned by the Bowling scene: callers dispose these textures on unmount. */
export function createBowlingTextures() {
 const make=(kind:'wood'|'pin'|'ball')=>{
  const canvas=createTileableCanvas(256,512,(ctx,w,h)=>{
   ctx.fillStyle=kind==='wood'?'#D8AF72':kind==='pin'?'#FFF9E9':'#DF397C';ctx.fillRect(0,0,w,h);
   if(kind==='wood'){
    for(let i=0;i<32;i++){const x=i*8;ctx.fillStyle=i%3===0?'#DABB8B':'#E6C99B';ctx.fillRect(x,0,7,h);
     ctx.strokeStyle='#AD814940';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(x+3,0);for(let y=0;y<=h;y+=16)ctx.lineTo(x+3+Math.sin(y*.04+i)*1.2,y);ctx.stroke();}
    ctx.strokeStyle='#A8794855';for(let i=0;i<32;i++){ctx.beginPath();ctx.moveTo(i*8,(i*173)%512);ctx.lineTo(i*8+8,(i*173)%512);ctx.stroke();}
   }else if(kind==='pin'){
    ctx.fillStyle='#DC4552';ctx.fillRect(0,h*.27,w,h*.035);ctx.fillRect(0,h*.33,w,h*.035);
   }else{
    for(let i=0;i<18;i++){ctx.strokeStyle=i%2?'#FF8FC560':'#7B194C50';ctx.lineWidth=8;ctx.beginPath();for(let x=0;x<=w;x+=8)ctx.lineTo(x,i*35+Math.sin(x*.018+i)*30);ctx.stroke();}
    ctx.fillStyle='#252B31';for(const [x,y,r] of [[120,220,10],[145,220,10],[132,248,13]]){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
   }
  })!;
  const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;
  if(kind==='wood'){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(1,5);}
  t.anisotropy=4;return t;
 };
 const signCanvas=createTileableCanvas(1024,256,(ctx,w,h)=>{
  ctx.fillStyle='#FFF9E9';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#DC4552';ctx.fillRect(0,h-24,w,24);
  ctx.fillStyle='#252B31';ctx.textAlign='center';ctx.font='900 92px sans-serif';ctx.fillText('BOWLING CLUB',w/2,128);
  ctx.font='24px monospace';ctx.fillText('GOOD TIMES. GREAT ROLLS.',w/2,183);
 })!;
 const sign=new THREE.CanvasTexture(signCanvas);sign.colorSpace=THREE.SRGBColorSpace;
 return {wood:make('wood'),pin:make('pin'),ball:make('ball'),sign};
}

/** Archery-owned textures; dispose when its scene unmounts. */
export function createArcheryTextures(){
 const targetCanvas=createTileableCanvas(1024,1024,(ctx,w,h)=>{
  const colors=['#FFF9E9','#FFF9E9','#293D42','#293D42','#45A8CF','#45A8CF','#D84B4A','#D84B4A','#F7DA62','#F7DA62'];
  colors.forEach((color,i)=>{ctx.beginPath();ctx.arc(w/2,h/2,w/2*(10-i)/10-2,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.strokeStyle=i<4?'#83938B':'#32483A';ctx.lineWidth=2;ctx.stroke();});
  ctx.strokeStyle='#273D39';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(504,512);ctx.lineTo(520,512);ctx.moveTo(512,504);ctx.lineTo(512,520);ctx.stroke();
 })!;
 const signCanvas=createTileableCanvas(1024,256,(ctx,w,h)=>{ctx.fillStyle='#FFF9E9';ctx.fillRect(0,0,w,h);ctx.fillStyle='#273D39';ctx.textAlign='center';ctx.font='900 80px sans-serif';ctx.fillText('ARCHERY GROVE',w/2,120);ctx.font='26px monospace';ctx.fillText('TAKE AIM. TAKE YOUR TIME.',w/2,182);ctx.fillStyle='#A2BF65';ctx.fillRect(0,h-20,w,20);})!;
 const target=new THREE.CanvasTexture(targetCanvas),sign=new THREE.CanvasTexture(signCanvas);
 target.colorSpace=sign.colorSpace=THREE.SRGBColorSpace;return {target,sign};
}
