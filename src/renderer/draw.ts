import { ADULT, type Phase, type Web } from '../shared/sim';
import type { Palette, Species } from '../shared/species';

// 저해상도 픽셀 버퍼에 직접 찍는다: 회전해도 격자에 맞는 각진 도트 (위에서 내려다본 시점)

export type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const shade = (c: RGB, f: number): RGB => [Math.min(255, c[0] * f), Math.min(255, c[1] * f), Math.min(255, c[2] * f)];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export class Raster {
  img: ImageData;
  buf: Uint32Array;
  constructor(public ctx: CanvasRenderingContext2D, public w: number, public h: number) {
    this.img = ctx.createImageData(w, h);
    this.buf = new Uint32Array(this.img.data.buffer);
  }
  clear() {
    this.buf.fill(0);
  }
  px(x: number, y: number, c: RGB, a = 255) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    if (a < 255) {
      const o = this.buf[i]!;
      const oa = o >>> 24;
      if (oa) {
        const t = a / 255;
        c = mix([o & 255, (o >> 8) & 255, (o >> 16) & 255], c, t);
        a = Math.max(a, oa);
      }
    }
    this.buf[i] = ((a << 24) | (Math.round(c[2]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[0])) >>> 0;
  }
  flush() {
    this.ctx.putImageData(this.img, 0, 0);
  }
}

/** 회전 타원. shaded면 테두리는 어둡게, 왼쪽 위는 밝게 (블록 느낌) */
function ellipse(r: Raster, cx: number, cy: number, rx: number, ry: number, ang: number, col: RGB, shaded = true, a = 255) {
  rx = Math.max(rx, 0.6);
  ry = Math.max(ry, 0.6);
  const R = Math.max(rx, ry) + 1;
  const cos = Math.cos(ang), sin = Math.sin(ang);
  for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++)
    for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const lx = dx * cos + dy * sin, ly = -dx * sin + dy * cos;
      const d = (lx / rx) ** 2 + (ly / ry) ** 2;
      if (d > 1) continue;
      let c = col;
      if (shaded && R > 2.5) c = d > 0.62 ? shade(col, 0.68) : (dx + dy) / R < -0.45 ? shade(col, 1.3) : col;
      r.px(x, y, c, a);
    }
  r.px(cx, cy, col, a); // 아주 작아도 한 칸은
}

function line(r: Raster, x0: number, y0: number, x1: number, y1: number, col: RGB, w = 1, a = 255) {
  const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1;
  const o = (w - 1) / 2;
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n - o, y = y0 + ((y1 - y0) * i) / n - o;
    for (let yy = 0; yy < w; yy++) for (let xx = 0; xx < w; xx++) r.px(x + xx, y + yy, col, a);
  }
}

interface Pal { carapace: RGB; abdomen: RGB; legs: RGB; accent: RGB; accentAt: Palette['accentAt']; pattern: Palette['pattern']; patternColor: RGB }

/** 령에 따라 새끼 색 → 성체 색으로 서서히 */
function paletteFor(sp: Species, instar: number): Pal {
  const k = Math.min(1, Math.max(0, (instar - 1) / (ADULT - 1))) ** 0.8;
  const a = sp.sling, b = sp.adult;
  const m = (key: 'carapace' | 'abdomen' | 'legs' | 'accent' | 'patternColor') => mix(hex(a[key]), hex(b[key]), k);
  return {
    carapace: m('carapace'), abdomen: m('abdomen'), legs: m('legs'), accent: m('accent'), patternColor: m('patternColor'),
    accentAt: k < 0.5 ? a.accentAt : b.accentAt, pattern: k < 0.5 ? a.pattern : b.pattern,
  };
}

const EXUVIA: RGB = [222, 204, 172];
const WHITE: RGB = [255, 255, 255];

export interface SpiderOpts {
  /** 걷는 중일 때 걸음 위상 (없으면 서 있는 자세) */
  gait?: number;
  /** 쉬는 중 시간(초): 더듬이다리 톡톡, 앞다리 꼼지락 */
  idle?: number;
  /** curled: 탈피 중 (뒤집혀 다리를 오므림), exuvia: 벗은 껍질 */
  /** dead: 데스컬 (다리를 몸 아래로 꽉 오므리고 웅크림) */
  pose?: 'normal' | 'curled' | 'exuvia' | 'dead';
  phase?: Phase;
  /** 성체 암수 차이 (성체일 때만 넘긴다) */
  sex?: 'male' | 'female';
  /** 배 부른 정도 0~1 */
  fat?: number;
  /** 입에 문 먹이. left = 남은 양 1→0, chew = 씹는 시간(초) */
  eating?: { kind: 'cricket' | 'worm'; len: number; left: number; chew: number; more?: { kind: 'cricket' | 'worm'; len: number }[] };
  /** 마우스에 반응: threat 몸 앞을 들어 올려 앞다리를 치켜들고 엄니 드러냄, kick 한쪽 뒷다리로 배 털을 긁어 날림.
   *  tap 친해진 녀석이 마우스를 한쪽 앞다리로 톡톡 건드려 봄, drink 물그릇 테두리에 앞다리를 벌려 걸치고 엄니를 담금.
   *  t = 시작 뒤 시간(초), side = 털을 터는 뒷다리 / 톡톡 치는 앞다리 쪽(-1/1) */
  act?: { kind: 'threat' | 'kick' | 'tap' | 'drink'; t: number; strike?: number; side?: number };
}

