import { describe, expect, it } from 'vitest';

import { ADULT, cricketLen, DAY_MS, eat, eatSec, mealFill, feedsNeeded, legSpan, lifespanDays, moltGap, newSave, randomSex, rollPersona, silkAt, step, wantsFood, type Save } from './sim';
import { SPECIES, SPECIES_LIST } from './species';

const DAY = 1000;
const sp = SPECIES.obt!;

/** 시간을 조금씩 흘리며 사건을 모은다. 배고프면 먹인다 */
function run(s: Save, from: number, ms: number, feed = true) {
  const ev: string[] = [];
  for (let t = from; t < from + ms; t += 10) {
    if (feed && wantsFood(s)) eat(s);
    ev.push(...step(s, 10, t + 10, DAY));
  }
  return ev;
}

describe('탈피 성장', () => {
  it('먹이와 시간을 채우면 거식 → 탈피 → 말랑 → 정상 순서로 한 령 자란다', () => {
    const s = newSave('obt', 0, { x: 0, y: 0 });
    const ev = run(s, 0, moltGap(sp, 1, DAY) + DAY);
    expect(ev.slice(0, 4)).toEqual(['premolt', 'molting', 'molt', 'hardened']);
    expect(s.instar).toBeGreaterThanOrEqual(2);
  });

  it('탈피 전·말랑할 땐 먹이를 원하지 않는다', () => {
    const s = newSave('obt', 0, { x: 0, y: 0 });
    s.hunger = 1;
    for (const phase of ['premolt', 'molting', 'soft'] as const) expect(wantsFood({ ...s, phase })).toBe(false);
    expect(wantsFood(s)).toBe(true);
  });

  it('굶기면 탈피하지 않는다', () => {
    const s = newSave('obt', 0, { x: 0, y: 0 });
    expect(run(s, 0, DAY * 20, false)).not.toContain('premolt');
    expect(s.fed).toBeLessThan(feedsNeeded(1));
  });

  it('수컷은 성숙하면 더 탈피하지 않고, 짧게 살다 죽는다', () => {
    const s = newSave('obt', 0, { x: 0, y: 0 }, 'male');
    const ev = run(s, 0, DAY * 200);
    expect(s.instar).toBe(ADULT);
    expect(ev.filter((e) => e === 'molt').length).toBe(ADULT - 1);
    expect(ev).toContain('death');
    expect(s.phase).toBe('dead');
  });

  it('암컷은 성체가 돼도 가끔 탈피하고(크기는 그대로) 수컷보다 오래 산다', () => {
    const f = newSave('obt', 0, { x: 0, y: 0 }, 'female');
    const ev = run(f, 0, DAY * 200);
    expect(f.instar).toBe(ADULT);
    expect(ev.filter((e) => e === 'molt').length).toBeGreaterThan(ADULT - 1);
    expect(ev).not.toContain('death');
    expect(lifespanDays(sp, 'female')).toBeGreaterThan(lifespanDays(sp, 'male') * 5);
  });

  it('종 목록: 분류마다 여러 종, id 중복 없음', () => {
    expect(new Set(SPECIES_LIST.map((x) => x.id)).size).toBe(SPECIES_LIST.length);
    for (const k of ['arboreal', 'terrestrial', 'fossorial']) expect(SPECIES_LIST.filter((x) => x.kind === k).length).toBeGreaterThanOrEqual(6);
  });

  it('성비는 수컷 70 : 암컷 30', () => {
    expect(randomSex(0.69)).toBe('male');
    expect(randomSex(0.7)).toBe('female');
  });

  it('종마다 크기가 다르다: 핑크토 기준, 큰 종은 크게 작은 종은 작게', () => {
    const adult = (id: string) => legSpan(SPECIES[id]!, ADULT);
    expect(adult('versicolor')).toBe(25);
    expect(adult('pulchripes')).toBeGreaterThan(adult('versicolor'));
    expect(adult('avicularia')).toBeLessThan(adult('versicolor'));
    expect(adult('parahybana')).toBeGreaterThan(adult('pulchripes'));
    expect(adult('hapalopus')).toBeLessThan(adult('avicularia'));
  });

  it('클수록 다리와 귀뚜라미가 커지고, 새끼도 보일 만큼은 크다', () => {
    for (const x of SPECIES_LIST) {
      expect(legSpan(x, 1)).toBeGreaterThanOrEqual(4);
      expect(legSpan(x, ADULT)).toBeGreaterThan(legSpan(x, 1) * 2);
      expect(legSpan(x, ADULT)).toBeLessThanOrEqual(50); // 가장 큰 종(25cm)도 화면 150px 안
      expect(cricketLen(x, ADULT)).toBeGreaterThanOrEqual(cricketLen(x, 1)); // 초소형종은 둘 다 최소 크기
    }
    for (const x of SPECIES_LIST.filter((s) => s.legSpanCm >= 12)) {
      expect(cricketLen(x, ADULT)).toBeGreaterThan(cricketLen(x, 1));
    }
  });
});

