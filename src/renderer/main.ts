import type { TaraApi } from '../preload';
import { ADULT, isOld, lifespanDays, matureMale, randomSex, sexKnown, bodyLen, cricketLen, DAY_MS, eat, eatSec, feedsNeeded, legSpan, newSave, realCm, stageName, step, wantsFood, type Save, type SimEvent, type Web, WEB_MAX_PTS } from '../shared/sim';
import { KIND_NAME, TEMPER_NAME, SPECIES, SPECIES_LIST, type Kind } from '../shared/species';
import { drawBolus, drawBurrow, drawCricket, drawFlower, drawGhost, drawSilk, drawWorm, drawSpider, legColor, Raster } from './draw';

declare global {
  interface Window { tara: TaraApi }
}
const api = window.tara;

/** 화면 픽셀 3칸 = 게임 도트 1칸 */
const PIX = 3;
const MAX_CRICKETS = 6;

const cv = document.getElementById('c') as HTMLCanvasElement;
const ctx = cv.getContext('2d')!;
const bubbleEl = document.getElementById('bubble')!;
const pickerEl = document.getElementById('picker')!;
const webCv = document.getElementById('w') as HTMLCanvasElement;
const webCtx = webCv.getContext('2d')!;
let webSig = '';
let W = 0, H = 0;
let r: Raster;
function resize() {
  W = Math.ceil(innerWidth / PIX);
  H = Math.ceil(innerHeight / PIX);
  cv.width = W;
  cv.height = H;
  cv.style.width = `${W * PIX}px`;
  cv.style.height = `${H * PIX}px`;
  r = new Raster(ctx, W, H);
  webCv.width = innerWidth * devicePixelRatio;
  webCv.height = innerHeight * devicePixelRatio;
  webCv.style.width = `${innerWidth}px`;
  webCv.style.height = `${innerHeight}px`;
  webSig = '';
}
resize();
addEventListener('resize', resize);

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const burrow = () => ({ x: W - 34, y: H - 30 });

// ---- 상태 ----
let DAY = DAY_MS;
let save: Save | null = null;
type FoodKind = 'cricket' | 'worm';
const FOOD_NAME: Record<FoodKind, string> = { cricket: '귀뚜라미', worm: '밀웜' };
/** 먹이: 귀뚜라미는 통통 뛰고, 밀웜은 꿈틀꿈틀 천천히 긴다 */
interface Prey { kind: FoodKind; x: number; y: number; ang: number; len: number; t: number; air: number; vx: number; vy: number }
/** 먹는 데 걸리는 시간(초) */
let foods: Prey[] = [];
type Mode = 'rest' | 'walk' | 'web' | 'stalk' | 'lunge' | 'eat' | 'hide' | 'flee' | 'threat' | 'kick' | 'carry';
const m = {
  x: 0, y: 0, ang: 0, gait: 0, mode: 'rest' as Mode, t: 3, tx: 0, ty: 0,
  then: undefined as (() => void) | undefined, prey: undefined as Prey | undefined,
  web: undefined as Web | undefined, eating: undefined as { kind: FoodKind; len: number } | undefined, hidden: false,
  /** 걸음 리듬: pause 동안 멈칫, burst 동안 움직임. actT = 마우스 반응 자세가 시작된 뒤 시간 */
  pause: 0, burst: 0, actT: 0,
};

const sp = () => SPECIES[save!.speciesId]!;
const kind = (): Kind => sp().kind;
const span = () => legSpan(sp(), save!.instar);
const L = () => bodyLen(sp(), save!.instar);

// ---- 말풍선 ----
let bubbleTimer = 0;
function bubble(text: string, x = m.x, y = m.y - span() * 0.6) {
  bubbleEl.textContent = text;
  bubbleEl.style.display = 'block';
  bubbleEl.style.left = `${clamp(x * PIX, 140, innerWidth - 140)}px`;
  bubbleEl.style.top = `${clamp(y * PIX - 6, 60, innerHeight)}px`;
  clearTimeout(bubbleTimer);
  bubbleTimer = window.setTimeout(() => (bubbleEl.style.display = 'none'), 4000);
}

// ---- 저장 ----
const snapshot = () => JSON.stringify({ ...save!, pos: { x: m.x, y: m.y }, savedAt: Date.now() });
const persist = () => save && api.save(snapshot());
// 화면이 작아지면(외부 모니터 → 노트북) 밖에 남은 껍질·찌꺼기는 안으로 당기고, 밖의 거미줄은 걷는다
addEventListener('resize', () => {
  if (!save) return;
  for (const o of [...save.molts, ...save.boluses]) Object.assign(o, { x: clamp(o.x, 3, W - 3), y: clamp(o.y, 3, H - 3) });
  save.webs = save.webs.filter((w) => w.x < W && w.y < H);
});
addEventListener('beforeunload', () => {
  if (!save) return;
  if (m.mode === 'eat' || m.mode === 'carry') eat(save); // 먹던 중에 꺼지면 그 먹이는 다 먹은 걸로 친다
  api.saveSync(snapshot());
});
setInterval(persist, 15_000);