const LEG_ANG = [0.62, 1.22, 1.85, 2.5];
const LEG_LEN = [0.86, 0.78, 0.74, 0.86];
const STANCE = 0.65;

/** 교대 4족 보행: L1·R2·L3·R4 한 조, 나머지 한 조가 반 박자 어긋나게.
 *  땅 짚는 동안(65%)은 앞→뒤로 천천히 밀고, 나머지는 들어서 빠르게 앞으로 내딛는다.
 *  swing > 0 = 앞쪽, lift 0~1 = 들린 정도 */
export function legStep(gait: number, i: number, s: number) {
  const ph = gait + ((i % 2) ^ (s > 0 ? 1 : 0)) * Math.PI;
  const p = (((ph / (Math.PI * 2)) % 1) + 1) % 1;
  const A = i === 0 ? 0.3 : 0.24;
  if (p < STANCE) return { swing: A * (1 - (2 * p) / STANCE), lift: 0 };
  const u = (p - STANCE) / (1 - STANCE);
  const e = u * u * (3 - 2 * u);
  return { swing: A * (2 * e - 1), lift: Math.sin(u * Math.PI) };
}

/** 위에서 본 타란튤라. L = 몸길이(머리가슴+배) 픽셀, ang = 머리 방향 */
export function drawSpider(r: Raster, sp: Species, instar: number, L: number, x: number, y: number, ang: number, o: SpiderOpts = {}) {
  let p = paletteFor(sp, instar);
  const tint = (f: (c: RGB) => RGB) => (p = { ...p, carapace: f(p.carapace), abdomen: f(p.abdomen), legs: f(p.legs), accent: f(p.accent), patternColor: f(p.patternColor) });
  if (o.pose === 'exuvia') tint((c) => mix(c, EXUVIA, 0.75));
  else if (o.phase === 'soft') tint((c) => mix(c, WHITE, 0.35));
  else if (o.pose === 'dead') tint((c) => mix(shade(c, 0.6), [120, 118, 114], 0.65)); // 회색으로 바랜다
  else if (o.pose === 'curled') tint((c) => shade(c, 0.8));
  else if (o.sex === 'male') tint((c) => shade(c, 0.88)); // 성숙 수컷은 색이 조금 칙칙하다
  if (o.phase === 'premolt' && o.pose !== 'exuvia') p.abdomen = shade(p.abdomen, 0.55); // 탈피 전엔 배가 거뭇해진다

  const fx = Math.cos(ang), fy = Math.sin(ang);
  const at = (u: number, v: number): [number, number] => [x + (fx * u - fy * v) * L, y + (fy * u + fx * v) * L];
  const w = Math.max(1, Math.round(L * 0.11));
  const dead = o.pose === 'dead';
  const curled = o.pose === 'curled' || dead;
  const male = o.sex === 'male';
  const threat = o.act?.kind === 'threat' && !curled;
  // 위협: 0.4초에 걸쳐 몸 앞을 들어 올린다 (내려칠 땐 조금 내려온다). 위에서 보면 그림자가 떨어지는 걸로 높이를 안다
  const lift = threat ? Math.min(1, o.act!.t / 0.4) ** 0.6 * (1 - 0.5 * (o.act!.strike ?? 0)) : 0;
  const sh = lift * L * 0.3; // 그림자가 오른쪽 아래로 밀린 정도 (화면 기준)
  // 내려치기: 배와 뒷다리는 그대로 두고 머리가슴·앞다리·더듬이다리·엄니만 앞으로 뻗는다
  const fw = threat ? (o.act!.strike ?? 0) * 0.18 : 0;
  const atF = (u: number, v: number) => at(u + fw, v);
  const SHADOW: RGB = [0, 0, 0];

  // 다리 4쌍: 넓적다리 → 무릎에서 꺾여 발끝. 들린 앞다리 그림자를 먼저 깔아야 해서 모양부터 구한다
  const legs: { i: number; s: number; B: [number, number]; K: [number, number]; M: [number, number]; T: [number, number]; H?: [number, number] }[] = [];
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const { swing, lift } = o.gait === undefined || curled ? { swing: 0, lift: 0 } : legStep(o.gait, i, s);
      // 쉬는 중엔 앞다리 한 쌍만 아주 천천히 꼼지락
      const fidget = o.idle !== undefined && i === 0 ? Math.max(0, Math.sin(o.idle * 0.9 + s * 2)) ** 6 * 0.25 : 0;
      // 다리를 들면 위에서 볼 때 짧아 보이고 무릎이 더 굽는다
      // 성숙 수컷은 다리가 길쭉하다
      let len = LEG_LEN[i]! * (dead ? 0.36 : curled ? 0.45 : male ? 1.15 : 1) * (1 - 0.16 * lift);
      let a1 = LEG_ANG[i]! - swing - fidget;
      // 데스컬: 무릎만 몸 밖으로 삐죽, 발끝은 몸 아래로 접혀 들어간다
      let a2 = dead ? a1 + 2.7 : curled ? a1 + 1.3 : a1 + (i < 2 ? -0.35 : 0.35) * (1 + lift);
      if (o.act && !curled) [len, a1, a2] = actLeg(o.act, i, s, len, a1, a2, lift);
      const [bx, by] = [0.04 - i * 0.05, s * 0.09];
      const kx = bx + Math.cos(a1) * len * 0.45, ky = by + s * Math.sin(a1) * len * 0.45;
      const tx = kx + Math.cos(a2) * len * 0.55, ty = ky + s * Math.sin(a2) * len * 0.55;
      // 앞 두 쌍은 머리가슴과 함께 통째로, 뒤 두 쌍은 뿌리만 살짝 끌려가고 발끝은 바닥에 그대로
      const sB = i < 2 ? fw : fw * 0.4, sT = i < 2 ? fw : 0, sK = (sB + sT) / 2;
      const B = at(bx + sB, by), K = at(kx + sK, ky), T = at(tx + sT, ty);
      const M = at(kx + (tx - kx) * 0.78 + sK + (sT - sK) * 0.78, ky + (ty - ky) * 0.78);
      // 앞다리 정강이 갈고리 (짝짓기 때 암컷 엄니를 거는 곳)
      const H = male && i === 0 && !curled ? at(kx + (tx - kx) * 0.35 - 0.03, ky + (ty - ky) * 0.35 + s * 0.05) : undefined;
      legs.push({ i, s, B, K, M, T, H });
    }
  if (lift > 0) {
    // 땅에서 뜬 몸 앞쪽과 앞다리 두 쌍의 그림자
    const c = atF(0.05, 0);
    ellipse(r, c[0] + sh, c[1] + sh, 0.26 * L, 0.22 * L, ang, SHADOW, false, 110);
    for (const g of legs) if (g.i < 2) for (const [A, B] of [[g.B, g.K], [g.K, g.T]] as const) line(r, A[0] + sh, A[1] + sh, B[0] + sh, B[1] + sh, SHADOW, w, 110);
  }
  for (const { i, B, K, M, T, H } of legs) {
    line(r, B[0], B[1], K[0], K[1], p.legs, w);
    line(r, K[0], K[1], M[0], M[1], shade(p.legs, 1.12), w);
    line(r, M[0], M[1], T[0], T[1], p.accentAt === 'tip' ? p.accent : p.legs, w);
    if (p.accentAt === 'knee') ellipse(r, K[0], K[1], w * 0.7, w * 0.7, 0, p.accent, false);
    if (H) ellipse(r, H[0], H[1], w * 0.6, w * 0.6, 0, shade(p.legs, 0.4), false);
    void i;
  }
  // 더듬이다리
  for (const s of [-1, 1]) {
    // 쉬는 중엔 더듬이다리로 바닥을 번갈아 톡톡
    const tap = o.idle !== undefined ? Math.max(0, Math.sin(o.idle * 5 + (s > 0 ? Math.PI : 0))) * Math.max(0, Math.sin(o.idle * 0.6)) * 0.06 : 0;
    // 위협할 땐 더듬이다리도 들어 올려 앞으로 벌린다
    const A = atF(0.17, s * 0.07), B = atF(curled ? 0.25 : 0.42 + tap + 0.06 * lift, s * (curled ? 0.1 : 0.17 - tap + 0.06 * lift));
    line(r, A[0], A[1], B[0], B[1], p.legs, w);
    // 성숙 수컷 더듬이다리 끝의 볼록한 생식기관(엠볼러스)
    if (male) ellipse(r, B[0], B[1], w * 0.9, w * 0.9, 0, shade(p.legs, 0.45), false);
  }
  // 수컷은 배가 작고 암컷은 크다
  const fat = (0.85 + 0.3 * (o.fat ?? 0.5)) * (male ? 0.75 : o.sex === 'female' ? 1.12 : 1) * (dead ? 0.75 : 1); // 죽으면 배가 쪼그라든다
  const ab = at(-0.42, 0);
  ellipse(r, ab[0], ab[1], 0.3 * L * fat, 0.25 * L * fat, ang, p.abdomen);
  // 배 무늬
  if (L >= 7 && p.pattern !== 'none') {
    const pc = p.patternColor;
    const seg = (u0: number, v0: number, u1: number, v1: number) => {
      const A = at(u0, v0), B = at(u1, v1);
      line(r, A[0], A[1], B[0], B[1], pc);
    };
    if (p.pattern === 'spot') {
      ellipse(r, ab[0], ab[1], 0.1 * L, 0.08 * L, ang, pc, false);
    } else if (p.pattern === 'stripe') {
      for (const k of [-1, 0, 1]) seg(-0.4 + k * 0.09, -0.14 * fat, -0.4 + k * 0.09, 0.14 * fat);
    } else if (p.pattern === 'chevron') {
      for (const k of [-1, 0, 1]) {
        seg(-0.44 + k * 0.09, -0.13 * fat, -0.39 + k * 0.09, 0);
        seg(-0.39 + k * 0.09, 0, -0.44 + k * 0.09, 0.13 * fat);
      }
    } else if (p.pattern === 'tree') {
      seg(-0.2, 0, -0.6 * fat, 0);
      for (const k of [0, 1]) {
        seg(-0.3 - k * 0.12, 0, -0.38 - k * 0.12, -0.12 * fat);
        seg(-0.3 - k * 0.12, 0, -0.38 - k * 0.12, 0.12 * fat);
      }
    }
  }
  // 위협해도 몸 크기·모양은 그대로: 들린 건 그림자와 다리 자세로만 보여 준다
  // 앞으로 뻗으면 배와 머리가슴 사이 허리(배자루)가 드러난다
  if (fw > 0.02) {
    const pd = at(-0.17 + fw / 2, 0);
    ellipse(r, pd[0], pd[1], (0.06 + fw / 2) * L, 0.08 * L, ang, shade(p.carapace, 0.7), false);
  }
  const ca = atF(0, 0);
  ellipse(r, ca[0], ca[1], 0.23 * L, 0.2 * L, ang, p.carapace);
  for (const s of [-1, 1]) {
    const c = atF(0.23, s * 0.05);
    ellipse(r, c[0], c[1], 0.06 * L, 0.05 * L, ang, shade(p.carapace, 0.5), false);
  }
  if (threat) {
    // 엄니를 앞으로 드러낸다
    for (const s of [-1, 1]) {
      const C = atF(0.27, s * 0.08), F = atF(0.38, s * 0.02);
      ellipse(r, C[0], C[1], 0.05 * L, 0.04 * L, ang, shade(p.carapace, 0.6), false);
      line(r, C[0], C[1], F[0], F[1], FANG, Math.max(1, w - 1));
    }
  }
  if (sp.horn && L >= 8) ellipse(r, ca[0], ca[1], 0.05 * L, 0.05 * L, 0, shade(p.carapace, 0.45), false);
  if (L >= 9 && o.pose !== 'exuvia') {
    const e = atF(0.13, 0);
    r.px(e[0], e[1], [20, 20, 20]);
  }
  if (o.eating) {
    // 엄니 앞에 먹이를 물고 오물오물: 조금씩 작아지고 씹을 때마다 살짝 당겨진다
    const e = o.eating, size = e.len * (0.4 + 0.6 * e.left);
    const pull = Math.max(0, Math.sin(e.chew * 6)) * 0.4;
    const c = at(0.3 + (size * 0.42 - pull) / L, 0);
    if (e.kind === 'worm') drawWorm(r, c[0], c[1], ang, size, e.chew * 0.5);
    else drawCricket(r, c[0], c[1], ang, size, false);
    // 더 물어 온 먹이: 첫 먹이 옆에 비스듬히 겹쳐 문다 (성체는 두세 마리까지)
    (e.more ?? []).forEach((f, j) => {
      const side = j % 2 ? -1 : 1, q = at(0.32 + (f.len * 0.4) / L, side * (0.14 + (f.len * 0.16) / L));
      if (f.kind === 'worm') drawWorm(r, q[0], q[1], ang + side * 0.7, f.len, e.chew * 0.5 + j);
      else drawCricket(r, q[0], q[1], ang + side * 0.7, f.len, false);
    });
    for (const s of [-1, 1]) {
      // 더듬이다리로 먹이를 감싼다
      const A = at(0.17, s * 0.07), B = at(0.3 + (size * 0.3) / L, s * (0.06 + (size * 0.12) / L));
      line(r, A[0], A[1], B[0], B[1], p.legs, w);
    }
  }
}

