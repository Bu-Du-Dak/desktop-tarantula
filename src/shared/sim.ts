import { PERSONAS, SPECIES, type Persona, type PersonaId, type Species } from './species';

// 성장 규칙 (순수 함수). 탈피: 먹이 횟수 + 최소 간격을 채우면 탈피 전(거식) → 탈피 중 → 말랑(먹이 금지) → 정상

export const ADULT = 8;
export const DAY_MS = 86_400_000;

export type Phase = 'normal' | 'premolt' | 'molting' | 'soft' | 'dead';
export type Sex = 'male' | 'female';
/** 성비 수컷 70 : 암컷 30 */
export const randomSex = (r = Math.random()): Sex => (r < 0.7 ? 'male' : 'female');
export interface Molt { x: number; y: number; instar: number; angle: number }
/** 타란튤라 실 매트: 배 끝 실젖을 바닥에 대고 걸어 다닌 자취. pts = [x,y,x,y…], -1은 끊김 */
export interface Web { x: number; y: number; r: number; seed: number; pts: number[] }
export const WEB_MAX_PTS = 400;
/** 사육자가 꾸며 주는 물건: 코르크 은신처, 나뭇가지, 물그릇 */
export type DecorKind = 'cork' | 'branch' | 'water';
export interface Decor {
  k: DecorKind;
  x: number;
  y: number;
  /** 물그릇의 물 양 0~1 (마시고 마르면 줄고, 클릭하면 다시 가득) */
  w?: number;
}

/** 이 자리에 깔린 실이 있으면 그 거미줄 (먹이가 밟으면 발이 엉키고 거미가 진동을 느낀다) */
export function silkAt(webs: Web[], x: number, y: number, near = 3): Web | undefined {
  for (const w of webs) {
    if (Math.hypot(x - w.x, y - w.y) > w.r * 1.6 + near) continue;
    for (let i = 0; i < w.pts.length; i += 2) if (w.pts[i]! >= 0 && Math.hypot(x - w.pts[i]!, y - w.pts[i + 1]!) < near) return w;
  }
}

export interface Save {
  v: 1;
  speciesId: string;
  sex: Sex;
  instar: number;
  fed: number;
  lastMoltAt: number;
  /** 0 배부름 ~ 1 굶주림 */
  hunger: number;
  phase: Phase;
  phaseUntil: number;
  molts: Molt[];
  /** 먹고 남은 찌꺼기 덩어리 (사육자가 치워 줘야 한다) */
  boluses: { x: number; y: number; r: number }[];
  webs: Web[];
  decor: Decor[];
  /** 친밀도 0~1: 먹이·놀이·쓰다듬기로 쌓이고, 높을수록 덜 예민하게 군다 */
  bond: number;
  /** 개체 성격 (입양할 때 뽑힘) */
  persona: PersonaId;
  pos: { x: number; y: number };
  savedAt: number;
  /** 성체가 되는 순간 정해지는 수명 끝 (그 전엔 null) */
  diesAt: number | null;
}

/** 개체 성격 뽑기. r = 0~1 난수 (가중치대로) */
export function rollPersona(r = Math.random()): PersonaId {
  const all = Object.entries(PERSONAS) as [PersonaId, Persona][];
  let n = r * all.reduce((t, [, p]) => t + p.weight, 0);
  for (const [id, p] of all) if ((n -= p.weight) < 0) return id;
  return 'plain';
}

export function newSave(speciesId: string, now: number, pos: { x: number; y: number }, sex: Sex = 'female', persona: PersonaId = 'plain'): Save {
  return {
    v: 1, speciesId, sex, diesAt: null, instar: 1, fed: 0, lastMoltAt: now, hunger: 0.5,
    phase: 'normal', phaseUntil: 0, molts: [], boluses: [], webs: [], decor: [], bond: 0, persona, pos, savedAt: now,
  };
}

export const stageName = (instar: number) =>
  instar >= ADULT ? '성체' : instar >= 6 ? '서브어덜트' : instar >= 4 ? '주버나일' : '스파이더링';
export const feedsNeeded = (instar: number) => 2 + Math.floor(instar / 2);
/** 탈피 간격. 수컷은 조금 빨리 자라고, 성체 암컷은 아주 가끔 탈피한다 */
export const moltGap = (sp: Species, instar: number, day: number, sex: Sex = 'female') =>
  instar >= ADULT ? day * sp.growth * 20 : day * sp.growth * (0.4 + 0.25 * instar) * (sex === 'male' ? 0.85 : 1);