// ---- 행동 ----
const rest = (t: number) => Object.assign(m, { mode: 'rest', t, hidden: false });
const hide = (t: number) => Object.assign(m, { mode: 'hide', t, hidden: true });
function walkTo(x: number, y: number, then?: () => void) {
  Object.assign(m, { mode: 'walk', tx: clamp(x, 4, W - 4), ty: clamp(y, 4, H - 4), then, hidden: false });
}

/** 쉴 곳: 버로우성은 굴, 나머지는 가장 촘촘한 거미줄 (없으면 지금 자리) */
function home() {
  if (kind() === 'fossorial') return burrow();
  const w = [...save!.webs].sort((a, b) => b.pts.length - a.pts.length)[0];
  return w ?? { x: m.x, y: m.y };
}

/** 기분 내키면 근처 거미줄을 보강하거나, 지금 있는 곳(버로우성은 굴 입구)에 새로 친다 */
function pickWeb(): Web {
  const s = save!;
  const at = kind() === 'fossorial' ? burrow() : { x: m.x, y: m.y };
  const near = s.webs.find((w) => w.pts.length < WEB_MAX_PTS * 2 && dist(w, at) < span() * 2 + 20);
  if (near) return near;
  const w = { x: at.x, y: at.y, r: span() * rand(0.9, kind() === 'arboreal' ? 2.2 : 1.5), seed: Math.floor(Math.random() * 2 ** 31), pts: [] as number[] };
  s.webs.push(w);
  if (s.webs.length > 12) s.webs.shift(); // 오래된 줄은 삭아서 사라진다
  return w;
}

function decide() {
  const s = save!;
  if (s.phase === 'dead') return rest(9999);
  // 늙으면 오래 쉰다
  if (isOld(s, Date.now(), DAY) && Math.random() < 0.6) return rest(rand(60, 180));
  if (s.phase !== 'normal') {
    const h = home();
    if (kind() === 'fossorial' && dist(m, h) < 1.5) return hide(rand(60, 180)); // 이미 굴 속: 걷기 시작하며 잠깐 보이지 않게
    return walkTo(h.x, h.y, () => (kind() === 'fossorial' ? hide(rand(60, 180)) : rest(rand(60, 180))));
  }
  const q = Math.random();
  if (q < (kind() === 'arboreal' ? 0.28 : 0.16)) {
    const w = pickWeb();
    return walkTo(w.x, w.y, () => {
      w.pts.push(-1, -1); // 지난번 자취와 잇지 않는다
      Object.assign(m, { mode: 'web', t: rand(10, 18), tx: w.x, ty: w.y, web: w });
    });
  }
  // 버로우성도 가끔은 굴 밖으로 나와 굴 근처를 한 바퀴 돌고 들어간다
  if (kind() === 'fossorial' && q < 0.55) {
    const b = burrow();
    return walkTo(b.x, b.y, () => hide(rand(20, 60)));
  }
  const pad = span();
  let x = rand(pad, W - pad), y = rand(pad, H - pad);
  // 사는 층을 주로 지킨다: 나무위성 위쪽, 배회성 아래쪽, 버로우성 굴 주변
  if (Math.random() < 0.85) {
    if (kind() === 'arboreal') y = rand(pad, Math.max(pad + 1, H * 0.3));
    else if (kind() === 'terrestrial') y = rand(Math.min(H * 0.65, H - pad - 1), H - pad);
    else {
      const b = burrow(), R = span() * 3 + 80;
      x = clamp(b.x + rand(-R, R * 0.3), pad, W - pad);
      y = clamp(b.y + rand(-R, R * 0.3), pad, H - pad);
    }
  }
  walkTo(x, y, () => rest(rand(8, 50)));
}

/** 배고프고 귀뚜라미가 가까우면 사냥 시작 */
function huntCheck(): boolean {
  if (!wantsFood(save!) || !foods.length) return false;
  const reach = m.mode === 'hide' ? span() * 1.4 + 12 : span() * 2.5 + 40;
  let best: Prey | undefined, bd = reach;
  for (const c of foods) if (dist(m, c) < bd) [best, bd] = [c, dist(m, c)];
  if (!best) return false;
  Object.assign(m, { prey: best, hidden: false, mode: bd < L() * 2 + best.len ? 'lunge' : 'stalk' });
  return true;
}

function moveToward(tx: number, ty: number, spd: number, dt: number, turn = 4): boolean {
  const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy);
  if (d < 1.5) return true;
  const diff = wrap(Math.atan2(dy, dx) - m.ang);
  const dAng = clamp(diff, -turn * dt, turn * dt);
  m.ang += dAng;
  m.gait += Math.abs(dAng) * 3; // 제자리에서 돌 때도 발을 옮긴다
  if (Math.abs(diff) < 0.8) {
    const k = Math.min(d, spd * dt);
    m.x += Math.cos(m.ang) * k;
    m.y += Math.sin(m.ang) * k;
    // 발끝이 바닥에서 미끄러지지 않을 만큼: 한 번 짚는 동안 몸이 약 0.4 몸길이 나아간다
    m.gait += (k / Math.max(L(), 2)) * 10;
  }
  return false;
}