import { legStep } from '../renderer/draw';

describe('다리 걸음', () => {
  it('마주 보는 다리 조는 반 박자 어긋나고, 들린 다리는 앞으로 간다', () => {
    for (let g = 0; g < 7; g += 0.3) {
      const a = legStep(g, 0, -1), b = legStep(g, 0, 1), c = legStep(g, 1, 1);
      expect(a.lift > 0 && b.lift > 0).toBe(false); // 양쪽 앞다리가 동시에 뜨지 않는다
      expect(a.lift).toBeCloseTo(c.lift); // L1과 R2는 같은 조
    }
    const swingUp = legStep(Math.PI * 2 * 0.7, 2, -1), swingLater = legStep(Math.PI * 2 * 0.95, 2, -1);
    expect(swingLater.swing).toBeGreaterThan(swingUp.swing);
  });
});

it('먹성: 대식가는 빨리 배고파지고 한 마리로 덜 찬다', () => {
  const big = newSave('parahybana', 0, { x: 0, y: 0 }), small = newSave('rosea', 0, { x: 0, y: 0 });
  step(big, DAY_MS / 10, DAY_MS / 10, DAY_MS);
  step(small, DAY_MS / 10, DAY_MS / 10, DAY_MS);
  expect(big.hunger).toBeGreaterThan(small.hunger);
  expect(mealFill(SPECIES.parahybana!)).toBeLessThan(mealFill(SPECIES.rosea!));
  expect(eatSec(SPECIES.parahybana!)).toBeLessThan(eatSec(SPECIES.rosea!));
});

describe('거미줄 감지', () => {
  it('깐 실 가까이만 걸리고, 끊긴 자리(-1)와 먼 곳은 아니다', () => {
    const w = { x: 50, y: 50, r: 10, seed: 1, pts: [-1, -1, 48, 50, 52, 50] };
    expect(silkAt([w], 49, 51)).toBe(w);
    expect(silkAt([w], 60, 50)).toBeUndefined();
    expect(silkAt([w], -1, -1)).toBeUndefined();
    expect(silkAt([], 50, 50)).toBeUndefined();
  });
});

describe('개체 성격', () => {
  it('가중치대로 뽑히고, 먹보는 같은 종보다 빨리 배고파진다', () => {
    expect(rollPersona(0)).toBe('plain');
    expect(rollPersona(0.9999)).toBe('contrary');
    const n: Record<string, number> = {};
    for (let i = 0; i < 2000; i++) n[rollPersona(i / 2000)] = (n[rollPersona(i / 2000)] ?? 0) + 1;
    expect(n.plain!).toBeGreaterThan(n.contrary! * 5);
    const a = newSave('obt', 0, { x: 0, y: 0 }, 'female', 'glutton'), b = newSave('obt', 0, { x: 0, y: 0 }, 'female', 'plain');
    step(a, 100, 100, DAY);
    step(b, 100, 100, DAY);
    expect(a.hunger).toBeGreaterThan(b.hunger);
  });
});
