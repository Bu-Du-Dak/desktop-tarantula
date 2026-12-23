import type { TaraApi } from '../preload';
import { ADULT, isOld, mealFill, lifespanDays, matureMale, randomSex, sexKnown, bodyLen, cricketLen, DAY_MS, eat, eatSec, feedsNeeded, legSpan, newSave, realCm, rollPersona, silkAt, step, wantsFood, type Decor, type DecorKind, type Save, type SimEvent, type Web, WEB_MAX_PTS } from '../shared/sim';
import { guessLang, isLang, LANGS, pzDesc, pzName, rarity, setLang, spDesc, spName, stageName, tr } from '../shared/i18n';
import { CONTRARY, PERSONAS, SPECIES, SPECIES_LIST, type Kind, type Persona, type PersonaId, type Temper } from '../shared/species';
import { drawBolus, drawBranch, drawBurrow, drawCork, drawCricket, drawFeather, drawFlower, drawGhost, drawRipple, drawSilk, drawWater, drawWorm, drawSpider, legColor, Raster } from './draw';

declare global {
  interface Window { tara: TaraApi }
}
const api = window.tara;

/** 화면 픽셀 3칸 = 게임 도트 1칸 (데모 촬영 땐 크게) */
let PIX = 3;
const MAX_CRICKETS = 6;

const cv = document.getElementById('c') as HTMLCanvasElement;
const ctx = cv.getContext('2d')!;
const bubbleEl = document.getElementById('bubble')!;
const pickerEl = document.getElementById('picker')!;
const tourEl = document.getElementById('tour')!;
const langEl = document.getElementById('lang')!;
/** 입양 화면·사용법 안내·언어 선택이 떠 있으면 창 전체가 클릭을 받는다 */
const modal = () => [pickerEl, tourEl, langEl].some((e) => e.style.display === 'flex');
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
/** 먹이: 귀뚜라미는 통통 뛰고, 밀웜은 꿈틀꿈틀 천천히 긴다 */
interface Prey { kind: FoodKind; x: number; y: number; ang: number; len: number; t: number; air: number; vx: number; vy: number; silk?: Web }
/** 먹는 데 걸리는 시간(초) */
let foods: Prey[] = [];
const SPIT = 1.5; // 다 먹고 찌꺼기를 뭉치는 시간(초)
type Mode = 'rest' | 'walk' | 'web' | 'stalk' | 'lunge' | 'eat' | 'hide' | 'flee' | 'threat' | 'kick' | 'carry' | 'play' | 'pounce' | 'drink' | 'spit' | 'curious';
const m = {
  x: 0, y: 0, ang: 0, gait: 0, mode: 'rest' as Mode, t: 3, tx: 0, ty: 0,
  then: undefined as (() => void) | undefined, prey: undefined as Prey | undefined,
  web: undefined as Web | undefined, eating: undefined as { kind: FoodKind; len: number } | undefined, hidden: false,
  /** 첫 먹이를 문 채 더 물어 온 먹이 (성체급은 두세 마리까지 한입에), 다 먹고 뭉칠 찌꺼기 양 */
  more: [] as { kind: FoodKind; len: number }[], ate: 0,
  /** 구경 왔을 때: 앞다리로 톡톡 건드려 볼지(true) 그냥 바라볼지 */
  tap: false,
  /** 걸음 리듬: pause 동안 멈칫, burst 동안 움직임. actT = 마우스 반응 자세가 시작된 뒤 시간 */
  pause: 0, burst: 0, actT: 0,
  /** 물 마시는 그릇 */
  drinkAt: undefined as Decor | undefined,
  /** 입에 문 먹이 찌꺼기 크기 (0 = 없음), 털 터는 뒷다리 쪽 */
  bolus: 0, kickSide: 1,
};

const sp = () => SPECIES[save!.speciesId]!;
const kind = (): Kind => sp().kind;
const span = () => legSpan(sp(), save!.instar);
const L = () => bodyLen(sp(), save!.instar);
/** 꾸미기 물건 크기: 거미에 맞추되 작은 스파이더링 때도 보이게 */
/** 개체 성격과, 그걸 반영한 굵은 성격 */
const pz = (): Persona => PERSONAS[save?.persona ?? 'plain'] ?? PERSONAS.plain;
const temperOf = (): Temper => (pz().contrary ? CONTRARY[sp().temper] : sp().temper);
const personaLine = () => `${pzName(save!.persona)}${rarity(pz())} — ${pz().contrary ? tr.contrary(tr.adj[sp().temper], tr.adj[temperOf()]) : pzDesc(save!.persona)}`;
const decorR = () => Math.max(8, span() * 0.6);
const decorOf = (k: DecorKind) => save!.decor.filter((d) => d.k === k);
const nearest = <T extends { x: number; y: number }>(a: T[]) => a.sort((p, q) => dist(m, p) - dist(m, q))[0];
const fond = (n: number) => (save!.bond = Math.min(1, save!.bond + n * (pz().bond ?? 1)));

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
  for (const o of [...save.molts, ...save.boluses, ...save.decor]) Object.assign(o, { x: clamp(o.x, 3, W - 3), y: clamp(o.y, 3, H - 3) });
  save.webs = save.webs.filter((w) => w.x < W && w.y < H);
});
addEventListener('beforeunload', () => {
  if (!save) return;
  if (m.eating) for (let n = 1 + m.more.length; n > 0; n--) eat(save); // 문 채로 꺼지면 그 먹이는 다 먹은 걸로 친다
  api.saveSync(snapshot());
});
setInterval(persist, 15_000);

// ---- 행동 ----
/** 입 앞(엄니 끝) 위치 */
const mouth = () => ({ x: m.x + Math.cos(m.ang) * L() * 0.45, y: m.y + Math.sin(m.ang) * L() * 0.45 });
/** 물고 있던 찌꺼기를 입 앞에 내려놓는다 */
function dropBolus() {
  if (!m.bolus || !save) return;
  const b = mouth();
  save.boluses.push({ x: clamp(b.x, 3, W - 3), y: clamp(b.y, 3, H - 3), r: m.bolus });
  if (save.boluses.length > 10) save.boluses.shift();
  m.bolus = 0;
  persist();
}
// 쉬려고 멈추면 물고 있던 찌꺼기는 그 자리에 내려놓는다
const rest = (t: number) => (dropBolus(), Object.assign(m, { mode: 'rest', t: t * (pz().rest ?? 1), hidden: false }));
const hide = (t: number) => Object.assign(m, { mode: 'hide', t, hidden: true });
function walkTo(x: number, y: number, then?: () => void) {
  Object.assign(m, { mode: 'walk', tx: clamp(x, 4, W - 4), ty: clamp(y, 4, H - 4), then, hidden: false });
}