/** 종마다 걷는 리듬: 느긋한 종은 몇 걸음마다 멈칫, 예민한 종은 짧게 쏜살같이 달리고 멈춘다 */
function walkSpd(spd: number, dt: number) {
  const style = sp().walk;
  if (style === 'steady') return spd;
  if (m.pause > 0) {
    m.pause -= dt;
    return 0;
  }
  if ((m.burst -= dt) <= 0) {
    m.pause = style === 'dart' ? rand(0.5, 2) : rand(0.3, 1);
    m.burst = style === 'dart' ? rand(0.3, 0.8) : rand(0.8, 2);
  }
  return style === 'dart' ? spd * 2.2 : spd * 0.8;
}

// ---- 마우스 반응 ----
let cursor = { x: -1e4, y: -1e4 };
let calmUntil = 0;
let hairs: { x: number; y: number; vx: number; vy: number; life: number }[] = [];

/** 반응할 기분인지: 3번에 1번꼴. 한 번 정하면 몇 초는 다시 묻지 않는다 (마우스를 대고 흔들어도 매번 반응하지 않게) */
function moody(now: number) {
  const yes = Math.random() < 0.35;
  calmUntil = now + (yes ? rand(6, 10) : rand(3, 6));
  return yes;
}

/** 마우스가 거미 가까이 오면 종의 성격대로 반응한다. 한 번 반응하면 몇 초는 무시 */
function react() {
  const s = save;
  if (!s || (s.phase !== 'normal' && s.phase !== 'premolt')) return;
  if (!['rest', 'walk', 'web', 'stalk', 'hide'].includes(m.mode)) return;
  const now = performance.now() / 1000;
  if (now < calmUntil) return;
  if (m.hidden) {
    // 굴 속의 사나운 녀석은 입구를 건드리면 튀어나와 위협한다. 나머지는 더 깊이 숨는다
    // 탈피 준비 중엔 입구를 막고 나오지 않는다
    if (s.phase !== 'normal' || sp().temper !== 'defensive' || dist(cursor, burrow()) > span() * 0.7 + 10 || !moody(now)) return;
    m.hidden = false;
  } else if (dist(cursor, m) > span() * 0.7 + 8 || !moody(now)) return;
  const away = Math.atan2(m.y - cursor.y, m.x - cursor.x);
  const to = (d: number) => [clamp(m.x + Math.cos(away) * d, 4, W - 4), clamp(m.y + Math.sin(away) * d, 4, H - 4)] as const;
  switch (sp().temper) {
    case 'skittish': {
      const [x, y] = to(span() * 3 + 40);
      return void Object.assign(m, { mode: 'flee', tx: x, ty: y, prey: undefined });
    }
    case 'calm': {
      const [x, y] = to(span() + 15);
      return walkTo(x, y, () => rest(rand(8, 20)));
    }
    case 'defensive':
      return void Object.assign(m, { mode: 'threat', t: rand(2.5, 4), actT: 0, prey: undefined });
    case 'kicker':
      return void Object.assign(m, { mode: 'kick', t: rand(1.5, 2.5), actT: 0, prey: undefined });
  }
}

function moveHairs(dt: number) {
  for (const h of hairs) {
    h.x += h.vx * dt;
    h.y += h.vy * dt;
    h.vx *= 1 - dt * 1.5;
    h.vy *= 1 - dt * 1.5;
    h.life -= dt * 0.8;
  }
  hairs = hairs.filter((h) => h.life > 0);
}

