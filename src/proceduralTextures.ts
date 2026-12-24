import * as THREE from 'three';

/**
 * Deterministic fast hash for procedural PBR texture generation.
 */
function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number, period: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const x0 = ((xi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((yi % period) + period) % period;
  const y1 = (y0 + 1) % period;

  const a = hash2(x0, y0);
  const b = hash2(x1, y0);
  const c = hash2(x0, y1);
  const d = hash2(x1, y1);

  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function heightFieldToNormalTexture(
  size: number,
  heights: Float32Array,
  strength: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = heights[y * size + xm];
      const hR = heights[y * size + xp];
      const hD = heights[ym * size + x];
      const hU = heights[yp * size + x];

      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an ultra-crisp 512x512 tileable crystalline ice bump/normal map with
 * multi-octave glacial facets, hairline pressure fractures, and frosty skate scratches
 * for razor-sharp specular glints.
 */
export function createIceMicroNormalTexture(anisotropy: number): THREE.DataTexture {
  const size = 512;
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const n1 = valueNoise(u * 8, v * 8, 8);
      const n2 = valueNoise(u * 16, v * 16, 16);
      const n3 = valueNoise(u * 32, v * 32, 32);
      const n4 = valueNoise(u * 64, v * 64, 64);
      // Sharp crystalline ridges + micro-facets
      const crystal =
        Math.abs(n1 * 2 - 1) * 0.46 +
        Math.abs(n2 * 2 - 1) * 0.28 +
        Math.abs(n3 * 2 - 1) * 0.16 +
        n4 * 0.1;
      // Fine crossing skate/wind scratches
      const scratchA = Math.sin((u * 24 + v * 14) * Math.PI * 2 + n2 * 2.8) * 0.032;
      const scratchB = Math.cos((u * 15 - v * 28) * Math.PI * 2 + n3 * 2.2) * 0.022;
      heights[y * size + x] = crystal + scratchA + scratchB;
    }
  }

  return heightFieldToNormalTexture(size, heights, 3.05, 3, 3, anisotropy);
}

/**
 * Generates a 512x512 high-contrast glacial specular/roughness map mixing mirror-slick
 * wet-ice veins with frosted wind-scoured rime pockets for realistic 8K reflections.
 */
export function createIceSpecularRoughnessTexture(anisotropy: number): THREE.DataTexture {
  const size = 512;
  const data = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const n1 = valueNoise(u * 6, v * 6, 6);
      const n2 = valueNoise(u * 18, v * 18, 18);
      const n3 = valueNoise(u * 42, v * 42, 42);
      // Glazed ice sheets (low roughness ~28) vs frosted rime veins (higher roughness ~145)
      const fbm = n1 * 0.55 + n2 * 0.30 + n3 * 0.15;
      const vein = Math.abs(Math.sin((u * 10 + v * 7 + n1 * 1.6) * Math.PI));
      const frosted = Math.min(1, Math.max(0, (fbm - 0.38) * 1.85 + (1 - vein) * 0.25));
      const roughByte = Math.round(24 + frosted * 135);
      const idx = (y * size + x) * 4;
      data[idx] = roughByte;
      data[idx + 1] = roughByte;
      data[idx + 2] = roughByte;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp 128x128 crystalline frost-burst & ice-dust sparkle sprite for
 * crack glow bursts, blowing floe-edge spindrift, and tip-over mist.
 */
export function createFrostBurstSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  const cx = size * 0.5;
  const cy = size * 0.5;

  // Fade completely to transparent well inside the 0.44 radius so sprite quads are 100% invisible
  const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, size * 0.42);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.22, 'rgba(186, 244, 255, 0.85)');
  grad.addColorStop(0.55, 'rgba(56, 189, 248, 0.25)');
  grad.addColorStop(0.85, 'rgba(14, 165, 233, 0.04)');
  grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.42, 0, Math.PI * 2);
  ctx.fill();

  // Crisp 4-point icy diamond gleam inside radius 0.36
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  for (let i = 0; i < 2; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.34);
    ctx.lineTo(size * 0.045, 0);
    ctx.lineTo(0, size * 0.34);
    ctx.lineTo(-size * 0.045, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an ultra-crisp 512x512 tileable snowdrift normal map + diamond-sparkle roughness map.
 */
export function createSnowPbrMaps(anisotropy: number): {
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
} {
  const size = 512;
  const heights = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      // Wind-carved sastrugi snow ripples + multi-octave fine crystal powder grain
      const warp = valueNoise(u * 4, v * 4, 4) * 0.85;
      const drift = Math.sin((u * 6 + warp) * Math.PI * 2) * 0.34;
      const grain =
        valueNoise(u * 24, v * 24, 24) * 0.36 +
        valueNoise(u * 48, v * 48, 48) * 0.2 +
        valueNoise(u * 96, v * 96, 96) * 0.1;
      heights[y * size + x] = drift + grain;

      // Occasional pinpoint icy crystal sparkle (very low roughness) amid powdery snow
      const sparkleRoll = hash2(x * 1.73, y * 2.31);
      const sparkle = sparkleRoll > 0.972 ? 26 : sparkleRoll > 0.94 ? 88 : Math.round(172 + grain * 68);
      const idx = (y * size + x) * 4;
      roughData[idx] = sparkle;
      roughData[idx + 1] = sparkle;
      roughData[idx + 2] = sparkle;
      roughData[idx + 3] = 255;
    }
  }

  const normalMap = heightFieldToNormalTexture(size, heights, 2.15, 4, 4, anisotropy);
  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(4, 4);
  roughnessMap.anisotropy = anisotropy;
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.needsUpdate = true;

  return { normalMap, roughnessMap };
}

