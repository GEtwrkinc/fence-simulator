import * as THREE from 'three';
import type { Sky } from './biz';

import { photo } from './surface';

/** The sky, and the light that comes off it. One picture does three jobs: it is the sky you see, it lights the shaded side of everything, and it shows in glass, paint and steel. */
const W = 1024, H = 256; // the picture covers the whole way around and from the horizon to straight up
/** Which way the sun is. The picture is turned so its bright spot sits here. */
export const SUN = new THREE.Vector3(0.55, 0.85, 0.58).normalize();
const LOOK: Record<Sky, { top: string; low: string; cloud: string; cover: number; ground: string; light: number; sun: number; sunColor: string; near: number; far: number }> = {
  sun: { top: '#3f78b5', low: '#c3d8e6', cloud: '#ffffff', cover: 0.4, ground: '#98916c', light: 1.6, sun: 3.3, sunColor: '#fff0d6', near: 120, far: 420 },
  heat: { top: '#6f97b5', low: '#e6dfc8', cloud: '#fff6e2', cover: 0.26, ground: '#98916c', light: 1.3, sun: 3.8, sunColor: '#ffe6bd', near: 90, far: 400 },
  rain: { top: '#8a959d', low: '#b3bcc1', cloud: '#78838b', cover: 0.72, ground: '#5f6650', light: 1.3, sun: 0.6, sunColor: '#e6eef2', near: 30, far: 230 },
};
const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x: number, y: number, z: number) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), e = (t: number) => t * t * (3 - 2 * t), a = e(x - X), b = e(y - Y), c = e(z - Z), m = (p: number, q: number, t: number) => p + (q - p) * t, k = (i: number, j: number) => m(hash(X, Y + i, Z + j), hash(X + 1, Y + i, Z + j), a); return m(m(k(0, 0), k(1, 0), b), m(k(0, 1), k(1, 1), b), c); }
const rgb = (c: string) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };

function paint(k: Sky) {
  const L = LOOK[k], c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, w = W / 2, h = H / 2, im = g.createImageData(w, h), [T, B, C] = [L.top, L.low, L.cloud].map(rgb);
  for (let y = 0; y < h; y++) { const up = (1 - (y + 0.5) / h) * Math.PI / 2, s = Math.sin(up), f = Math.pow(1 - s, 2.4);
    for (let x = 0; x < w; x++) { const a = ((x + 0.5) / w - 0.5) * Math.PI * 2, dx = Math.cos(a) * Math.cos(up), dz = Math.sin(a) * Math.cos(up), q = 1 / (s + 0.16), px = dx * q * 1.3 + 9, pz = dz * q * 1.3 + 4;
      const n = noise(px, 0, pz) * 0.5 + noise(px * 2.1, 3, pz * 2.1) * 0.27 + noise(px * 4.3, 7, pz * 4.3) * 0.15 + noise(px * 9, 11, pz * 9) * 0.08, cl = Math.min(1, Math.max(0, (n - (1 - L.cover)) * 4.5)) * Math.min(1, s * 7) * 0.9, d = Math.max(0, dx * SUN.x + s * SUN.y + dz * SUN.z), glow = k === 'rain' ? 0 : Math.pow(d, 40) * 0.5 + Math.pow(d, 1400) * 2, i = (y * w + x) * 4;
      for (let j = 0; j < 3; j++) { const v = T[j] + (B[j] - T[j]) * f; im.data[i + j] = v + (C[j] - v) * cl + glow * [255, 244, 214][j]; } im.data[i + 3] = 255; } }
  const t = document.createElement('canvas'); t.width = w; t.height = h; t.getContext('2d')!.putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, W, H); return c;
}

/** Steel, paint and glass take the reflection. Flat things like lawn and lumber are lit by the fill lights alone, which costs a phone next to nothing. */
THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps.replace(/\w+ \+= getIBLIrradiance\( geometryNormal \);/, '');