function think(dt: number) {
  const s = save!;
  if (s.phase === 'molting' || s.phase === 'dead') return; // 뒤집혀 꼼짝 않는다
  const spd = (6 + span() * 0.35) * sp().speed * (isOld(s, Date.now(), DAY) ? 0.5 : 1);
  const preyGone = () => !m.prey || !foods.includes(m.prey) || !wantsFood(s);
  switch (m.mode) {
    case 'walk':
      if (huntCheck()) break;
      if (moveToward(m.tx, m.ty, walkSpd(spd, dt), dt)) {
        const f = m.then;
        rest(5);
        m.then = undefined;
        f?.();
      }
      break;
    case 'rest':
    case 'hide':
      if (huntCheck()) break;
      if ((m.t -= dt) <= 0) decide();
      break;
    case 'web': {
      if (huntCheck()) break;
      m.t -= dt;
      // 배 끝 실젖을 바닥에 대고 이리저리 천천히 걸으며 실을 깐다
      const w = m.web!;
      if (moveToward(m.tx, m.ty, spd * 0.3, dt, 2.5)) {
        // 짧게 짧게 방향을 틀며 (범위를 벗어나면 가운데 쪽으로) 같은 자리를 여러 번 덮는다
        const back = dist(m, w) > w.r * 0.7 ? Math.atan2(w.y - m.y, w.x - m.x) : m.ang;
        const a = back + rand(-1.6, 1.6), d = rand(0.15, 0.45) * w.r;
        m.tx = clamp(m.x + Math.cos(a) * d, 2, W - 2);
        m.ty = clamp(m.y + Math.sin(a) * d, 2, H - 2);
      }
      // 배 끝을 좌우로 흔들며 실을 바른다
      const sway = Math.sin(m.t * 9) * L() * 0.35;
      const sx = m.x - Math.cos(m.ang) * L() * 0.75 - Math.sin(m.ang) * sway;
      const sy = m.y - Math.sin(m.ang) * L() * 0.75 + Math.cos(m.ang) * sway;
      const n = w.pts.length;
      if (n < WEB_MAX_PTS * 2 && (w.pts[n - 2]! < 0 || Math.hypot(sx - w.pts[n - 2]!, sy - w.pts[n - 1]!) > 1.2))
        w.pts.push(Math.round(sx * 10) / 10, Math.round(sy * 10) / 10);
      if (m.t <= 0) {
        persist();
        rest(rand(20, 60));
      }
      break;
    }
    case 'stalk':
      if (preyGone()) return void rest(3);
      moveToward(m.prey!.x, m.prey!.y, spd * 0.4, dt);
      if (dist(m, m.prey!) < L() * 1.6 + m.prey!.len) m.mode = 'lunge';
      break;
    case 'lunge':
      if (preyGone()) return void rest(3);
      moveToward(m.prey!.x, m.prey!.y, spd * 4, dt, 12);
      if (dist(m, m.prey!) < L() * 0.7 + m.prey!.len * 0.5) {
        foods = foods.filter((c) => c !== m.prey);
        const got = { kind: m.prey!.kind, len: m.prey!.len }, h = home();
        // 버로우성은 굴로, 나무위성은 제 거미줄 은신처로 물고 가서 먹는다. 배회성은 그 자리에서
        if (kind() !== 'terrestrial' && dist(m, h) > 6) Object.assign(m, { mode: 'carry', eating: got, prey: undefined, tx: h.x, ty: h.y });
        else Object.assign(m, { mode: 'eat', t: eatSec(sp()), eating: got, prey: undefined });
      }
      break;
    case 'eat':
      if ((m.t -= dt) <= 0) {
        eat(s);
        // 다 먹고 남은 찌꺼기를 뭉쳐 버린다. 굴 속에서 먹었으면 입구 밖으로 내놓는다
        const b = m.hidden ? { x: burrow().x - span() * 0.4 - rand(3, 10), y: burrow().y - rand(0, 8) } : { x: m.x + Math.cos(m.ang) * L() * 0.6, y: m.y + Math.sin(m.ang) * L() * 0.6 };
        s.boluses.push({ x: clamp(b.x, 3, W - 3), y: clamp(b.y, 3, H - 3), r: Math.max(2.5, (m.eating?.len ?? 4) * 0.35) });
        if (s.boluses.length > 10) s.boluses.shift();
        persist();
        if (m.hidden) hide(rand(20, 60));
        else rest(rand(30, 90));
      }
      break;
    case 'carry':
      // 먹이를 문 채 집으로. 굴에 닿으면 들어가서 먹는다
      if (moveToward(m.tx, m.ty, spd * 0.7, dt)) Object.assign(m, { mode: 'eat', t: eatSec(sp()), hidden: kind() === 'fossorial' });
      break;
    case 'flee':
      // 후다닥: 평소의 몇 배로 튀어 달아났다가 그 자리에 얼어붙는다
      if (moveToward(m.tx, m.ty, spd * 3, dt, 10)) rest(rand(4, 10));
      break;
    case 'threat':
    case 'kick': {
      m.actT += dt;
      // 위협은 마우스를 마주 보고, 털 날리기는 엉덩이를 마우스 쪽으로 돌린다
      const face = Math.atan2(cursor.y - m.y, cursor.x - m.x) + (m.mode === 'kick' ? Math.PI : 0);
      const turn = clamp(wrap(face - m.ang), -5 * dt, 5 * dt);
      m.ang += turn;
      m.gait += Math.abs(turn) * 3;
      if (m.mode === 'kick' && m.actT > 0.3) {
        // 배 끝에서 털이 마우스 쪽으로 흩날린다
        for (let n = Math.random() * dt * 40; n > 0; n--) {
          const a = m.ang + Math.PI + rand(-0.6, 0.6), v = rand(10, 24);
          hairs.push({ x: m.x - Math.cos(m.ang) * L() * 0.7, y: m.y - Math.sin(m.ang) * L() * 0.7, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 });
        }
      }
      if ((m.t -= dt) <= 0) {
        // 사나운 버로우성은 굴로 돌아가고, 털 날린 녀석은 슬금슬금 자리를 뜬다
        if (kind() === 'fossorial') walkTo(burrow().x, burrow().y, () => hide(rand(30, 90)));
        else if (m.mode === 'kick') walkTo(m.x - Math.cos(m.ang) * (span() + 20), m.y - Math.sin(m.ang) * (span() + 20), () => rest(rand(8, 20)));
        else rest(rand(5, 15));
      }
      break;
    }
  }
  m.x = clamp(m.x, 2, W - 2);
  m.y = clamp(m.y, 2, H - 2);
}