const CRICKET: RGB = [138, 104, 58];

export function drawCricket(r: Raster, x: number, y: number, ang: number, len: number, hop: boolean) {
  const fx = Math.cos(ang), fy = Math.sin(ang);
  const at = (u: number, v: number): [number, number] => [x + (fx * u - fy * v) * len, y + (fy * u + fx * v) * len];
  const dark = shade(CRICKET, 0.6);
  for (const s of [-1, 1]) {
    // 뒷다리 (뛰는 중이면 쭉 편다)
    const K = at(-0.1, s * (hop ? 0.25 : 0.35)), F = at(hop ? -0.75 : -0.45, s * (hop ? 0.2 : 0.3));
    const B = at(0, s * 0.1);
    line(r, B[0], B[1], K[0], K[1], dark);
    line(r, K[0], K[1], F[0], F[1], dark);
    const A0 = at(0.45, s * 0.05), A1 = at(1.2, s * 0.35);
    line(r, A0[0], A0[1], A1[0], A1[1], dark, 1, 150);
  }
  const b = at(-0.05, 0), h = at(0.38, 0);
  ellipse(r, b[0], b[1], len * 0.42, len * 0.17, ang, CRICKET);
  ellipse(r, h[0], h[1], len * 0.12, len * 0.13, ang, dark, false);
}