export class SkyView {
  root: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>; fog = new THREE.Fog('#c5d6e2', 120, 420); kind: Sky | null = null;
  /** Light off the sky from every side: three two-tone lights, one each for east to west, up and down, and north to south. Together they match the picture, and cost about what one did before. */
  fill = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(a => { const h = new THREE.HemisphereLight(); h.position.set(a[0], a[1], a[2]); return h; });
  private made: Partial<Record<Sky, { map: THREE.Texture; shine: THREE.Texture; sh: THREE.SphericalHarmonics3; edge: THREE.Color }>> = {};
  constructor() {
    const g = new THREE.SphereGeometry(4000, 48, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), p = g.attributes.position, u = g.attributes.uv; // just past level, so no gap shows over the far grass
    for (let i = 0; i < p.count; i++) { const y = Math.asin(Math.max(-1, Math.min(1, p.getY(i) / 4000))); u.setY(i, Math.max(0.004, y / (Math.PI / 2))); u.setX(i, 1 - u.getX(i)); }
    this.root = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false })); this.root.renderOrder = -1; this.root.frustumCulled = false;
  }
  private asked: Sky[] = [];
  private build(r: THREE.WebGLRenderer, k: Sky, pic: HTMLCanvasElement) {
    const L = LOOK[k], map = new THREE.CanvasTexture(pic); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
    // the whole ball for lighting: this sky on top, the lit ground under it
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d', { willReadFrequently: true })!; g.fillStyle = L.ground; g.fillRect(0, 0, 256, 128); g.drawImage(pic, 0, 0, 256, 64);
    const d = g.getImageData(0, 0, 256, 128).data, sh = new THREE.SphericalHarmonics3(), basis: number[] = Array(9).fill(0), v = new THREE.Vector3(), col = new THREE.Color(), edge = new THREE.Color(0, 0, 0); let sum = 0;
    for (let y = 2; y < 128; y += 4) for (let x = 2; x < 256; x += 4) { const i = (y * 256 + x) * 4, e = (0.5 - y / 128) * Math.PI, a = (x / 256 - 0.5) * Math.PI * 2, w = Math.cos(e); v.set(Math.cos(a) * w, Math.sin(e), Math.sin(a) * w); col.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace); THREE.SphericalHarmonics3.getBasisAt(v, basis); sum += w; sh.coefficients.forEach((q, j) => { q.x += col.r * basis[j] * w; q.y += col.g * basis[j] * w; q.z += col.b * basis[j] * w; }); if (y === 62) edge.add(col); }
    sh.scale(4 * Math.PI / sum); edge.multiplyScalar(1 / 64);
    g.fillStyle = '#5c5d50'; g.fillRect(0, 64, 256, 64); const ball = new THREE.CanvasTexture(c); ball.mapping = THREE.EquirectangularReflectionMapping; ball.colorSpace = THREE.SRGBColorSpace; const pm = new THREE.PMREMGenerator(r), shine = pm.fromEquirectangular(ball).texture; pm.dispose(); ball.dispose();
    return { map, shine, sh, edge };
  }
  /** Put this day's sky up. Everything that shines picks up the new reflection. */
  set(r: THREE.WebGLRenderer, k: Sky, sun: THREE.DirectionalLight, scene: THREE.Scene, extra: THREE.Material[]) {
    if (k === this.kind) return; this.kind = k; const L = LOOK[k], s = (this.made[k] ??= this.build(r, k, paint(k)));
    // the real photo goes up over the painted one when it lands
    if (!this.asked.includes(k)) { this.asked.push(k); photo(`sky-${k}`, i => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d')!.drawImage(i, 0, 0); const old = this.made[k], now = this.build(r, k, c); this.made[k] = now; if (this.kind === k) { this.kind = null; this.set(r, k, sun, scene, extra); } old?.map.dispose(); old?.shine.dispose(); }); }
    this.root.material.map = s.map; this.root.material.needsUpdate = true; const q = s.sh.coefficients; [3, 1, 2].forEach((c, i) => { const f = this.fill[i], a = q[0].clone().multiplyScalar(0.886227 / 3), b = q[c].clone().multiplyScalar(1.023328); f.intensity = L.light; const calm = (c: THREE.Color, v: THREE.Vector3) => { const g = v.x * 0.3 + v.y * 0.59 + v.z * 0.11; c.setRGB(v.x, v.y, v.z).lerp(new THREE.Color(g * 1.03, g, g * 0.95), 0.55); }; calm(f.color, a.clone().add(b)); calm(f.groundColor, a.clone().sub(b)); }); // shade is a little blue, not a lot this.fog.color.copy(s.edge); this.fog.near = L.near; this.fog.far = L.far; sun.intensity = L.sun; sun.color.set(L.sunColor);
    const shiny = (m: THREE.Material) => { if (m instanceof THREE.MeshStandardMaterial && (m.metalness > 0.15 || m.roughness < 0.5)) { if (!m.envMap) m.needsUpdate = true; m.envMap = s.shine; } };
    extra.forEach(shiny); scene.traverse(o => { const m = (o as THREE.Mesh).material; if (m) [m].flat().forEach(shiny); });
  }
}