function moveFoods(dt: number) {
  for (const c of foods) {
    if (c.kind === 'worm') {
      // 방향을 조금씩 틀며 기다가 가끔 멈칫
      c.t -= dt;
      if (c.t < -rand(1, 3)) c.t = rand(2, 6);
      if (c.t > 0) {
        c.ang += rand(-1, 1) * dt * 2.5;
        c.x += Math.cos(c.ang) * c.len * 0.5 * dt;
        c.y += Math.sin(c.ang) * c.len * 0.5 * dt;
        if (c.x < 3 || c.x > W - 3 || c.y < 3 || c.y > H - 3) c.ang += Math.PI;
        c.x = clamp(c.x, 3, W - 3);
        c.y = clamp(c.y, 3, H - 3);
      }
      continue;
    }
    if (c.air > 0) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.air -= dt;
      if (c.x < 3 || c.x > W - 3) c.vx = -c.vx;
      if (c.y < 3 || c.y > H - 3) c.vy = -c.vy;
      c.x = clamp(c.x, 3, W - 3);
      c.y = clamp(c.y, 3, H - 3);
    } else if ((c.t -= dt) <= 0) {
      c.ang += rand(-1.3, 1.3);
      const d = c.len * rand(2, 6);
      Object.assign(c, { air: 0.25, vx: (Math.cos(c.ang) * d) / 0.25, vy: (Math.sin(c.ang) * d) / 0.25, t: rand(1, 4) });
    }
  }
}

let devQuickMolt = false;
function onSim(ev: SimEvent, offline = false) {
  const s = save!;
  if (ev === 'molt') {
    if (devQuickMolt) s.phaseUntil = Date.now() + 4000; // 개발용: 말랑한 단계는 4초만
    devQuickMolt = false;
    // 벗은 껍질은 제자리에, 새 몸은 조금 앞으로 기어 나온다
    s.molts.push({ x: m.x, y: m.y, instar: s.instar - 1, angle: m.ang });
    m.x += Math.cos(m.ang) * L() * 1.3;
    m.y += Math.sin(m.ang) * L() * 1.3;
    persist();
  }
  if (offline) return;
  if (ev === 'premolt') bubble('배가 거뭇해졌어요. 탈피 준비 중이라 먹이를 거부해요');
  if (ev === 'molting') bubble('탈피 시작! 뒤집혀 있어도 괜찮아요');
  if (ev === 'molt') {
    const sexName = s.sex === 'male' ? '수컷' : '암컷';
    if (s.instar >= ADULT && s.sex === 'male')
      bubble('마지막 탈피! 성숙한 수컷이 됐어요.\n더듬이다리 끝 생식기관과 앞다리 갈고리가 생겼어요.\n남은 수명은 짧아요');
    else if (s.instar >= ADULT && s.molts.filter((o) => o.instar >= ADULT).length) bubble('성체 암컷의 탈피예요. 크기는 그대로지만 새 옷을 입었어요');
    else if (s.instar >= ADULT) bubble('성체 암컷이 됐어요! 암컷은 오래 살고, 다 커도 가끔 탈피해요');
    else if (s.instar === 4) bubble(`${s.instar}령이 되었어요! 탈피 껍질로 확인해 보니 ${sexName}이에요`);
    else bubble(`${s.instar}령이 되었어요! (${stageName(s.instar)})\n껍질은 클릭해서 치워 주세요`);
  }
  if (ev === 'death') deathAnim = performance.now() / 1000;
  if (ev === 'death') bubble(`${sp().name}가 무지개다리를 건넜어요.\n메뉴의 '새로 입양하기'로 새 스파이더링을 맞을 수 있어요`);
  if (ev === 'hardened') bubble('몸이 단단해졌어요. 다시 먹이를 먹을 수 있어요');
}

// ---- 상태 문구 (트레이 메뉴·클릭) ----
function statusLines(): string[] {
  if (!save) return ['아직 입양한 타란튤라가 없어요'];
  const s = save, x = sp();
  const phase = {
    normal: m.mode === 'eat' || m.mode === 'carry' ? `${FOOD_NAME[m.eating?.kind ?? 'cricket']} 먹는 중…` : wantsFood(s) ? '배고파요 — 먹이를 주세요' : '배불러요',
    premolt: '탈피 준비 중 (먹이 거부)',
    molting: '탈피 중! 귀뚜라미를 넣지 마세요',
    soft: '갓 탈피함 — 단단해질 때까지 먹이 금지',
    dead: '세상을 떠났어요 — 새로 입양할 수 있어요',
  }[s.phase];
  const sexLine = !sexKnown(s)
    ? '성별: 아직 몰라요 (주버나일 때 탈피 껍질로 알 수 있어요)'
    : matureMale(s)
      ? `성별: 수컷 · 성숙${isOld(s, Date.now(), DAY) ? ' · 기력이 떨어졌어요' : ''}`
      : `성별: ${s.sex === 'male' ? '수컷' : '암컷'}${isOld(s, Date.now(), DAY) ? ' · 나이가 많이 들었어요' : ''}`;
  return [
    `${x.name} (${KIND_NAME[x.kind]})`,
    `${stageName(s.instar)} ${s.instar}령 · 다리 약 ${realCm(x, s.instar).toFixed(1)}cm`,
    sexLine,
    phase,
    s.phase === 'dead' ? '' : s.instar >= ADULT ? (s.sex === 'male' ? '성숙 수컷은 더 탈피하지 않아요' : '다 자란 성체 (가끔 탈피해요)') : `다음 탈피까지 먹이 ${Math.min(s.fed, feedsNeeded(s.instar))}/${feedsNeeded(s.instar)}`,
    ...(s.molts.length ? [`바닥에 탈피 껍질 ${s.molts.length}개`] : []),
    ...(s.boluses.length ? [`먹이 찌꺼기 ${s.boluses.length}개 (클릭해서 치워 주세요)`] : []),
  ].filter(Boolean);
}
/** 영혼이 떠오르기 시작한 시각(초) */
let deathAnim = -1;
let lastStatus = '';
setInterval(() => {
  const lines = statusLines();
  if (lines.join('\n') !== lastStatus) api.status(lines);
  lastStatus = lines.join('\n');
}, 2000);