const WORM: RGB = [214, 162, 74];

/** 밀웜: 마디진 노란 몸이 물결치듯 꿈틀 (t = 시간) */
export function drawWorm(r: Raster, x: number, y: number, ang: number, len: number, t: number) {
  const fx = Math.cos(ang), fy = Math.sin(ang);
  const segs = 7, rad = Math.max(0.7, len * 0.09);
  for (let k = segs - 1; k >= 0; k--) {
    const u = 0.5 - k / (segs - 1), v = Math.sin(t * 5 - k * 0.9) * 0.06;
    const px = x + (fx * u - fy * v) * len, py = y + (fy * u + fx * v) * len;
    ellipse(r, px, py, rad, rad, ang, k === 0 ? shade(WORM, 0.55) : k % 2 ? WORM : shade(WORM, 0.85), false);
  }
}

/** 도트 그림 한 장: 글자 = 색, '.' = 빈칸 */
function sprite(r: Raster, x: number, y: number, rows: string[], colors: Record<string, RGB>, a = 255, k = 1) {
  rows.forEach((row, yy) =>
    [...row].forEach((ch, xx) => {
      const c = colors[ch];
      if (c) for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) r.px(x + xx * k + dx, y + yy * k + dy, c, a);
    }),
  );
}

/** 무덤 곁에 놓는 국화 한 송이 */
export function drawFlower(r: Raster, x: number, y: number) {
  sprite(r, x - 2, y - 4, ['..w..', '.wyw.', 'wyyyw', '.wyw.', '..w..', '..g..', '.gg..', '..g..'], {
    w: [242, 240, 230], y: [236, 196, 64], g: [86, 140, 64],
  });
}

