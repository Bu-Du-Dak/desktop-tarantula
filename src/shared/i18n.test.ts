import { describe, expect, it } from 'vitest';

import { LANGS, pzName, setLang, spDesc, spName, tr } from './i18n';
import { PERSONAS, SPECIES_LIST, type PersonaId } from './species';

describe('언어', () => {
  it('모든 언어에 종·개체 성격 번역이 있다', () => {
    for (const [l] of LANGS.filter(([l]) => l !== 'ko')) {
      setLang(l);
      for (const x of SPECIES_LIST) expect([spName(x), spDesc(x)]).not.toEqual([x.name, x.desc]);
      for (const id of Object.keys(PERSONAS) as PersonaId[]) expect(pzName(id)).not.toBe(PERSONAS[id].name);
      expect(tr.tour('').length).toBe(13);
    }
  });
  it('한국어 조사는 받침에 맞춘다', () => {
    setLang('ko');
    expect(tr.death('오렌지 바분')).toMatch(/^오렌지 바분이 /);
    expect(tr.death('칠리안 로즈')).toMatch(/^칠리안 로즈가 /);
    expect(tr.removed('물그릇')).toBe('물그릇을 치웠어요');
  });
});