// ---- 사용자가 해 주는 일 ----
/** 메뉴 막대 '먹이 주기': 거미 근처(바로 옆은 아니게)에 먹이가 떨어진다. 크기는 거미에 맞춰 */
function releaseFood(kind: FoodKind) {
  if (!save) return;
  if (foods.length >= MAX_CRICKETS) return bubble('먹이가 이미 많아요');
  const a = rand(0, Math.PI * 2), d = span() * 2 + rand(25, 70);
  const x = clamp(m.x + Math.cos(a) * d, 8, W - 8), y = clamp(m.y + Math.sin(a) * d, 8, H - 8);
  const len = cricketLen(sp(), save.instar) * (kind === 'worm' ? 1.3 : 1);
  const c: Prey = { kind, x, y, ang: rand(0, Math.PI * 2), len, t: 1, air: kind === 'cricket' ? 0.25 : 0, vx: rand(-20, 20), vy: rand(-20, 20) };
  foods.push(c);
  if (save.phase !== 'normal') bubble(`지금은 탈피 때문에 먹지 않아요.\n${FOOD_NAME[kind]}는 클릭해서 치워 주세요`, x, y);
  else if (!wantsFood(save)) bubble('아직 배가 안 고파 보여요', x, y);
}

api.onCmd((c) => {
  if (c === 'adopt') return showPicker();
  if (!save) return;
  if (c === 'cricket' || c === 'worm') releaseFood(c);
  if (c === 'cleanMolts') Object.assign(save, { molts: [], boluses: [] });
  if (c === 'clearWebs') save.webs = [];
  if (c === 'devAge') {
    if (save.diesAt === null) bubble('성체가 돼야 수명이 정해져요. 먼저 다음 탈피로 키워 주세요');
    else if (save.phase !== 'dead') {
      save.diesAt = Date.now() + 60_000;
      bubble('남은 수명 1분 (개발용)');
    }
  }
  if (c === 'devMolt') {
    // 개발용: 기다리지 않고 4초 뒤 탈피, 말랑한 단계도 4초
    if (save.phase === 'dead') bubble('이미 세상을 떠났어요');
    else if (matureMale(save)) bubble('성숙한 수컷은 더 탈피하지 않아요');
    else {
      Object.assign(save, { phase: 'molting', phaseUntil: Date.now() + 4000 });
      devQuickMolt = true;
      Object.assign(m, { mode: 'rest', t: 10, hidden: false, prey: undefined });
      bubble('탈피 시작! (개발용 빨리 감기)');
    }
  }
  persist();
});

type Hit = { k: 'spider' } | { k: 'bolus'; i: number } | { k: 'cricket'; c: Prey } | { k: 'molt'; i: number } | { k: 'web'; w: Web };
function hitTest(x: number, y: number): Hit | null {
  if (!save) return null;
  const p = { x, y };
  for (const c of foods) if (dist(p, c) < c.len + 2) return { k: 'cricket', c };
  if (m.hidden ? dist(p, burrow()) < 10 : dist(p, m) < L() * 0.8 + 2) return { k: 'spider' };
  const i = save.molts.findIndex((o) => dist(p, o) < bodyLen(sp(), o.instar) * 0.7 + 2);
  if (i >= 0) return { k: 'molt', i };
  const bi = save.boluses.findIndex((o) => dist(p, o) < o.r + 3);
  if (bi >= 0) return { k: 'bolus', i: bi };
  // 거미줄: 깐 실 가까이 (3칸 안)
  for (const w of save.webs)
    for (let j = 0; j < w.pts.length; j += 2) if (w.pts[j]! >= 0 && Math.hypot(x - w.pts[j]!, y - w.pts[j + 1]!) < 3) return { k: 'web', w };
  return null;
}