/** 몸에서 빠져나와 위로 떠오르며 옅어지는 영혼. t = 0~1 */
export function drawGhost(r: Raster, x: number, y: number, t: number, k: number) {
  const rows = ['.###.', '#####', '#.#.#', '#####', '#####', '#.#.#'];
  sprite(r, x - 2.5 * k + Math.sin(t * 12) * k, y - t * 14 * k - 6 * k, rows, { '#': [236, 240, 252] }, Math.round(200 * (1 - t)), k);
}

export function drawBurrow(r: Raster, x: number, y: number, R: number, peek: boolean, legs: RGB | null, sealed = false) {
  ellipse(r, x, y, R * 1.45, R * 1.3, 0, [122, 92, 60]);
  ellipse(r, x, y, R, R * 0.85, 0, [26, 18, 12], false);
  if (sealed) {
    // 탈피 전후엔 입구를 거미줄로 막아 둔다
    ellipse(r, x, y, R * 0.95, R * 0.8, 0, [196, 190, 178], false);
    for (const k of [-0.5, 0, 0.5]) line(r, x - R * 0.9, y + k * R * 0.7, x + R * 0.9, y - k * R * 0.5, [228, 224, 214], 1);
    return;
  }
  if (peek && legs) for (const s of [-1, 1]) line(r, x + s * R * 0.3, y - R * 0.5, x + s * R * 0.55, y - R * 1.15, legs, 1);
}

/** 먹고 남은 찌꺼기(볼루스): 씹어 뭉친 거무스름한 덩어리에 다리 조각이 삐죽 */
export function drawBolus(r: Raster, x: number, y: number, R: number) {
  ellipse(r, x, y, R, R * 0.85, 0, [128, 106, 80]);
  line(r, x - R * 0.3, y, x - R * 1.5, y - R * 0.7, [70, 55, 40], Math.max(1, Math.round(R * 0.3)));
  line(r, x + R * 0.2, y + R * 0.3, x + R * 1.3, y + R * 1.0, [70, 55, 40], Math.max(1, Math.round(R * 0.3)));
}