/** 쉴 곳: 버로우성은 굴, 배회성은 코르크 은신처, 나무위성은 가장 촘촘한 거미줄이나 나뭇가지 (없으면 지금 자리) */
function home() {
  if (kind() === 'fossorial') return burrow();
  if (kind() === 'terrestrial') return nearest(decorOf('cork')) ?? { x: m.x, y: m.y };
  const w = [...save!.webs].sort((a, b) => b.pts.length - a.pts.length)[0];
  return w ?? nearest(decorOf('branch')) ?? { x: m.x, y: m.y };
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
  // 꾸며 준 물건: 배회성은 코르크 밑, 나무위성은 가지 위에서 쉬고, 누구나 가끔 물을 마신다
  const fav = nearest(decorOf(kind() === 'terrestrial' ? 'cork' : 'branch'));
  // 코르크는 앞쪽(아래) 입구에 머리를 들이밀고 엉덩이는 밖에 보이게
  if (fav && kind() === 'terrestrial' && Math.random() < 0.35) return walkTo(fav.x, fav.y + decorR() * 0.55 + L() * 0.05, () => Object.assign(rest(rand(40, 120)), { ang: -Math.PI / 2 }));
  if (fav && kind() === 'arboreal' && Math.random() < 0.35) return walkTo(fav.x + rand(-2, 2), fav.y + rand(-2, 2), () => rest(rand(40, 120)));
  const water = nearest(decorOf('water'));
  if (water && Math.random() < 0.12)
    return walkTo(water.x + decorR() * 0.55 + L() * 0.5, water.y, () => {
      // 그릇 쪽으로 천천히 돌아선 뒤 마신다 (drink 모드에서 돈다)
      if ((water.w ?? 1) > 0.02) return void Object.assign(m, { mode: 'drink', t: rand(6, 14), actT: 0, web: undefined, drinkAt: water });
      if (performance.now() > dryBubbleAt) {
        dryBubbleAt = performance.now() + 5 * 60_000;
        bubble(tr.dry, water.x, water.y - decorR());
      }
      rest(rand(4, 10));
    });
  // 버로우성도 가끔은 굴 밖으로 나와 굴 근처를 한 바퀴 돌고 들어간다
  if (kind() === 'fossorial' && q < 0.55) {
    const b = burrow();
    return walkTo(b.x, b.y, () => hide(rand(20, 60)));
  }
  const pad = span();
  let x = rand(pad, W - pad), y = rand(pad, H - pad);
  // 사는 층을 주로 지킨다: 나무위성 위쪽, 배회성 아래쪽, 버로우성 굴 주변
  if (Math.random() < 0.85 * (pz().roam ?? 1)) {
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

/** 문 먹이가 몇 마리까지 되나: 성체에 가까울수록 한입에 여러 마리 */
const holdMax = () => (save!.instar >= ADULT ? 3 : save!.instar >= ADULT - 2 ? 2 : 1);
/** 지금 문 먹이를 다 먹고도 배가 고플 만큼이면 하나 더 문다 */
function nextPrey(): Prey | undefined {
  const held = m.eating ? 1 + m.more.length : 0;
  if (held >= holdMax() || save!.hunger - mealFill(sp()) * held <= 0.35) return undefined;
  const reach = span() * 2.5 + 40;
  return foods.filter((c) => dist(m, c) < reach).sort((a, b) => dist(m, a) - dist(m, b))[0];
}
/** 문 먹이를 들고 쉴 곳으로 (가까우면 그 자리에서 먹기 시작) */
function settle() {
  const h = home();
  if (dist(m, h) > 6) Object.assign(m, { mode: 'carry', prey: undefined, tx: h.x, ty: h.y });
  else Object.assign(m, { mode: 'eat', t: eatSec(sp()), prey: undefined });
}

/** 배고프고 귀뚜라미가 가까우면 사냥 시작 */
function huntCheck(): boolean {
  if (!wantsFood(save!) || !foods.length) return false;
  const reach = m.mode === 'hide' ? span() * 1.4 + 12 : span() * 2.5 + 40;
  // 실을 밟은 먹이는 멀어도 진동으로 알아챈다 (그 거미줄 가까이 있으면. 굴 속이면 입구에 깐 줄)
  const at = m.hidden ? burrow() : m;
  const felt = (c: Prey) => !!c.silk && dist(at, c.silk) < c.silk.r + span() * 2 + 10;
  let best: Prey | undefined, bd = Infinity;
  for (const c of foods) if ((dist(m, c) < reach || felt(c)) && dist(m, c) < bd) [best, bd] = [c, dist(m, c)];
  if (!best) return false;
  if (bd >= reach && performance.now() > feltBubbleAt) {
    feltBubbleAt = performance.now() + 60_000;
    bubble(tr.felt);
  }
  Object.assign(m, { prey: best, hidden: false, mode: bd < L() * 2 + best.len ? 'lunge' : 'stalk' });
  return true;
}

let feltBubbleAt = 0, dryBubbleAt = 0;
/** 물은 사흘이면 다 마른다 (앱이 꺼져 있던 시간도) */
function evaporate(ms: number) {
  for (const d of save!.decor) if (d.k === 'water') d.w = Math.max(0, (d.w ?? 1) - ms / (DAY * 3));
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
  const yes = Math.random() < 0.35 * (pz().react ?? 1) * (1 - 0.6 * (save?.bond ?? 0)); // 친해질수록 덜 예민하다
  calmUntil = now + (yes ? rand(6, 10) : rand(3, 6));
  return yes;
}

/** 마우스가 거미 가까이 오면 종의 성격대로 반응한다. 한 번 반응하면 몇 초는 무시 */
function react() {
  const s = save;
  if (!s || (s.phase !== 'normal' && s.phase !== 'premolt')) return;
  if (feather || m.eating || !['rest', 'walk', 'web', 'stalk', 'hide', 'drink'].includes(m.mode)) return; // 깃털 놀이 중·먹이를 문 동안엔 무시
  const now = performance.now() / 1000;
  if (now < calmUntil) return;
  if (m.hidden) {
    // 굴 속의 사나운 녀석은 입구를 건드리면 튀어나와 위협한다. 나머지는 더 깊이 숨는다
    // 탈피 준비 중엔 입구를 막고 나오지 않는다
    if (s.phase !== 'normal' || temperOf() !== 'defensive' || dist(cursor, burrow()) > span() * 0.7 + 10 || !moody(now)) return;
    m.hidden = false;
  } else if (dist(cursor, m) > span() * 0.7 + 8 || !moody(now)) return;
  startle();
}

/** 종의 성격대로: 도망 / 슬금슬금 비킴 / 앞다리 들고 위협 / 털 날리기 */
function startle() {
  const away = Math.atan2(m.y - cursor.y, m.x - cursor.x);
  const to = (d: number) => [clamp(m.x + Math.cos(away) * d, 4, W - 4), clamp(m.y + Math.sin(away) * d, 4, H - 4)] as const;
  switch (temperOf()) {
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
      return void Object.assign(m, { mode: 'kick', t: rand(1.5, 2.5), actT: 0, prey: undefined, kickSide: Math.random() < 0.5 ? -1 : 1 });
  }
}

// ---- 깃털 놀이 ----
const sec = () => performance.now() / 1000;
let feather = false, featherIdle = 0, playCool = 0;
/** 마우스(깃털)가 움직이는 빠르기, 게임 칸/초 */
let cursorSpd = 0;

/** 깃털이 가까이 오면 놀이 시작. 버로우성은 굴 입구 앞에서 흔들어야 나온다 */
function playCheck(): boolean {
  if (!feather || save!.phase !== 'normal' || sec() < playCool) return false;
  if (m.hidden ? dist(cursor, burrow()) > span() * 2 + 30 : dist(cursor, m) > span() * 4 + 60) return false;
  Object.assign(m, { mode: 'play', hidden: false, prey: undefined });
  return true;
}

// ---- 구경 오기: 친해진 녀석은 가끔 가만히 있는 마우스 쪽으로 와서 바라보거나 앞다리로 톡톡 건드려 본다 ----
let curiousCool = rand(600, 1200); // 켜자마자 오지 않게
function curiousCheck(dt: number): boolean {
  const s = save!;
  if (s.phase !== 'normal' || m.hidden || feather || pet || drag || modal() || s.bond < 0.4 || sec() < curiousCool) return false;
  const d = dist(cursor, m);
  if (d > span() * 6 + 80 || d < L() * 1.5 || performance.now() - lastMove < 800) return false; // 마우스가 멈춰 있을 때만
  if (Math.random() > dt * 0.06 * s.bond) return false; // 친할수록 자주
  curiousCool = sec() + rand(2100, 2700); // 40분쯤에 한 번
  Object.assign(m, { mode: 'curious', t: rand(2.5, 4.5), actT: 0, tap: Math.random() < 0.65, kickSide: Math.random() < 0.5 ? -1 : 1 });
  return true;
}

// ---- 쓰다듬기 ----
let pet: { rub: number; done: boolean } | null = null;
let petGainAt = 0;
/** 몸을 살살 문지르면: 온순하거나 친해진 녀석은 가만히, 나머지는 성격대로 싫어한다 */
function petted() {
  const s = save!;
  if (s.phase !== 'normal' || m.hidden || !['rest', 'walk', 'web', 'play'].includes(m.mode)) return;
  const t = temperOf();
  if (t === 'calm' || s.bond > (pz().petAt ?? 0.6)) {
    if (performance.now() > petGainAt) {
      fond(0.03);
      petGainAt = performance.now() + 30_000; // 계속 문질러도 30초에 한 번만 친해진다
    }
    rest(rand(6, 12));
    return bubble(t === 'calm' ? tr.petCalm : tr.petBond);
  }
  // 싫어해도 손길에 조금씩 익숙해진다 (안 그러면 사나운 종은 쓰다듬기로 전혀 못 친해진다)
  if (performance.now() > petGainAt) {
    fond(0.01);
    petGainAt = performance.now() + 30_000;
  }
  calmUntil = sec() + rand(6, 10);
  startle();
  bubble(tr.petNo[t]);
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
      if (huntCheck() || playCheck() || curiousCheck(dt)) break;
      if (moveToward(m.tx, m.ty, walkSpd(spd, dt), dt)) {
        const f = m.then;
        rest(5);
        m.then = undefined;
        f?.();
      }
      break;
    case 'rest':
    case 'hide':
      if (huntCheck() || playCheck() || (m.mode === 'rest' && curiousCheck(dt))) break;
      if ((m.t -= dt) <= 0) decide();
      break;
    case 'web': {
      if (huntCheck() || playCheck()) break;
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
      if (preyGone()) return void (m.eating ? settle() : rest(3));
      moveToward(m.prey!.x, m.prey!.y, spd * 0.4, dt);
      if (dist(m, m.prey!) < L() * 1.6 + m.prey!.len) m.mode = 'lunge';
      break;
    case 'lunge':
      if (preyGone()) return void (m.eating ? settle() : rest(3));
      moveToward(m.prey!.x, m.prey!.y, spd * 4, dt, 12);
      if (dist(m, m.prey!) < L() * 0.7 + m.prey!.len * 0.5) {
        foods = foods.filter((c) => c !== m.prey);
        const got = { kind: m.prey!.kind, len: m.prey!.len };
        if (m.eating) m.more.push(got);
        else Object.assign(m, { eating: got, more: [], ate: 0 });
        // 배고픈 성체급은 문 채로 근처 먹이를 하나 더 덮친다
        const next = nextPrey();
        if (next) return void Object.assign(m, { prey: next, mode: dist(m, next) < L() * 2 + next.len ? 'lunge' : 'stalk' });
        // 버로우성은 굴로, 나무위성은 제 거미줄·가지로, 배회성은 코르크 밑으로 물고 가서 먹는다 (쉴 곳이 없으면 그 자리에서)
        settle();
      }
      break;
    case 'eat':
      if ((m.t -= dt) <= 0) {
        eat(s);
        fond(0.04);
        persist();
        m.ate += m.eating?.len ?? 4;
        // 더 물어 온 게 있으면 이어서 먹는다
        const nx = m.more.shift();
        if (nx) return void Object.assign(m, { eating: nx, t: eatSec(sp()) });
        // 다 먹고 남은 찌꺼기를 입 앞에서 뭉친다 (여러 마리면 조금 더 크게). 굴 속에서 먹었으면 물고 나와 입구 밖에 버리고 다시 들어간다
        m.bolus = Math.max(2.5, Math.min(L() * 0.35, m.ate * 0.35 * (m.ate > 8 ? 0.7 : 1)));
        m.eating = undefined;
        if (m.hidden) {
          const b = burrow();
          return walkTo(b.x - span() * 0.4 - rand(3, 10), b.y - rand(0, 8), () => walkTo(b.x, b.y, () => hide(rand(20, 60))));
        }
        Object.assign(m, { mode: 'spit', t: SPIT });
      }
      break;
    case 'spit':
      // 입 앞에서 찌꺼기를 굴려 뭉친 뒤 내려놓고, 돌아서 몇 걸음 떨어져 쉰다
      if ((m.t -= dt) <= 0) {
        dropBolus();
        const a = m.ang + Math.PI + rand(-0.8, 0.8), d = span() * 1.2 + 6;
        walkTo(m.x + Math.cos(a) * d, m.y + Math.sin(a) * d, () => rest(rand(30, 90)));
      }
      break;
    case 'carry':
      // 먹이를 문 채 집으로. 굴에 닿으면 들어가서 먹는다
      if (moveToward(m.tx, m.ty, spd * 0.7, dt)) Object.assign(m, { mode: 'eat', t: eatSec(sp()), hidden: kind() === 'fossorial' });
      break;
    case 'play': {
      // 깃털 쪽으로 살금살금. 코앞이면 성격대로: 덮치기 / 더듬어 보기 / 털 날리기 / (휙 휘두르면) 도망
      if (!feather || s.phase !== 'normal') return void rest(rand(3, 8));
      if (huntCheck()) break;
      const d = dist(cursor, m), t = temperOf();
      if (d > span() * 5 + 80) return void rest(rand(2, 5)); // 놓쳤다
      if (t === 'skittish' && cursorSpd > 120 && d < span() * 1.5 + 10) {
        playCool = sec() + rand(4, 8) * (pz().play ?? 1);
        return startle();
      }
      if (d > L() * 1.6 + 4) {
        moveToward(cursor.x, cursor.y, walkSpd(spd, dt) * 0.45, dt);
        break;
      }
      if (t === 'calm') {
        playCool = sec() + rand(4, 9) * (pz().play ?? 1);
        fond(0.01);
        return void rest(rand(3, 8));
      }
      if (t === 'kicker' && Math.random() < 0.35) {
        playCool = sec() + rand(3, 6) * (pz().play ?? 1);
        fond(0.005);
        return void Object.assign(m, { mode: 'kick', t: rand(1, 1.8), actT: 0, kickSide: Math.random() < 0.5 ? -1 : 1 });
      }
      Object.assign(m, { mode: 'pounce', tx: cursor.x, ty: cursor.y });
      break;
    }
    case 'drink': {
      // 그릇 쪽으로 천천히 돌아선 다음, 앞다리를 테두리에 걸치고 엄니를 물에 담가 홀짝홀짝
      const w = m.drinkAt!;
      if (m.actT === 0) {
        const diff = wrap(Math.atan2(w.y - m.y, w.x - m.x) - m.ang), turn = clamp(diff, -2.5 * dt, 2.5 * dt);
        m.ang += turn;
        m.gait += Math.abs(turn) * 3;
        if (Math.abs(diff) > 0.05) break;
      }
      m.actT += dt;
      if ((m.t -= dt) <= 0) {
        const d = m.drinkAt!;
        d.w = Math.max(0, (d.w ?? 1) - 0.12);
        fond(0.003);
        persist();
        rest(rand(10, 30));
      }
      break;
    }
    case 'curious': {
      // 마우스 쪽으로 살금살금 와서 마주 본다. 톡톡이면 앞다리 끝이 마우스에 닿게 한쪽으로 살짝 비켜 선다
      if (huntCheck()) break;
      if (s.phase !== 'normal' || feather || dist(cursor, m) > span() * 6 + 90) return void rest(rand(3, 8)); // 흥미를 잃었다
      const side = m.kickSide, aim = Math.atan2(cursor.y - m.y, cursor.x - m.x) - (m.tap ? side * 0.23 : 0);
      if (m.actT === 0 && dist(cursor, m) > L() * (m.tap ? 0.95 : 1.6) + 2) {
        moveToward(cursor.x - Math.cos(aim) * L() * 0.5, cursor.y - Math.sin(aim) * L() * 0.5, walkSpd(spd, dt), dt, 3);
        break;
      }
      const turn = clamp(wrap(aim - m.ang), -3 * dt, 3 * dt);
      m.ang += turn;
      m.gait += Math.abs(turn) * 3;
      m.actT += dt;
      if ((m.t -= dt) <= 0) {
        // 볼 만큼 봤으면 몸을 돌려 몇 걸음 떠난다
        const a = m.ang + Math.PI + rand(-0.6, 0.6), d = span() + 12;
        walkTo(clamp(m.x + Math.cos(a) * d, 4, W - 4), clamp(m.y + Math.sin(a) * d, 4, H - 4), () => rest(rand(10, 30)));
      }
      break;
    }
    case 'pounce':
      if (moveToward(m.tx, m.ty, spd * 4, dt, 12)) {
        fond(0.01);
        playCool = sec() + rand(1, 3) * (pz().play ?? 1);
        rest(rand(1, 2.5));
      }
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
          // 털 터는 다리 쪽 배 끝에서
          const side = m.kickSide * L() * 0.12;
          hairs.push({ x: m.x - Math.cos(m.ang) * L() * 0.7 - Math.sin(m.ang) * side, y: m.y - Math.sin(m.ang) * L() * 0.7 + Math.cos(m.ang) * side, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 });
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
    c.silk = save ? silkAt(save.webs, c.x, c.y) : undefined;
    const slow = c.silk ? 0.3 : 1; // 실에 발이 엉켜 굼떠진다
    if (c.kind === 'worm') {
      // 방향을 조금씩 틀며 기다가 가끔 멈칫
      c.t -= dt;
      if (c.t < -rand(1, 3)) c.t = rand(2, 6);
      if (c.t > 0) {
        c.ang += rand(-1, 1) * dt * 2.5;
        c.x += Math.cos(c.ang) * c.len * 0.5 * slow * dt;
        c.y += Math.sin(c.ang) * c.len * 0.5 * slow * dt;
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
      const d = c.len * rand(2, 6) * slow;
      Object.assign(c, { air: 0.25, vx: (Math.cos(c.ang) * d) / 0.25, vy: (Math.sin(c.ang) * d) / 0.25, t: rand(1, 4) / slow });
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
  if (ev === 'premolt') bubble(tr.premolt);
  if (ev === 'molting') bubble(tr.molting);
  if (ev === 'molt') {
    if (s.instar >= ADULT && s.sex === 'male')
      bubble(tr.maleMature);
    else if (s.instar >= ADULT && s.molts.filter((o) => o.instar >= ADULT).length) bubble(tr.femaleRemolt);
    else if (s.instar >= ADULT) bubble(tr.femaleAdult);
    else if (s.instar === 4) bubble(tr.sexReveal(s.instar, s.sex === 'male'));
    else bubble(tr.grew(s.instar, stageName(s.instar)));
  }
  if (ev === 'death') deathAnim = performance.now() / 1000;
  if (ev === 'death') bubble(tr.death(spName(sp())));
  if (ev === 'hardened') bubble(tr.hardened);
}

// ---- 상태 문구 (트레이 메뉴·클릭) ----
function statusLines(): string[] {
  if (!save) return [tr.none];
  const s = save, x = sp();
  const phase = {
    normal: m.mode === 'eat' || m.mode === 'carry' ? tr.eating(tr.food[m.eating?.kind ?? 'cricket']) : wantsFood(s) ? tr.hungry : tr.full,
    premolt: tr.stPremolt,
    molting: tr.stMolting,
    soft: tr.stSoft,
    dead: tr.stDead,
  }[s.phase];
  const sexLine = sexKnown(s) ? tr.sex(s.sex === 'male', matureMale(s), isOld(s, Date.now(), DAY)) : tr.sexUnknown;
  return [
    `${spName(x)} (${tr.kind[x.kind]})`,
    tr.size(stageName(s.instar), s.instar, realCm(x, s.instar).toFixed(1)),
    sexLine,
    tr.persona(tr.temper[temperOf()], pzName(s.persona) + rarity(pz())),
    phase,
    s.phase === 'dead' ? '' : s.instar >= ADULT ? (s.sex === 'male' ? tr.maleDone : tr.adultF) : tr.nextMolt(Math.min(s.fed, feedsNeeded(s.instar)), feedsNeeded(s.instar)),
    s.phase === 'dead' ? '' : `${tr.bond} ${'♥'.repeat(Math.round(s.bond * 5))}${'♡'.repeat(5 - Math.round(s.bond * 5))}`,
    ...(s.molts.length ? [tr.molts(s.molts.length)] : []),
    ...(s.decor.some((d) => d.k === 'water' && (d.w ?? 1) <= 0.02) ? [tr.waterDry] : []),
    ...(s.boluses.length ? [tr.boluses(s.boluses.length)] : []),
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
  if (foods.length >= MAX_CRICKETS) return bubble(tr.tooMuchFood);
  const a = rand(0, Math.PI * 2), d = span() * 2 + rand(25, 70);
  const x = clamp(m.x + Math.cos(a) * d, 8, W - 8), y = clamp(m.y + Math.sin(a) * d, 8, H - 8);
  const len = cricketLen(sp(), save.instar) * (kind === 'worm' ? 1.3 : 1);
  const c: Prey = { kind, x, y, ang: rand(0, Math.PI * 2), len, t: 1, air: kind === 'cricket' ? 0.25 : 0, vx: rand(-20, 20), vy: rand(-20, 20) };
  foods.push(c);
  if (save.phase !== 'normal') bubble(tr.notNow(tr.food[kind]), x, y);
  else if (!wantsFood(save)) bubble(tr.notHungry, x, y);
}

/** 꾸미기: 은신처는 아래쪽, 가지는 위쪽, 물그릇은 거미 근처에 놓는다. 끌어서 옮기고 클릭하면 치운다 */
function addDecor(k: DecorKind) {
  const s = save!;
  if (s.decor.length >= 8) return bubble(tr.decorFull);
  const R = decorR(), lo = R * 2;
  const x = k === 'water' ? m.x + rand(-1, 1) * (span() + 30) : rand(lo, W - lo);
  const y = k === 'branch' ? rand(lo, Math.max(lo + 1, H * 0.3)) : k === 'cork' ? rand(Math.min(H * 0.7, H - lo - 1), H - lo) : m.y + rand(-20, 20);
  const d: Decor = { k, x: clamp(x, lo, W - lo), y: clamp(y, lo, H - lo) };
  s.decor.push(d);
  const used = k === 'water' || (k === 'cork' ? kind() === 'terrestrial' : kind() === 'arboreal');
  if (k === 'water') d.w = 1;
  bubble(tr.placed(tr.decor[k], k === 'water', used ? null : tr.kind[kind()]), d.x, d.y - R);
}

api.onCmd((c) => {
  if (c === 'adopt') return showPicker();
  if (c === 'tour') return showTour();
  if (!save) return;
  if (c === 'cricket' || c === 'worm') releaseFood(c);
  if (c === 'cleanMolts') Object.assign(save, { molts: [], boluses: [] });
  if (c === 'clearWebs') save.webs = [];
  if (c === 'cork' || c === 'branch' || c === 'water') addDecor(c);
  if (c === 'clearDecor') save.decor = [];
  if (c === 'toy') {
    feather = !feather;
    featherIdle = 0;
    if (!feather) bubble(tr.featherIn);
    else bubble(save.phase === 'normal' ? tr.featherOut : tr.featherNo);
  }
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

type Hit = { k: 'spider' } | { k: 'decor'; d: Decor } | { k: 'bolus'; i: number } | { k: 'cricket'; c: Prey } | { k: 'molt'; i: number } | { k: 'web'; w: Web };
function hitTest(x: number, y: number): Hit | null {
  if (!save) return null;
  const p = { x, y };
  for (const c of foods) if (dist(p, c) < c.len + 2) return { k: 'cricket', c };
  if (m.hidden ? dist(p, burrow()) < 10 : dist(p, m) < L() * 0.8 + 2) return { k: 'spider' };
  const R = decorR();
  // 코르크는 앞 입구에서 위로 길게 그려지므로 판정 중심을 그림 가운데(조금 위)로
  const d = save.decor.findLast((o) => (o.k === 'cork' ? dist(p, { x: o.x, y: o.y - R * 0.4 }) < R * 1.05 : dist(p, o) < R * (o.k === 'branch' ? 1.3 : 0.7)));
  if (d) return { k: 'decor', d };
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
let lastMove = 0;
addEventListener('mousemove', (e) => {
  if (DEMO) return; // 데모 촬영 중엔 진짜 마우스는 무시
  const p = { x: e.clientX / PIX, y: e.clientY / PIX }, t = performance.now();
  cursorSpd = Math.max(cursorSpd, dist(p, cursor) / Math.max(0.016, (t - lastMove) / 1000));
  lastMove = t;
  if (pet && !pet.done && save && dist(p, m) < span() * 0.8 + 4) {
    pet.rub += Math.min(dist(p, cursor), 10);
    if (pet.rub > 25) {
      pet.done = true;
      petted();
    }
  }
  cursor = p;
  featherIdle = 0;
  if (!modal() && !drag) react();
  if (modal() || drag || pet) return setInteractive(true);
  const hit = hitTest(p.x, p.y);
  setInteractive(!!hit);
  cv.style.cursor = hit ? 'pointer' : '';
});
/** 먹이·꾸미기 물건 끌기. 조금만 움직이면 클릭(치우기)으로 본다 */
let drag: { x: number; y: number; moved: boolean; o: Prey | Decor } | null = null;
addEventListener('mousemove', (e) => {
  if (!drag || !save) return;
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4) drag.moved = true;
  if (!drag.moved) return;
  Object.assign(drag.o, { x: clamp(e.clientX / PIX, 3, W - 3), y: clamp(e.clientY / PIX, 3, H - 3) });
  if ('air' in drag.o) Object.assign(drag.o, { air: 0, t: 1.5 }); // 잡고 있는 동안은 안 뛴다
});
addEventListener('mouseup', () => {
  if (pet && !pet.done && pet.rub < 4) bubble(statusLines().slice(0, 7).join('\n'));
  pet = null;
  if (!drag) return;
  const o = drag.o;
  if ('air' in o) {
    if (!drag.moved) foods = foods.filter((c) => c !== o);
  } else {
    if (!drag.moved && o.k === 'water' && (o.w ?? 1) < 0.95) {
      o.w = 1;
      bubble(tr.refilled, o.x, o.y - decorR());
    } else if (!drag.moved) {
      save!.decor = save!.decor.filter((d) => d !== o);
      bubble(tr.removed(tr.decor[o.k]), o.x, o.y);
    }
    persist();
  }
  drag = null;
});
cv.addEventListener('mousedown', (e) => {
  if (DEMO) return;
  const hit = hitTest(e.clientX / PIX, e.clientY / PIX);
  if (!hit) return;
  if (hit.k === 'cricket') drag = { x: e.clientX, y: e.clientY, moved: false, o: hit.c };
  else if (hit.k === 'decor') drag = { x: e.clientX, y: e.clientY, moved: false, o: hit.d };
  else if (hit.k === 'molt') {
    const [o] = save!.molts.splice(hit.i, 1);
    bubble(tr.moltRemoved(o!.instar), o!.x, o!.y);
    persist();
  } else if (hit.k === 'bolus') {
    const [o] = save!.boluses.splice(hit.i, 1);
    bubble(tr.bolusRemoved, o!.x, o!.y);
    persist();
  } else if (hit.k === 'web') {
    save!.webs = save!.webs.filter((w) => w !== hit.w);
    if (m.web === hit.w && m.mode === 'web') rest(rand(10, 30)); // 치던 줄이 없어지면 그만둔다
    persist();
  } else pet = { rub: 0, done: false }; // 거미: 떼면 상태를 보여 주고, 누른 채 문지르면 쓰다듬기
});

// ---- 입양 ----
function showPicker() {
  pickerEl.style.display = 'flex';
  setInteractive(true);
  (pickerEl.querySelector('.cancel') as HTMLElement).style.display = save ? '' : 'none';
}
function hidePicker() {
  pickerEl.style.display = 'none';
  setInteractive(modal());
}

// ---- 사용법 안내: 처음 켤 때 한 번 (새 기능이 생기면 TOUR_VER를 올려 다시 보여 준다) ----
const TOUR_VER = '1.2-3';
let TOUR: [string, string][] = [];
let tourAt = 0;
function showTour(i = 0) {
  tourAt = Math.max(0, Math.min(TOUR.length - 1, i));
  const [title, body] = TOUR[tourAt]!;
  tourEl.querySelector('.n')!.textContent = `${tourAt + 1} / ${TOUR.length}`;
  tourEl.querySelector('h1')!.textContent = title;
  tourEl.querySelector('p')!.textContent = body;
  (tourEl.querySelector('.prev') as HTMLElement).style.visibility = tourAt ? '' : 'hidden';
  tourEl.querySelector('.next')!.textContent = tourAt === TOUR.length - 1 ? (save ? tr.start : tr.goAdopt) : tr.next;
  tourEl.style.display = 'flex';
  setInteractive(true);
}
function endTour() {
  tourEl.style.display = 'none';
  try {
    localStorage.setItem('tourSeen', TOUR_VER);
  } catch {
    // 저장을 못 하면 다음에 한 번 더 보여 줄 뿐
  }
  if (!save) showPicker();
  else setInteractive(modal());
}
(tourEl.querySelector('.next') as HTMLElement).onclick = () => (tourAt === TOUR.length - 1 ? endTour() : showTour(tourAt + 1));
(tourEl.querySelector('.prev') as HTMLElement).onclick = () => showTour(tourAt - 1);
(tourEl.querySelector('.skip') as HTMLElement).onclick = endTour;
function tourSeen() {
  try {
    return localStorage.getItem('tourSeen') === TOUR_VER;
  } catch {
    return false;
  }
}
function adopt(id: string) {
  if (save && !confirm(tr.farewell(spName(sp())))) return;
  save = newSave(id, Date.now(), { x: W / 2, y: H / 2 }, randomSex(), rollPersona());
  foods = [];
  Object.assign(m, { x: W / 2, y: H / 2, ang: 0, mode: 'rest', t: 4, hidden: false, prey: undefined });
  persist();
  hidePicker();
  bubble(tr.adopted(spName(sp()), personaLine()));
}
function buildPicker() {
  // 분류 탭: 누른 분류의 종만 보여 준다
  const tabs = pickerEl.querySelector('.tabs')!, grid = pickerEl.querySelector('.cols')!;
  const groups: HTMLElement[] = [];
  for (const k of ['arboreal', 'terrestrial', 'fossorial'] as const) {
    const tab = document.createElement('button');
    tab.textContent = `${tr.kind[k]} (${SPECIES_LIST.filter((s) => s.kind === k).length})`;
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
      const speed = x.growth <= 0.9 ? tr.fast : x.growth >= 1.5 ? tr.slow : tr.normal;
      const app = x.appetite >= 1.3 ? tr.bigEater : x.appetite <= 0.7 ? tr.smallEater : tr.normal;
      const info = document.createElement('div');
      info.innerHTML = `<b></b><br><i></i><div class="meta"></div><div class="d"></div>`;
      info.querySelector('b')!.textContent = spName(x);
      info.querySelector('.meta')!.textContent = tr.meta(x.legSpanCm, speed, app, tr.temper[x.temper]);
      info.querySelector('i')!.textContent = x.sci;
      info.querySelector('.d')!.textContent = spDesc(x);
      card.append(c, info);
      card.onclick = () => adopt(x.id);
      col.append(card);
    }
    grid.append(col);
  }
  (pickerEl.querySelector('.cancel') as HTMLElement).onclick = hidePicker;
}

// ---- 언어: 처음 한 번 고르고, 메뉴에서 바꾸면 창을 다시 불러온다 ----
function showLang() {
  langEl.querySelector('.btns')!.replaceChildren(
    ...LANGS.map(([l, name]) => {
      const b = document.createElement('button');
      b.textContent = name;
      b.onclick = () => api.setLang(l);
      return b;
    }),
  );
  langEl.style.display = 'flex';
  setInteractive(true);
}
/** index.html에 박힌 글자와 지금 언어로 만드는 화면들 */
function applyLang() {
  pickerEl.querySelector('h1')!.textContent = tr.pickTitle;
  pickerEl.querySelector('.sub')!.textContent = tr.pickSub;
  pickerEl.querySelector('.cancel')!.textContent = tr.cancel;
  tourEl.querySelector('.skip')!.textContent = tr.skip;
  tourEl.querySelector('.prev')!.textContent = tr.prev;
  TOUR = tr.tour(tr.tray(navigator.userAgent.includes('Mac')));
  buildPicker();
}

// ---- 그리기 ----
function render() {
  r.clear();
  if (save) {
    const x = sp();
    if (kind() === 'fossorial') {
      const b = burrow();
      drawBurrow(r, b.x, b.y, Math.max(4, span() * 0.22), m.hidden, legColor(x, save.instar), m.hidden && save.phase !== 'normal' && save.phase !== 'dead');
    }
    for (const d of save.decor) if (d.k === 'water') drawWater(r, d.x, d.y, decorR(), d.w ?? 1);
    else if (d.k === 'branch') drawBranch(r, d.x, d.y, decorR());
    for (const o of save.boluses) drawBolus(r, o.x, o.y, o.r);
    for (const o of save.molts) drawSpider(r, x, o.instar, bodyLen(x, o.instar), o.x, o.y, o.angle, { pose: 'exuvia' });
  }
  const now = performance.now() / 1000;
  for (const c of foods) {
    if (c.silk) drawRipple(r, c.x, c.y, c.len * 1.2, (now * 1.2 + c.len) % 1); // 실이 떨린다
    c.kind === 'worm' ? drawWorm(r, c.x, c.y, c.ang, c.len, now + c.len) : drawCricket(r, c.x, c.y, c.ang, c.len, c.air > 0);
  }
  if (save && (!m.hidden || save.phase === 'dead')) {
    const s = save, dead = s.phase === 'dead';
    if (dead) drawFlower(r, m.x + L() * 0.9, m.y + L() * 0.5);
    // 위협 중 마우스가 코앞이면 앞으로 툭툭 내려친다
    const strike = m.mode === 'threat' && dist(cursor, m) < span() * 0.9 ? Math.max(0, Math.sin(m.actT * 5)) ** 4 : 0;
    // 물 마시기·구경은 끝나기 직전에 자세를 천천히 푼다 (t를 남은 시간으로 줄여 거꾸로 풀리게)
    const ease = Math.min(m.actT, Math.max(0, m.t));
    const act =
      m.mode === 'threat' || m.mode === 'kick' ? { kind: m.mode, t: m.actT, strike, side: m.kickSide }
      : m.mode === 'drink' && m.actT > 0 ? { kind: 'drink' as const, t: ease }
      : m.mode === 'curious' && m.tap && m.actT > 0 ? { kind: 'tap' as const, t: m.t < 0.5 ? Math.min(ease, 0.5) : m.actT, side: m.kickSide }
      : undefined;
    // 물 마실 땐 몸 앞을 그릇 쪽으로 부드럽게 숙이고, 빨아들일 때마다 아주 살짝 들썩인다
    const dip = m.mode === 'drink' && m.actT > 0 ? Math.min(1, ease / 0.8) ** 2 * (3 - 2 * Math.min(1, ease / 0.8)) : 0;
    const jab = dip * L() * (0.1 + 0.015 * Math.sin(m.actT * 3));
    const turning = Math.abs(wrap(m.ang - prevAng)) > 0.001; // 제자리에서 도는 중이면 발을 옮긴다
    prevAng = m.ang;
    drawSpider(r, sp(), s.instar, L(), m.x + Math.cos(m.ang) * jab, m.y + Math.sin(m.ang) * jab, m.ang, {
      act,
      gait: dead || m.mode === 'rest' || m.mode === 'eat' || m.mode === 'hide' || ((m.mode === 'drink' || m.mode === 'curious') && m.actT > 0 && !turning) ? undefined : m.gait,
      idle: !dead && (m.mode === 'rest' || m.mode === 'eat' || (m.mode === 'curious' && m.actT > 0)) ? now : undefined,
      pose: dead ? 'dead' : s.phase === 'molting' ? 'curled' : 'normal',
      sex: s.instar >= ADULT ? s.sex : undefined,
      phase: s.phase,
      fat: Math.min(1, s.fed / feedsNeeded(s.instar)),
      eating: m.eating ? { ...m.eating, left: m.mode === 'eat' ? m.t / eatSec(sp()) : 1, chew: now, more: m.more } : undefined,
    });
    // 입에 문 찌꺼기: 뭉치는 동안 점점 동그랗게 커진다
    if (m.bolus) {
      const b = mouth(), k = m.mode === 'spit' ? 1 - m.t / SPIT : 1;
      drawBolus(r, b.x, b.y, m.bolus * (0.4 + 0.6 * k));
    }
  }
  if (save && m.mode === 'drink' && m.drinkAt && save.decor.includes(m.drinkAt) && (m.drinkAt.w ?? 1) > 0.02)
    drawRipple(r, m.drinkAt.x + decorR() * 0.25, m.drinkAt.y, decorR() * 0.3, (m.actT * 0.8) % 1); // 홀짝일 때 물결
  // 코르크는 거미 위에 덮는다: 밑으로 기어 들어가 숨은 것처럼
  for (const d of save?.decor ?? []) if (d.k === 'cork') drawCork(r, d.x, d.y, decorR());
  if (feather) drawFeather(r, cursor.x, cursor.y, now);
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

let prevAng = 0;

// ---- 루프 ----
let last = performance.now();
function loop() {
  const t = performance.now();
  const dt = Math.min(1, (t - last) / 1000);
  last = t;
  if (save) {
    for (const ev of step(save, dt * 1000, Date.now(), DAY)) onSim(ev);
    think(dt);
    evaporate(dt * 1000);
  }
  moveFoods(dt);
  moveHairs(dt);
  cursorSpd *= 0.8;
  // 한동안 마우스를 안 움직이면 깃털은 알아서 넣는다
  if (feather && (featherIdle += dt) > 60) {
    feather = false;
    bubble(tr.featherIn);
  }
  // 마우스가 가만히 있어도 거미가 그 아래로 오가면 클릭을 받을지 다시 정한다 (안 그러면 빈 곳 클릭이 먹힌다)
  if (!modal() && !drag && !pet) setInteractive(!!hitTest(cursor.x, cursor.y));
  render();
  // 가만히 쉴 땐 천천히 돌려 CPU를 아낀다
  const busy = feather || foods.length || hairs.length || deathAnim > performance.now() / 1000 - 8 || ['walk', 'web', 'stalk', 'lunge', 'flee', 'threat', 'kick', 'carry', 'play', 'pounce', 'drink', 'spit', 'curious'].includes(m.mode);
  setTimeout(loop, busy ? 40 : 120);
}

// ---- 데모 촬영용 (개발 중 TARANTULA_DEMO=1): 종·령을 바꿔 가며 1분 동안 산책·사냥·굴·위협·털·놀이·탈피·꾸미기 ----
let DEMO = false;
const wait = (sec: number) => new Promise((ok) => setTimeout(ok, sec * 1000));
function scene(id: string, instar: number, x: number, y: number, persona: PersonaId = 'plain') {
  save = Object.assign(newSave(id, Date.now(), { x, y }, 'female', persona), { instar, hunger: 0 });
  foods = [];
  hairs = [];
  feather = false;
  bubbleEl.style.display = 'none';
  Object.assign(m, { x, y, ang: rand(-Math.PI, Math.PI), mode: 'rest', t: 999, hidden: false, prey: undefined, eating: undefined, more: [], ate: 0, bolus: 0 });
}
/** 먹이를 거미 앞 d칸에 놓는다 */
function dropFood(d: number, at = { x: m.x, y: m.y }, a = rand(-0.5, 0.5)) {
  const len = cricketLen(sp(), save!.instar);
  foods.push({ kind: 'cricket', x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d, ang: rand(0, 6), len, t: 99, air: 0, vx: 0, vy: 0 }); // 촬영 중엔 안 뛴다
}
async function demo() {
  DEMO = true;
  const bg = document.createElement('div'); // 투명 창 대신 배경을 깐다
  bg.style.cssText = 'position:fixed;inset:0;z-index:-1;background:linear-gradient(160deg,#2a2723,#141311)';
  document.body.prepend(bg);
  setInterval(() => m.mode === 'eat' && m.t > 3 && (m.t = 3), 200); // 먹는 건 3초로
  const cx = W / 2, cy = H / 2, k = 3 / PIX; // k: 원래 크기(PIX 3) 기준 거리를 지금 칸으로
  // 1. 산책하며 실 깔기
  scene('versicolor', 8, cx - 50 * k, cy + 10 * k);
  walkTo(cx - 10 * k, cy - 10 * k, () => {
    const w = pickWeb();
    w.pts.push(-1, -1); // 앱처럼 구분점을 먼저 넣어야 실이 깔리기 시작한다
    Object.assign(m, { mode: 'web', t: 99, tx: w.x, ty: w.y, web: w });
  });
  await wait(11);
  // 2. 사냥: 배고픈 성체는 귀뚜라미를 문 채 하나 더 덮쳐 두 마리를 물고 먹는다
  scene('gbb', 8, cx - 40 * k, cy);
  save!.hunger = 1;
  m.ang = 0;
  dropFood(span() * 1.6 + 12, m, 0);
  dropFood(span() * 1.6 + 30 * k, m, 0.6);
  await wait(15);
  // 3. 굴 속 버로우성이 튀어나와 낚아채 들어간다
  scene('obt', 8, burrow().x, burrow().y);
  save!.hunger = 1;
  m.hidden = true;
  m.mode = 'hide';
  dropFood(span() * 1.2 + 6, burrow(), Math.PI + 0.3);
  await wait(12);
  // 4. 위협 자세와 내려치기, 5. 털 날리기
  scene('regalis', 8, cx, cy, 'grumpy');
  cursor = { x: cx + span() * 0.75, y: cy };
  startle();
  await wait(4.5);
  scene('parahybana', 8, cx, cy);
  m.ang = 0;
  cursor = { x: cx + span() * 1.2, y: cy + 4 };
  startle();
  await wait(4.5);
  // 친해진 녀석이 멈춰 있는 마우스 쪽으로 와서 앞다리로 톡톡
  scene('pulchripes', 8, cx - 30 * k, cy);
  save!.bond = 1;
  cursor = { x: cx + 20 * k, y: cy + 5 * k };
  Object.assign(m, { mode: 'curious', t: 4, actT: 0, tap: true, kickSide: 1, ang: 0 });
  await wait(8);
  // 6. 깃털 놀이: 살금살금 다가가 덮친다
  scene('cambridgei', 7, cx - 50 * k, cy, 'playful');
  feather = true;
  const t0 = sec();
  const fly = setInterval(() => {
    const t = sec() - t0;
    cursor = { x: cx + (30 + Math.sin(t * 0.9) * 45) * k, y: cy + Math.sin(t * 2.3) * 20 * k };
    featherIdle = 0;
  }, 40);
  await wait(9);
  clearInterval(fly);
  // 7. 탈피: 뒤집혔다가 한 령 커지고 껍질이 남는다 (새끼 색 → 성체 색)
  scene('versicolor', 6, cx, cy);
  m.ang = -0.4;
  Object.assign(save!, { phase: 'molting', phaseUntil: Date.now() + 2500 });
  devQuickMolt = true;
  await wait(9);
  // 8. 꾸미기: 코르크 밑에서 쉬고 물을 마신다
  scene('gbb', 8, cx + 10 * k, cy + 25 * k);
  save!.decor = [{ k: 'cork', x: cx - 60 * k, y: cy + 15 * k }, { k: 'water', x: cx + 50 * k, y: cy + 25 * k, w: 0.8 }, { k: 'branch', x: cx, y: cy - 45 * k }];
  const water = save!.decor[1]!;
  walkTo(water.x + decorR() * 0.55 + L() * 0.5, water.y, () => Object.assign(m, { mode: 'drink', t: 3.5, actT: 0, drinkAt: water }));
  await wait(9);
  // 9. 21종 입양 화면
  showPicker();
  await wait(4);
}

(async function start() {
  const cfg = await api.config();
  DAY = cfg.fast || cfg.demo ? 120_000 : DAY_MS;
  setLang(isLang(cfg.lang) ? cfg.lang : guessLang(navigator.language));
  document.documentElement.lang = isLang(cfg.lang) ? cfg.lang : guessLang(navigator.language);
  applyLang();
  if (cfg.demo) {
    PIX = 5;
    resize();
    loop();
    return void demo();
  }
  const raw = (await api.load()) as Partial<Save> | null;
  if (raw && typeof raw === 'object' && typeof raw.speciesId === 'string' && SPECIES[raw.speciesId]) {
    save = { ...newSave(raw.speciesId, Date.now(), { x: W / 2, y: H / 2 }, randomSex()), ...raw } as Save;
    // 예전 저장: 이미 성체인데 수명이 없으면 지금부터 센다
    if (save.instar >= ADULT && save.diesAt == null) save.diesAt = Date.now() + lifespanDays(sp(), save.sex) * DAY;
    save.decor = Array.isArray(save.decor) ? save.decor.filter((d) => ['cork', 'branch', 'water'].includes(d?.k)) : [];
    save.bond = clamp(Number(save.bond) || 0, 0, 1);
    if (!(typeof raw.persona === 'string' && raw.persona in PERSONAS)) {
      save.persona = rollPersona(); // 예전 저장: 개체 성격을 지금 뽑는다
      setTimeout(() => bubble(tr.newPersona(personaLine())), 1500);
    }
    save.webs = Array.isArray(save.webs) ? save.webs.filter((w) => Array.isArray(w?.pts)) : []; // 예전 모양 거미줄 저장은 버린다
    m.x = clamp(save.pos.x, 4, W - 4);
    m.y = clamp(save.pos.y, 4, H - 4);
    evaporate(Date.now() - Math.min(save.savedAt, Date.now()));
    // 꺼져 있던 동안의 시간을 잘게 나눠 흘린다 (그새 탈피했을 수도)
    const now = Date.now(), chunk = DAY / 50;
    for (let t = Math.min(save.savedAt, now); t < now; ) {
      const d = Math.min(chunk, now - t);
      t += d;
      for (const ev of step(save, d, t, DAY)) onSim(ev, true);
    }
    if (kind() === 'fossorial' && save.phase === 'normal') hide(rand(5, 30));
  }
  // 처음 켰거나 새 기능이 생긴 뒤 처음이면 사용법 안내부터 (끝나면 입양 화면)
  if (!isLang(cfg.lang)) showLang();
  else if (!tourSeen()) showTour();
  else if (!save) showPicker();
  loop();
})();