let interactive = false;
function setInteractive(on: boolean) {
  if (on !== interactive) api.interactive(on);
  interactive = on;
}
addEventListener('mousemove', (e) => {
  cursor = { x: e.clientX / PIX, y: e.clientY / PIX };
  if (pickerEl.style.display !== 'flex' && !drag) react();
  if (pickerEl.style.display === 'flex' || drag) return setInteractive(true);
  const hit = hitTest(e.clientX / PIX, e.clientY / PIX);
  setInteractive(!!hit);
  cv.style.cursor = hit ? 'pointer' : '';
});
/** 귀뚜라미 끌기. 조금만 움직이면 클릭(빼기)으로 본다 */
let drag: { x: number; y: number; moved: boolean; c: Prey } | null = null;
addEventListener('mousemove', (e) => {
  if (!drag || !save) return;
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4) drag.moved = true;
  if (!drag.moved) return;
  const x = e.clientX / PIX, y = e.clientY / PIX;
  Object.assign(drag.c, { x: clamp(x, 3, W - 3), y: clamp(y, 3, H - 3), air: 0, t: 1.5 }); // 잡고 있는 동안은 안 뛴다
});
addEventListener('mouseup', () => {
  if (!drag) return;
  if (!drag.moved) foods = foods.filter((c) => c !== drag!.c);
  drag = null;
});
cv.addEventListener('mousedown', (e) => {
  const hit = hitTest(e.clientX / PIX, e.clientY / PIX);
  if (!hit) return;
  if (hit.k === 'cricket') drag = { x: e.clientX, y: e.clientY, moved: false, c: hit.c };
  else if (hit.k === 'molt') {
    const [o] = save!.molts.splice(hit.i, 1);
    bubble(`${o!.instar}령 때 벗은 껍질을 치웠어요`, o!.x, o!.y);
    persist();
  } else if (hit.k === 'bolus') {
    const [o] = save!.boluses.splice(hit.i, 1);
    bubble('먹이 찌꺼기를 치웠어요', o!.x, o!.y);
    persist();
  } else if (hit.k === 'web') {
    save!.webs = save!.webs.filter((w) => w !== hit.w);
    if (m.web === hit.w && m.mode === 'web') rest(rand(10, 30)); // 치던 줄이 없어지면 그만둔다
    persist();
  } else bubble(statusLines().slice(0, 5).join('\n'));
});

// ---- 입양 ----
function showPicker() {
  pickerEl.style.display = 'flex';
  setInteractive(true);
  (pickerEl.querySelector('.cancel') as HTMLElement).style.display = save ? '' : 'none';
}
function hidePicker() {
  pickerEl.style.display = 'none';
  setInteractive(false);
}
function adopt(id: string) {
  if (save && !confirm(`지금 키우는 ${sp().name}와(과) 작별하고 새로 입양할까요?`)) return;
  save = newSave(id, Date.now(), { x: W / 2, y: H / 2 }, randomSex());
  foods = [];
  Object.assign(m, { x: W / 2, y: H / 2, ang: 0, mode: 'rest', t: 4, hidden: false, prey: undefined });
  persist();
  hidePicker();
  bubble(`${sp().name} 스파이더링이 왔어요!\n메뉴 막대 거미 아이콘 → 먹이 주기로 귀뚜라미를 줄 수 있어요`);
}
(function buildPicker() {
  // 분류 탭: 누른 분류의 종만 보여 준다
  const tabs = pickerEl.querySelector('.tabs')!, grid = pickerEl.querySelector('.cols')!;
  const groups: HTMLElement[] = [];
  for (const k of ['arboreal', 'terrestrial', 'fossorial'] as const) {
    const tab = document.createElement('button');
    tab.textContent = `${KIND_NAME[k]} (${SPECIES_LIST.filter((s) => s.kind === k).length})`;
    const col = document.createElement('div');
    col.className = 'group';
    tab.onclick = () => {
      groups.forEach((g) => (g.style.display = g === col ? '' : 'none'));
      tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === tab));
    };
    tabs.append(tab);
    groups.push(col);
    if (groups.length > 1) col.style.display = 'none';
    else tab.classList.add('on');
    for (const x of SPECIES_LIST.filter((s) => s.kind === k)) {
      const card = document.createElement('div');
      card.className = 'card';
      const c = document.createElement('canvas');
      c.width = c.height = 44;
      const pr = new Raster(c.getContext('2d')!, 44, 44);
      drawSpider(pr, x, ADULT, 16, 24, 22, -Math.PI / 2);
      pr.flush();
      const speed = x.growth <= 0.9 ? '빠름' : x.growth >= 1.5 ? '느림' : '보통';
      const app = x.appetite >= 1.3 ? '대식가' : x.appetite <= 0.7 ? '소식가' : '보통';
      const info = document.createElement('div');
      info.innerHTML = `<b></b><br><i></i><div class="meta">다리 최대 ${x.legSpanCm}cm · 성장 ${speed} · 먹성 ${app} · 성격 ${TEMPER_NAME[x.temper]}</div><div class="d"></div>`;
      info.querySelector('b')!.textContent = x.name;
      info.querySelector('i')!.textContent = x.sci;
      info.querySelector('.d')!.textContent = x.desc;
      card.append(c, info);
      card.onclick = () => adopt(x.id);
      col.append(card);
    }
    grid.append(col);
  }
  (pickerEl.querySelector('.cancel') as HTMLElement).onclick = hidePicker;
})();