/** 성체가 된 뒤 남은 수명(일). 성숙 수컷은 짧고 암컷은 길다. 천천히 크는 종일수록 오래 산다 */
export const lifespanDays = (sp: Species, sex: Sex) => (sex === 'male' ? 30 : 365) * sp.growth;
/** 주버나일쯤 되면 탈피 껍질로 암수를 알 수 있다 */
export const sexKnown = (s: Save) => s.instar >= 4;
export const matureMale = (s: Save) => s.sex === 'male' && s.instar >= ADULT;
/** 수명의 마지막 20%: 기력이 떨어진다 */
export const isOld = (s: Save, now: number, day: number) =>
  s.diesAt !== null && s.diesAt - now < lifespanDays(SPECIES[s.speciesId]!, s.sex) * day * 0.2;

const t01 = (instar: number) => (instar - 1) / (ADULT - 1);
/** 종 크기 배율: 앤틸리스 핑크토(15cm) = 1. 화면에서 차이가 보이게 실제 비율보다 조금 과장(^1.3).
 *  초소형종도 알아볼 수 있게 최소 0.55 */
export const sizeK = (sp: Species) => Math.max(0.55, (sp.legSpanCm / 15) ** 1.3);
/** 화면 다리 길이 (게임 픽셀 = 화면 3px). 핑크토는 새끼 8칸 → 성체 약 25칸(75px) */
export const legSpan = (sp: Species, instar: number) => Math.round((8 + 16.5 * t01(instar)) * sizeK(sp));
export const bodyLen = (sp: Species, instar: number) => legSpan(sp, instar) * 0.45;
/** 실제 다리 길이 cm (표시용): 새끼 약 1cm에서 시작 */
export const realCm = (sp: Species, instar: number) => sp.legSpanCm * (0.08 + 0.92 * t01(instar) ** 1.4);
/** 귀뚜라미는 거미 몸길이의 절반 남짓 (배보다 크면 안 된다) */
export const cricketLen = (sp: Species, instar: number) => Math.max(3, Math.round(bodyLen(sp, instar) * 0.55));

export const wantsFood = (s: Save) => s.phase === 'normal' && s.hunger > 0.35;

export type SimEvent = 'premolt' | 'molting' | 'molt' | 'hardened' | 'death';

/** dt 동안 상태를 진행 (s를 직접 바꾼다). 단계는 한 번에 하나만 넘어간다 */
export function step(s: Save, dt: number, now: number, day: number): SimEvent[] {
  const sp = SPECIES[s.speciesId]!;
  if (s.phase === 'dead') return [];
  if (s.diesAt !== null && now >= s.diesAt && s.phase !== 'molting') {
    s.phase = 'dead';
    return ['death'];
  }
  s.hunger = Math.min(1, s.hunger + (dt * sp.appetite * ((PERSONAS[s.persona] as Persona | undefined)?.eat ?? 1)) / (day * (0.25 + 0.08 * s.instar)));
  if (s.phase === 'normal') {
    const canMolt = s.instar < ADULT || s.sex === 'female'; // 성숙 수컷은 더 탈피하지 않는다
    const ready = canMolt && s.fed >= feedsNeeded(s.instar) && now - s.lastMoltAt >= moltGap(sp, s.instar, day, s.sex);
    if (ready) {
      s.phase = 'premolt';
      s.phaseUntil = now + day * 0.3;
      return ['premolt'];
    }
    return [];
  }
  if (now < s.phaseUntil) return [];
  if (s.phase === 'premolt') {
    s.phase = 'molting';
    s.phaseUntil = now + day / 48;
    return ['molting'];
  }
  if (s.phase === 'molting') {
    if (s.instar < ADULT) s.instar++; // 성체 암컷의 탈피는 크기는 그대로
    if (s.instar >= ADULT && s.diesAt === null) s.diesAt = now + lifespanDays(sp, s.sex) * day;
    s.fed = 0;
    s.lastMoltAt = now;
    s.phase = 'soft';
    s.phaseUntil = now + day / 24; // 몸이 굳는 시간: 실제(며칠)보다 훨씬 짧게 1시간
    return ['molt'];
  }
  s.phase = 'normal';
  return ['hardened'];
}

/** 먹이 한 마리로 차는 배. 대식가는 한 마리로 덜 차서 연달아 더 먹는다 */
export const mealFill = (sp: Species) => 0.7 / sp.appetite;
/** 먹는 시간(초). 기본 30초, 대식가는 빨리, 소식가는 천천히 */
export const eatSec = (sp: Species) => Math.round(Math.min(45, Math.max(20, 30 / sp.appetite)));

export function eat(s: Save) {
  s.hunger = Math.max(0, s.hunger - mealFill(SPECIES[s.speciesId]!));
  s.fed++;
}