/**
 * Generates an ultra-crisp 512x512 tileable arctic ocean capillary-wavelet normal map
 * for sharp sun glints and realistic water ripples.
 */
export function createWaterNormalTexture(anisotropy: number): THREE.DataTexture {
  const size = 512;
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const w1 = Math.sin((u * 6 + v * 2) * Math.PI * 2) * 0.25;
      const w2 = Math.cos((v * 8 - u * 3) * Math.PI * 2) * 0.22;
      const w3 = Math.sin((u * 14 - v * 10) * Math.PI * 2) * 0.11;
      const n1 = valueNoise(u * 12, v * 12, 12) * 0.24;
      const n2 = valueNoise(u * 28, v * 28, 28) * 0.12;
      const n3 = valueNoise(u * 56, v * 56, 56) * 0.06;
      heights[y * size + x] = w1 + w2 + w3 + n1 + n2 + n3;
    }
  }

  return heightFieldToNormalTexture(size, heights, 2.45, 16, 16, anisotropy);
}

/**
 * Generates an ultra-sharp 256x256 6-pointed dendritic crystalline snowflake sprite texture.
 */
export function createSnowflakeSpriteTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size * 0.5;
  const cy = size * 0.5;

  // Soft radiant icy core
  const grad = ctx.createRadialGradient(cx, cy, 6, cx, cy, size * 0.46);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(232, 249, 255, 0.94)');
  grad.addColorStop(0.66, 'rgba(186, 230, 253, 0.32)');
  grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Crisp 6-pointed dendritic crystal star arms
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.98)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -size * 0.4);
    ctx.stroke();

    // Inner crystal chevron
    ctx.lineWidth = 5.2;
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.16);
    ctx.lineTo(-size * 0.09, -size * 0.25);
    ctx.moveTo(0, -size * 0.16);
    ctx.lineTo(size * 0.09, -size * 0.25);
    ctx.stroke();

    // Outer fine dendrite chevron
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.27);
    ctx.lineTo(-size * 0.085, -size * 0.35);
    ctx.moveTo(0, -size * 0.27);
    ctx.lineTo(size * 0.085, -size * 0.35);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an ultra-sharp 1024x256 high-contrast crystalline ice fracture texture
 * with deep abyssal core, frosted fracture lip, glowing cyan subsurface bevel, and fine splinters.
 */