// ---- 그리기 ----
function render() {
  r.clear();
  if (save) {
    const x = sp();
    if (kind() === 'fossorial') {
      const b = burrow();
      drawBurrow(r, b.x, b.y, Math.max(4, span() * 0.22), m.hidden, legColor(x, save.instar), m.hidden && save.phase !== 'normal' && save.phase !== 'dead');
    }
    for (const o of save.boluses) drawBolus(r, o.x, o.y, o.r);
    for (const o of save.molts) drawSpider(r, x, o.instar, bodyLen(x, o.instar), o.x, o.y, o.angle, { pose: 'exuvia' });
  }
  const now = performance.now() / 1000;
  for (const c of foods) c.kind === 'worm' ? drawWorm(r, c.x, c.y, c.ang, c.len, now + c.len) : drawCricket(r, c.x, c.y, c.ang, c.len, c.air > 0);
  if (save && (!m.hidden || save.phase === 'dead')) {
    const s = save, dead = s.phase === 'dead';
    if (dead) drawFlower(r, m.x + L() * 0.9, m.y + L() * 0.5);
    // 위협 중 마우스가 코앞이면 앞으로 툭툭 내려친다
    const strike = m.mode === 'threat' && dist(cursor, m) < span() * 0.9 ? Math.max(0, Math.sin(m.actT * 5)) ** 4 : 0;
    const act = m.mode === 'threat' || m.mode === 'kick' ? { kind: m.mode, t: m.actT, strike } : undefined;
    const jab = strike * L() * 0.35;
    drawSpider(r, sp(), s.instar, L(), m.x + Math.cos(m.ang) * jab, m.y + Math.sin(m.ang) * jab, m.ang, {
      act,
      gait: dead || m.mode === 'rest' || m.mode === 'eat' || m.mode === 'hide' ? undefined : m.gait,
      idle: !dead && (m.mode === 'rest' || m.mode === 'eat') ? now : undefined,
      pose: dead ? 'dead' : s.phase === 'molting' ? 'curled' : 'normal',
      sex: s.instar >= ADULT ? s.sex : undefined,
      phase: s.phase,
      fat: Math.min(1, s.fed / feedsNeeded(s.instar)),
      eating: (m.mode === 'eat' || m.mode === 'carry') && m.eating ? { ...m.eating, left: m.mode === 'carry' ? 1 : m.t / eatSec(sp()), chew: now } : undefined,
    });
  }
  for (const h of hairs) r.px(h.x, h.y, [236, 226, 204], Math.round(220 * h.life));
  // 죽은 직후 8초 동안 영혼이 떠오른다
  const ghostT = (now - deathAnim) / 8;
  if (save && deathAnim >= 0 && ghostT < 1) drawGhost(r, m.x, m.y, ghostT, Math.max(1, Math.round(L() / 9)));
  r.flush();
  // 거미줄 층은 바뀔 때만 다시 그린다
  const sig = `${save?.webs.length}:${save?.webs.reduce((n, w) => n + w.pts.length, 0)}`;
  if (sig !== webSig) {
    webSig = sig;
    webCtx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    webCtx.clearRect(0, 0, innerWidth, innerHeight);
    for (const w of save?.webs ?? []) drawSilk(webCtx, w, PIX);
  }
}

// ---- 루프 ----
let last = performance.now();
function loop() {
  const t = performance.now();
  const dt = Math.min(1, (t - last) / 1000);
  last = t;
  if (save) {
    for (const ev of step(save, dt * 1000, Date.now(), DAY)) onSim(ev);
    think(dt);
  }
  moveFoods(dt);
  moveHairs(dt);
  // 마우스가 가만히 있어도 거미가 그 아래로 오가면 클릭을 받을지 다시 정한다 (안 그러면 빈 곳 클릭이 먹힌다)
  if (pickerEl.style.display !== 'flex' && !drag) setInteractive(!!hitTest(cursor.x, cursor.y));
  render();
  // 가만히 쉴 땐 천천히 돌려 CPU를 아낀다
  const busy = foods.length || hairs.length || deathAnim > performance.now() / 1000 - 8 || ['walk', 'web', 'stalk', 'lunge', 'flee', 'threat', 'kick', 'carry'].includes(m.mode);
  setTimeout(loop, busy ? 40 : 120);
}

(async function start() {
  DAY = (await api.config()).fast ? 120_000 : DAY_MS;
  const raw = (await api.load()) as Partial<Save> | null;
  if (raw && typeof raw === 'object' && typeof raw.speciesId === 'string' && SPECIES[raw.speciesId]) {
    save = { ...newSave(raw.speciesId, Date.now(), { x: W / 2, y: H / 2 }, randomSex()), ...raw } as Save;
    // 예전 저장: 이미 성체인데 수명이 없으면 지금부터 센다
    if (save.instar >= ADULT && save.diesAt == null) save.diesAt = Date.now() + lifespanDays(sp(), save.sex) * DAY;
    save.webs = Array.isArray(save.webs) ? save.webs.filter((w) => Array.isArray(w?.pts)) : []; // 예전 모양 거미줄 저장은 버린다
    m.x = clamp(save.pos.x, 4, W - 4);
    m.y = clamp(save.pos.y, 4, H - 4);
    // 꺼져 있던 동안의 시간을 잘게 나눠 흘린다 (그새 탈피했을 수도)
    const now = Date.now(), chunk = DAY / 50;
    for (let t = Math.min(save.savedAt, now); t < now; ) {
      const d = Math.min(chunk, now - t);
      t += d;
      for (const ev of step(save, d, t, DAY)) onSim(ev, true);
    }
    if (kind() === 'fossorial' && save.phase === 'normal') hide(rand(5, 30));
  } else showPicker();
  loop();
})();