/** 점마다 고정된 난수 (거미줄이 자라도 이미 깐 실 모양은 그대로) */
function hash(n: number) {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** 실 매트: 거미줄을 뿜어 치지 않고, 걸어 다닌 자취(배 끝을 좌우로 흔든 지그재그)를 따라 실을 깐다.
 *  자취를 그대로 이으면 낙서처럼 보여서, 자취 위 점끼리 팽팽한 직선 실로 엇갈려 잇고 겹친 곳은 뿌옇게 한다.
 *  도트가 아니라 화면 해상도로 가늘게. px = 화면 배율 */
let haze: HTMLCanvasElement | undefined, hazeDark: HTMLCanvasElement | undefined;
/** 가장자리가 부드럽게 사라지는 점 하나 (32px) */
function soft(rgb: string) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 32;
  const h = cv.getContext('2d')!, g = h.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, `rgba(${rgb},1)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  h.fillStyle = g;
  h.fillRect(0, 0, 32, 32);
  return cv;
}
export function drawSilk(c: CanvasRenderingContext2D, w: Web, px: number) {
  const p = w.pts, n = p.length / 2;
  const X = (i: number) => p[i * 2]! * px, Y = (i: number) => p[i * 2 + 1]! * px;
  // 1. 얇은 막: 실이 여러 겹 지난 곳일수록 뿌옇게 쌓인다 (부드러운 점 하나를 미리 그려 두고 찍는다)
  haze ??= soft('236,236,246');
  hazeDark ??= soft('71,71,74'); // 흰 막을 brightness(0.3) 한 색. canvas filter는 점마다 걸려 아주 느려서 미리 칠해 둔다
  const R = Math.max(2.4, w.r * 0.2) * px;
  // 흰 바탕용 회색 막을 먼저 깐다 (어두운 바탕에선 묻혀서 안 보인다)
  c.globalAlpha = 0.03;
  for (let i = 0; i < n; i += 2) if (p[i * 2]! >= 0) c.drawImage(hazeDark, X(i) - R, Y(i) - R, R * 2, R * 2);
  c.globalAlpha = 0.018;
  for (let i = 0; i < n; i += 2) if (p[i * 2]! >= 0) c.drawImage(haze, X(i) - R, Y(i) - R, R * 2, R * 2);
  c.globalAlpha = 1;
  // 2. 실: 자취 위 두 점을 곧게 잇는다. 지그재그를 가로질러 엇갈리며 그물처럼 된다
  const chords = (pass: number) => {
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const k = i + 2 + Math.floor(hash(w.seed + i * 131 + pass * 7777) * 18);
      if (k >= n || p[i * 2]! < 0 || p[k * 2]! < 0) continue;
      const x0 = X(i), y0 = Y(i), x1 = X(k), y1 = Y(k);
      if (Math.hypot(x1 - x0, y1 - y0) > w.r * px * 0.6) continue;
      const j = (q: number) => (hash(w.seed + i * 17 + q + pass * 31) - 0.5) * px;
      c.moveTo(x0 + j(1), y0 + j(2));
      c.lineTo(x1 + j(3), y1 + j(4));
    }
  };
  c.lineCap = 'round';
  // 첫 겹 아래 옅은 그림자. 흰 배경에서도 실이 보이게 (어두운 배경에선 거의 티 안 남)
  chords(0);
  c.lineWidth = 1.2;
  c.strokeStyle = 'rgba(70,62,52,0.13)';
  c.stroke();
  c.lineWidth = 0.4;
  c.strokeStyle = 'rgba(240,240,248,0.2)';
  c.stroke();
  chords(1);
  c.lineWidth = 1.2;
  c.strokeStyle = 'rgba(70,62,52,0.06)';
  c.stroke();
  c.lineWidth = 0.4;
  c.strokeStyle = 'rgba(240,240,248,0.12)';
  c.stroke();
  // 엉킨 가닥: 다른 때 지나간 자취끼리도 이어져 자취 사이 빈 곳이 막처럼 메워진다
  c.beginPath();
  for (let i = 0; i < n; i += 2) {
    const k = Math.floor(hash(w.seed ^ (i * 7919)) * n);
    if (p[i * 2]! < 0 || p[k * 2]! < 0) continue;
    if (Math.hypot(X(k) - X(i), Y(k) - Y(i)) > w.r * px * 0.5) continue;
    c.moveTo(X(i), Y(i));
    c.lineTo(X(k), Y(k));
  }
  c.strokeStyle = 'rgba(240,240,248,0.1)';
  c.stroke();
  // 3. 실이 겹친 곳에 반짝 맺힌 빛
  c.fillStyle = 'rgba(255,255,255,0.45)';
  for (let i = 0; i < n; i++) if (p[i * 2]! >= 0 && hash(w.seed ^ (i * 2654435761)) < 0.05) c.fillRect(X(i) - 0.5, Y(i) - 0.5, 1, 1);
}

// ---- 꾸미기 물건 (R = 크기 기준, 거미 크기에 맞춘다) ----
const BARK: RGB = [116, 82, 52];

const CORK: RGB[] = [[46, 32, 22], [74, 53, 36], [104, 76, 51], [138, 103, 70]]; // 그늘 → 볕 받은 결
const CUT: RGB = [176, 128, 84]; // 잘린 단면 (속껍질)

/** 코르크 은신처: 반으로 쪼갠 굵은 나무껍질 터널을 앞에서 비스듬히 내려다본 모양.
 *  울퉁불퉁 세로로 갈라진 껍질 윗면 + 앞쪽에 둥근 입구(밝은 단면 테두리 · 어두운 속).
 *  거미 위에 덮어 그려서, 쉬는 거미는 머리를 입구 속에 넣고 엉덩이만 밖에 보인다 */
export function drawCork(r: Raster, x: number, y: number, R: number) {
  const hw = R * 0.95, yF = y + R * 0.55, yB = y - R * 0.7, aH = R * 0.74, t = 0.2;
  ellipse(r, x + R * 0.18, y + R * 0.12, hw * 1.12, (yF - yB) * 0.62, 0, [0, 0, 0], false, 60); // 바닥 그림자
  for (let py = Math.floor(yB - aH - 1); py <= Math.ceil(yF); py++)
    for (let px = Math.floor(x - hw * 1.1); px <= Math.ceil(x + hw * 1.1); px++) {
      const v = py + 0.5 - y, w = hw * (1 + 0.06 * Math.sin(v * 0.7) + 0.04 * Math.sin(v * 1.9 + 1)); // 껍질 가장자리가 울퉁불퉁
      const u = (px + 0.5 - x) / w;
      if (Math.abs(u) > 1) continue;
      const top = aH * Math.sqrt(1 - u * u), fy = py + 0.5 - yF;
      if (fy <= 0 && u * u + (fy / aH) ** 2 <= 1) {
        // 앞쪽 입구: 단면 고리와 어두운 속
        if ((u / (1 - t * 0.6)) ** 2 + (fy / (aH * (1 - t))) ** 2 <= 1) r.px(px, py, fy > -aH * 0.25 ? [16, 11, 8] : [30, 21, 14]);
        else r.px(px, py, fy < -aH * 0.55 || u < 0 ? CUT : shade(CUT, 0.8));
        continue;
      }
      if (py + 0.5 < yB - top || py + 0.5 > yF - top) continue;
      // 윗면: 원통 굴곡에 왼쪽 위 빛 + 세로로 갈라진 홈 + 옹이
      const lum = Math.max(0, -0.5 * u + 0.86 * Math.sqrt(1 - u * u));
      const ph = u * 11 + Math.sin(v * 0.45) * 1.4 + Math.sin(v * 0.17) + 1.57; // 홈 사이 결, 군데군데 끊긴다
      const crack = Math.sin(ph - 1.57) > 0.78 && hash((Math.floor(ph / 6.283) * 7919) ^ Math.floor(v / 3)) > 0.3;
      const knob = hash((Math.round(u * 24) * 977) ^ (Math.round(v) * 131)) < 0.07;
      let i = Math.min(3, Math.floor(lum * 3.4 + 0.3)) - (crack ? 2 : 0) + (knob && !crack ? 1 : 0);
      if (Math.abs(u) > 0.93 || py + 0.5 < yB - top + 1) i = 0; // 테두리
      r.px(px, py, CORK[Math.max(0, Math.min(3, i))]!);
    }
}

/** 나뭇가지: 비스듬한 가지에 잔가지와 잎 몇 장 */
export function drawBranch(r: Raster, x: number, y: number, R: number) {
  const w = Math.max(2, Math.round(R * 0.22)), C: RGB = [104, 76, 48];
  line(r, x - R * 1.6, y + R * 0.5, x + R * 1.6, y - R * 0.5, C, w);
  line(r, x - R * 0.4, y + R * 0.12, x - R * 0.7, y - R * 0.6, C, Math.max(1, w - 1));
  line(r, x + R * 0.6, y - R * 0.2, x + R * 1.0, y + R * 0.4, C, Math.max(1, w - 1));
  for (const [lx, ly] of [[-0.7, -0.65], [1.0, 0.45], [1.6, -0.55]] as const) ellipse(r, x + lx * R, y + ly * R, R * 0.22, R * 0.12, 0.6, [86, 140, 64]);
}

/** 물그릇: 살짝 비스듬히 내려다본 도자기 그릇. 두꺼운 테두리 · 바깥 옆면 · 안쪽 벽 그늘 · 물.
 *  level = 물 양 0~1 (줄수록 수면이 내려가 안쪽 벽이 더 보이고, 다 마르면 바닥에 물 자국만) */
export function drawWater(r: Raster, x: number, y: number, R: number, level: number) {
  const rx = R * 0.75, ry = R * 0.55;
  ellipse(r, x, y + ry * 0.28, rx, ry, 0, [104, 88, 76], false); // 바깥 옆면
  ellipse(r, x, y, rx, ry, 0, [178, 160, 140]); // 테두리 윗면
  const ix = rx * 0.72, iy = ry * 0.66;
  ellipse(r, x, y, ix, iy, 0, [96, 82, 72], false); // 안쪽 벽 (그늘)
  ellipse(r, x, y + iy * 0.25, ix * 0.92, iy * 0.75, 0, [124, 108, 94], false); // 그릇 바닥
  if (level <= 0.02) {
    for (const [dx, dy] of [[-0.3, 0.2], [0.2, 0.05], [0.05, 0.4]] as const) r.px(x + dx * ix, y + dy * iy, [160, 146, 128]);
    return;
  }
  // 수면: 물이 줄면 작아지고 아래로 내려간다
  const k = 0.45 + 0.55 * level, wx = ix * 0.95 * k, wy = iy * 0.85 * k, wyc = y + iy * 0.25 * (1 - k) + iy * 0.12;
  ellipse(r, x, wyc, wx, wy, 0, [58, 108, 160], false);
  ellipse(r, x, wyc + wy * 0.3, wx * 0.8, wy * 0.55, 0, [76, 132, 182], false); // 아래쪽이 밝게 비침
  line(r, x - wx * 0.55, wyc - wy * 0.45, x - wx * 0.1, wyc - wy * 0.45, [206, 228, 244]); // 하이라이트 줄
  r.px(x + wx * 0.25, wyc - wy * 0.2, [206, 228, 244]);
}

/** 놀아 주는 깃털 장난감 (마우스를 따라다닌다). t = 시간, 살랑살랑 */
export function drawFeather(r: Raster, x: number, y: number, t: number) {
  const a = -0.9 + Math.sin(t * 6) * 0.25, fx = Math.cos(a), fy = Math.sin(a);
  for (let i = 0; i <= 18; i++) {
    const u = i - 2, half = i < 3 ? 0 : Math.sin(((i - 3) / 15) * Math.PI) * 5;
    const cx = x + fx * u, cy = y + fy * u;
    line(r, cx - fy * half, cy + fx * half, cx + fy * half, cy - fx * half, i % 4 ? [232, 104, 84] : [246, 214, 120], 1);
  }
  line(r, x - fx * 3, y - fy * 3, x + fx * 16, y + fy * 16, [250, 244, 232], 1);
}

/** 먹이가 실을 밟아 흔드는 진동: 퍼지는 고리 (t = 0~1) */
export function drawRipple(r: Raster, x: number, y: number, R: number, t: number) {
  const rr = R * (0.4 + t), n = Math.max(8, Math.round(rr * 4));
  for (let i = 0; i < n; i++) r.px(x + Math.cos((i / n) * 6.283) * rr, y + Math.sin((i / n) * 6.283) * rr, [150, 146, 140], Math.round(200 * (1 - t)));
}

export const legColor = (sp: Species, instar: number) => paletteFor(sp, instar).legs;

const FANG: RGB = [24, 16, 14];

/** 마우스 반응 자세의 다리 (len, 넓적다리 각, 정강이 각) */
function actLeg(act: NonNullable<SpiderOpts['act']>, i: number, s: number, len: number, a1: number, a2: number, lift: number): [number, number, number] {
  const to = (x: number, y: number) => x + (y - x) * lift;
  if (act.kind === 'tap') {
    // 한쪽 앞다리를 들어 앞으로 내밀었다가, 톡 하고 짧게 뻗어 건드리고 다시 당긴다
    if (i !== 0 || s !== (act.side ?? 1)) return [len, a1, a2];
    const e = Math.min(1, act.t / 0.5), e2 = e * e * (3 - 2 * e);
    const ph = (act.t * 1.6) % 1, k = act.t > 0.5 && ph < 0.3 ? Math.sin((ph / 0.3) * Math.PI) : 0;
    const [ra, rb] = [0.5 - 0.28 * k, 0.45 - 0.43 * k]; // 들고 있는 자세 → 톡
    return [len * (1 + 0.06 * k), a1 + (ra - a1) * e2, a2 + (rb - a2) * e2];
  }
  if (act.kind === 'drink') {
    // 앞 두 쌍을 그릇 테두리 양옆으로 벌려 걸친다
    if (i >= 2) return [len, a1, a2];
    const e = Math.min(1, act.t / 0.8), e2 = e * e * (3 - 2 * e);
    return [len, a1 + (i === 0 ? 0.3 : 0.15) * e2, a2 + (i === 0 ? 0.25 : 0.1) * e2];
  }
  if (act.kind === 'threat') {
    // 뒷다리 두 쌍은 넓게 벌려 몸을 받친다
    if (i >= 2) return [len, a1 + 0.15 * lift, a2];
    // 앞 두 쌍을 치켜들어 V자로 벌린다. 다리 길이는 그대로, 끝이 살랑인다
    // strike: 앞으로 내리치는 순간 (다리가 모이며 앞으로 쭉)
    const st = act.strike ?? 0, wave = Math.sin(act.t * 4 + s + i) * 0.1 * (1 - st) * lift;
    const [a0, b0] = i === 0 ? [0.4, 0.1] : [0.75, 0.4];
    return [len, to(a1, a0 * (1 - 0.7 * st)) + wave, to(a2, b0 * (1 - 0.9 * st)) + wave];
  }
  // kick: 한쪽 뒷다리로만 배를 빠르게 긁어 내리고 천천히 되돌린다. 반대쪽 뒷다리는 버틴다
  if (i !== 3) return [len, a1, a2];
  if (s !== (act.side ?? 1)) return [len, a1 + 0.15, a2 + 0.1];
  const ph = (act.t * 3.5) % 1, k = ph < 0.25 ? 1 - (ph / 0.25) * 2 : -1 + ((ph - 0.25) / 0.75) * 2;
  return [len, 2.75 + k * 0.35, 3.6 + k * 0.7];
}