export function createCrackRibbonTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);

  // Build a jagged high-resolution polyline through the centre
  const pts: Array<[number, number]> = [];
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = t * w;
    const edgeTaper = Math.sin(t * Math.PI);
    const jitter = (hash2(i * 3.17, 7.73) - 0.5) * 62 * edgeTaper;
    pts.push([x, h * 0.5 + jitter]);
  }

  // Outer translucent turquoise subsurface glow bevel
  ctx.lineCap = 'round';
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = 'rgba(56, 232, 255, 0.52)';
  ctx.lineWidth = 76;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();

  // Mid cyan crystalline refraction edge
  ctx.strokeStyle = 'rgba(148, 246, 255, 0.78)';
  ctx.lineWidth = 46;
  ctx.stroke();

  // Razor-sharp white frosted fracture lip
  ctx.strokeStyle = 'rgba(246, 253, 255, 0.98)';
  ctx.lineWidth = 28;
  ctx.stroke();

  // Deep dark glacial chasm core
  ctx.strokeStyle = '#020a18';
  ctx.lineWidth = 14;
  ctx.stroke();

  // Inner abyssal highlight slit
  ctx.strokeStyle = 'rgba(14, 116, 144, 0.55)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Fine hairline micro-splinters branching off the main fissure
  ctx.strokeStyle = 'rgba(232, 250, 255, 0.9)';
  ctx.lineWidth = 4.2;
  for (let i = 3; i < steps - 2; i += 2) {
    const [x, y] = pts[i];
    const dir = i % 2 === 0 ? 1 : -1;
    const len = 30 + hash2(i * 5.3, 1.9) * 34;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len * 0.5, y + dir * len * 0.72);
    ctx.lineTo(x + len * 0.95, y + dir * len * 1.05);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft crystalline underwater glacial glow texture for the submerged ice shelf
 * beneath the hero floe.
 */
export function createIceCausticGlowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size * 0.5;
  const cy = size * 0.5;

  const grad = ctx.createRadialGradient(cx, cy, size * 0.14, cx, cy, size * 0.49);
  grad.addColorStop(0, 'rgba(125, 249, 255, 0.78)');
  grad.addColorStop(0.42, 'rgba(56, 189, 248, 0.52)');
  grad.addColorStop(0.72, 'rgba(14, 165, 233, 0.20)');
  grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle radial icy caustic streaks
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2 + hash2(i, 3.3) * 0.2;
    const r0 = size * (0.24 + hash2(i, 9.1) * 0.08);
    const r1 = size * (0.42 + hash2(i, 4.7) * 0.06);
    ctx.strokeStyle = 'rgba(224, 249, 255, 0.24)';
    ctx.lineWidth = 4 + hash2(i, 6.2) * 5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
    ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a high-resolution 1024x512 Arctic Sky & Glacial Horizon PMREM environment map
 * so physical ice, clearcoat, water, and snow rims pick up crisp, realistic specular reflections.
 */
export function createArcticEnvironmentMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Smooth vertical arctic sky -> glowing horizon mist -> icy turquoise sea bounce gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#125fb8');
  grad.addColorStop(0.26, '#48b8f5');
  grad.addColorStop(0.45, '#d4f3ff');
  grad.addColorStop(0.5, '#f2fbff');
  grad.addColorStop(0.54, '#8bdcf8');
  grad.addColorStop(0.72, '#167cc2');
  grad.addColorStop(1.0, '#072c4f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Distant icy alpine peaks silhouette along the horizon band for crisp specular horizon detail
  ctx.fillStyle = 'rgba(218, 245, 255, 0.55)';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.51);
  for (let x = 0; x <= w; x += 32) {
    const peak =
      Math.sin(x * 0.018) * 18 +
      Math.cos(x * 0.045) * 10 +
      Math.abs(Math.sin(x * 0.009)) * 16;
    ctx.lineTo(x, h * 0.5 - Math.max(2, peak));
  }
  ctx.lineTo(w, h * 0.52);
  ctx.closePath();
  ctx.fill();

  // Soft sunlit cirrus reflection streaks
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  for (let i = 0; i < 9; i++) {
    const cx = (i / 9) * w + 40;
    const cy = h * (0.24 + (i % 3) * 0.07);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 95 + (i % 3) * 35, 11 + (i % 2) * 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp bright winter sun hotspot for ultra-sharp specular ice & water reflections
  const sunX = w * 0.68;
  const sunY = h * 0.27;
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 3, sunX, sunY, 110);
  sunGrad.addColorStop(0, 'rgba(255, 255, 248, 1)');
  sunGrad.addColorStop(0.14, 'rgba(255, 252, 232, 0.96)');
  sunGrad.addColorStop(0.4, 'rgba(235, 248, 255, 0.42)');
  sunGrad.addColorStop(1, 'rgba(255, 250, 224, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, w, h);

  const equirect = new THREE.CanvasTexture(canvas);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;
  equirect.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();

  return envRT.texture;
}
