// 실제 종 기반. 다리 길이(DLS)·성장 속도·색은 사육 자료(케어시트·포럼) 기준 대략값.
// growth: 탈피 간격 배수 (작을수록 빨리 큼), speed: 걷는 속도 배수 (예민한 종일수록 빠름)

export type Temper = 'calm' | 'skittish' | 'defensive' | 'kicker';
export type WalkStyle = 'plod' | 'steady' | 'dart';
export const TEMPER_NAME: Record<Temper, string> = { calm: '온순', skittish: '겁 많음', defensive: '사나움', kicker: '털 날림' };

/** 개체 성격 (입양할 때 뽑는다). 굵은 성격(temper)은 종을 따르고, 이건 그 위에 얹는 개체차.
 *  react: 마우스 반응 확률 배수, rest: 쉬는 시간 배수, play: 놀이 뒤 쉬는 시간 배수, bond: 친밀도 오르는 배수,
 *  roam: 사는 층을 지키는 정도 배수, eat: 배고파지는 빠르기 배수, petAt: 쓰다듬기를 받아 주는 친밀도, contrary: 종과 반대 성격 */
export interface Persona { name: string; desc: string; weight: number; react?: number; rest?: number; play?: number; bond?: number; roam?: number; eat?: number; petAt?: number; contrary?: boolean }
export const PERSONAS = {
  plain: { name: '무난함', desc: '종의 성격 그대로예요', weight: 26 },
  timid: { name: '겁쟁이', desc: '작은 기척에도 자주 반응해요', weight: 10, react: 1.7 },
  bold: { name: '대담함', desc: '마우스를 대도 웬만해선 꿈쩍 않아요', weight: 10, react: 0.4 },
  glutton: { name: '먹보', desc: '같은 종보다 빨리 배고파해요', weight: 9, eat: 1.25 },
  picky: { name: '입 짧음', desc: '같은 종보다 배가 천천히 고파요', weight: 8, eat: 0.8 },
  playful: { name: '장난꾸러기', desc: '깃털 놀이를 정말 좋아해요', weight: 9, play: 0.35 },
  sleepy: { name: '잠꾸러기', desc: '한번 쉬면 오래 쉬어요', weight: 9, rest: 1.8 },
  explorer: { name: '탐험가', desc: '별로 쉬지 않고 화면 곳곳을 돌아다녀요', weight: 8, rest: 0.5, roam: 0.4 },
  cuddly: { name: '애교쟁이', desc: '금방 친해지고 쓰다듬기를 잘 받아 줘요', weight: 6, bond: 2, petAt: 0.3 },
  grumpy: { name: '까칠함', desc: '잘 안 친해지고 쉽게 성질내요', weight: 6, bond: 0.5, react: 1.4 },
  contrary: { name: '반전 성격', desc: '종과 정반대 성격이에요', weight: 3, contrary: true },
} satisfies Record<string, Persona>;
export type PersonaId = keyof typeof PERSONAS;
/** 반전 성격: 온순 ↔ 사나움, 겁 많은 종은 태평하게, 털 날리는 종은 사납게 */
export const CONTRARY: Record<Temper, Temper> = { calm: 'defensive', defensive: 'calm', skittish: 'calm', kicker: 'defensive' };
export const rarity = (p: Persona) => (p.weight <= 3 ? ' ★★희귀' : p.weight <= 6 ? ' ★드묾' : '');

export type Kind = 'arboreal' | 'terrestrial' | 'fossorial';
export const KIND_NAME: Record<Kind, string> = { arboreal: '나무위성', terrestrial: '배회성', fossorial: '버로우성' };

export interface Palette {
  carapace: string;
  abdomen: string;
  legs: string;
  accent: string;
  /** 악센트 색을 칠할 곳: 발끝(핑크토) 또는 무릎 띠 */
  accentAt: 'tip' | 'knee';
  pattern: 'none' | 'stripe' | 'chevron' | 'spot' | 'tree';
  patternColor: string;
}

export interface Species {
  id: string;
  name: string;
  sci: string;
  kind: Kind;
  legSpanCm: number;
  growth: number;
  speed: number;
  /** 먹성: 1 = 보통. 클수록 빨리 배고파지고 한 끼에 많이 먹으며 빨리 먹는다 (로즈는 단식으로 유명, 버드이터·화이트니는 대식가) */
  appetite: number;
  /** 마우스가 다가오면: calm 슬금슬금 피함, skittish 후다닥 도망, defensive 앞다리를 들고 위협, kicker 돌아서 뒷다리로 털을 털어 날림(신대륙 배회성) */
  temper: Temper;
  /** 걸음: plod 한 발 한 발 멈칫거리며 느긋, steady 꾸준히, dart 짧게 쏜살같이 달리다 멈춤 */
  walk: WalkStyle;
  desc: string;
  sling: Palette;
  adult: Palette;
  horn?: boolean;
}

const list: Species[] = [
  {
    id: 'versicolor', name: '앤틸리스 핑크토', sci: 'Caribena versicolor', kind: 'arboreal', legSpanCm: 15, growth: 1.0, speed: 1.2, appetite: 0.9, temper: 'skittish', walk: 'steady',
    desc: '새끼 땐 파란 몸에 검은 나무 무늬, 크면 초록 등갑·붉은 배·분홍 발끝으로 바뀌어요.',
    sling: { carapace: '#1c2f73', abdomen: '#2e56c8', legs: '#2a4bb5', accent: '#0d0f1a', accentAt: 'tip', pattern: 'tree', patternColor: '#0b0d18' },
    adult: { carapace: '#2f8a5e', abdomen: '#b3343a', legs: '#6b3f86', accent: '#ff9fcf', accentAt: 'tip', pattern: 'none', patternColor: '#7a1f2a' },
  },
  {
    id: 'avicularia', name: '핑크토', sci: 'Avicularia avicularia', kind: 'arboreal', legSpanCm: 12, growth: 1.2, speed: 1.2, appetite: 0.9, temper: 'skittish', walk: 'steady',
    desc: '검은 털북숭이에 발끝만 분홍. 나무 위 구석에 관처럼 생긴 거미줄 집을 지어요.',
    sling: { carapace: '#8a6a5a', abdomen: '#5a3c32', legs: '#7a5a4c', accent: '#2a1a16', accentAt: 'tip', pattern: 'stripe', patternColor: '#2a1a16' },
    adult: { carapace: '#24232c', abdomen: '#1c1a20', legs: '#2b2a34', accent: '#f08cb6', accentAt: 'tip', pattern: 'none', patternColor: '#000000' },
  },
  {
    id: 'metallica', name: '구티 사파이어', sci: 'Poecilotheria metallica', kind: 'arboreal', legSpanCm: 16, growth: 0.9, speed: 1.6, appetite: 1.2, temper: 'skittish', walk: 'dart',
    desc: '몇 번 탈피하면 금속빛 파랑이 올라와요. 노란 다리 띠. 빠르고 예민해요.',
    sling: { carapace: '#8c8c94', abdomen: '#6c6a70', legs: '#9a9aa4', accent: '#3a3a44', accentAt: 'knee', pattern: 'chevron', patternColor: '#2c2c34' },
    adult: { carapace: '#3a6be0', abdomen: '#22408f', legs: '#2f63d8', accent: '#f2c84b', accentAt: 'knee', pattern: 'chevron', patternColor: '#cfe0ff' },
  },
  {
    id: 'hamorii', name: '멕시칸 레드니', sci: 'Brachypelma hamorii', kind: 'terrestrial', legSpanCm: 14, growth: 1.8, speed: 0.7, appetite: 0.7, temper: 'kicker', walk: 'plod',
    desc: '검은 몸에 주황 무릎. 아주 느긋하고 아주 천천히 자라요.',
    sling: { carapace: '#c8a878', abdomen: '#d2b48a', legs: '#c0a070', accent: '#8a6a42', accentAt: 'knee', pattern: 'spot', patternColor: '#2a1a10' },
    adult: { carapace: '#2a2420', abdomen: '#15110f', legs: '#1e1a18', accent: '#e8682a', accentAt: 'knee', pattern: 'none', patternColor: '#5a2a14' },
  },
  {
    id: 'gbb', name: '그린보틀 블루', sci: 'Chromatopelma cyaneopubescens', kind: 'terrestrial', legSpanCm: 14, growth: 1.0, speed: 1.1, appetite: 1.1, temper: 'kicker', walk: 'dart',
    desc: '파란 다리, 초록 등갑, 주황 배. 바닥에 거미줄을 잔뜩 깔아요.',
    sling: { carapace: '#3a3a3a', abdomen: '#e08a3a', legs: '#c8a070', accent: '#3a2a20', accentAt: 'knee', pattern: 'stripe', patternColor: '#2a1a12' },
    adult: { carapace: '#3f8f6a', abdomen: '#e7772b', legs: '#2c6fd6', accent: '#1b3f8a', accentAt: 'tip', pattern: 'none', patternColor: '#000000' },
  },
  {
    id: 'pulchripes', name: '차코 골든니', sci: 'Grammostola pulchripes', kind: 'terrestrial', legSpanCm: 20, growth: 1.7, speed: 0.6, appetite: 0.8, temper: 'calm', walk: 'plod',
    desc: '크고 순한 대형종. 어두운 다리에 금빛 줄무늬. 천천히 자라요.',
    sling: { carapace: '#8a7058', abdomen: '#6a5442', legs: '#8a7058', accent: '#b89a6a', accentAt: 'knee', pattern: 'none', patternColor: '#000000' },
    adult: { carapace: '#3a3028', abdomen: '#2a221c', legs: '#2e2620', accent: '#e8c45a', accentAt: 'knee', pattern: 'none', patternColor: '#000000' },
  },
  {
    id: 'obt', name: '오렌지 바분', sci: 'Pterinochilus murinus', kind: 'fossorial', legSpanCm: 13, growth: 0.8, speed: 1.6, appetite: 1.3, temper: 'defensive', walk: 'dart',
    desc: '선명한 주황 몸에 호랑이 줄무늬 배. 굴을 파고 거미줄로 덮어요. 성질 사나움.',
    sling: { carapace: '#c89a5a', abdomen: '#b08048', legs: '#c89a5a', accent: '#5a3a18', accentAt: 'knee', pattern: 'chevron', patternColor: '#3a2410' },
    adult: { carapace: '#e08a2a', abdomen: '#c8701e', legs: '#e8952e', accent: '#5a3410', accentAt: 'knee', pattern: 'stripe', patternColor: '#3a2008' },
  },
  {
    id: 'lividus', name: '코발트 블루', sci: 'Cyriopagopus lividus', kind: 'fossorial', legSpanCm: 13, growth: 1.1, speed: 1.4, appetite: 1.1, temper: 'defensive', walk: 'dart',
    desc: '코발트빛 다리. 거의 굴 속에서 지내고 사냥할 때만 튀어나와요.',
    sling: { carapace: '#7a7068', abdomen: '#6a5e54', legs: '#7a7068', accent: '#3a342e', accentAt: 'knee', pattern: 'chevron', patternColor: '#3a322a' },
    adult: { carapace: '#3b3a52', abdomen: '#3a3530', legs: '#2a48c8', accent: '#1a2a80', accentAt: 'knee', pattern: 'chevron', patternColor: '#22201c' },
  },
  {
    id: 'darlingi', name: '혼드 바분', sci: 'Ceratogyrus darlingi', kind: 'fossorial', legSpanCm: 13, growth: 0.8, speed: 1.4, appetite: 1.2, temper: 'defensive', walk: 'dart',
    desc: '등갑 가운데 뿔이 솟은 바분. 빨리 자라고 굴 입구에 거미줄을 쳐요.',
    sling: { carapace: '#a88a62', abdomen: '#8a6e4c', legs: '#a88a62', accent: '#4a3a24', accentAt: 'knee', pattern: 'stripe', patternColor: '#3a2a18' },
    adult: { carapace: '#6b5134', abdomen: '#5a4128', legs: '#6b5134', accent: '#2e2014', accentAt: 'knee', pattern: 'stripe', patternColor: '#2a1c10' },
    horn: true,
  },
  {
    id: 'cambridgei', name: '트리니다드 쉐브론', sci: 'Psalmopoeus cambridgei', kind: 'arboreal', legSpanCm: 18, growth: 0.8, speed: 1.5, appetite: 1.4, temper: 'skittish', walk: 'dart',
    desc: '올리브빛 몸에 배의 V자 무늬, 주황 발끝. 크고 빠르게 자라요. 예민해요.',
    sling: { carapace: '#8a7a5a', abdomen: '#6a5a40', legs: '#8a7a5a', accent: '#3a3020', accentAt: 'knee', pattern: 'chevron', patternColor: '#3a3020' },
    adult: { carapace: '#5f6b3c', abdomen: '#4a4a30', legs: '#5a6040', accent: '#e07a3a', accentAt: 'tip', pattern: 'chevron', patternColor: '#c8622c' },
  },
  {
    id: 'regalis', name: '인디언 오너멘탈', sci: 'Poecilotheria regalis', kind: 'arboreal', legSpanCm: 18, growth: 0.9, speed: 1.6, appetite: 1.2, temper: 'defensive', walk: 'dart',
    desc: '회색·흰색·검정의 정교한 무늬에 노란 다리 띠. 나무 구멍에 거미줄을 쳐요.',
    sling: { carapace: '#9a9890', abdomen: '#8a8680', legs: '#9a9890', accent: '#3a3834', accentAt: 'knee', pattern: 'chevron', patternColor: '#2a2826' },
    adult: { carapace: '#a8a49a', abdomen: '#7a766e', legs: '#8e8a82', accent: '#e8d050', accentAt: 'knee', pattern: 'chevron', patternColor: '#1a1a1a' },
  },
  {
    id: 'irminia', name: '베네수엘라 선타이거', sci: 'Psalmopoeus irminia', kind: 'arboreal', legSpanCm: 15, growth: 0.9, speed: 1.5, appetite: 1.3, temper: 'skittish', walk: 'dart',
    desc: '새까만 몸에 주황 호랑이 줄무늬. 성체가 될수록 무늬가 선명해져요.',
    sling: { carapace: '#5a4a3a', abdomen: '#4a3a2e', legs: '#5a4a3a', accent: '#c8702a', accentAt: 'knee', pattern: 'stripe', patternColor: '#c8702a' },
    adult: { carapace: '#1e1c1c', abdomen: '#1e1a18', legs: '#1c1a1a', accent: '#f08020', accentAt: 'knee', pattern: 'stripe', patternColor: '#e07020' },
  },
  {
    id: 'pulchra', name: '브라질리안 블랙', sci: 'Grammostola pulchra', kind: 'terrestrial', legSpanCm: 18, growth: 2.0, speed: 0.6, appetite: 0.7, temper: 'calm', walk: 'plod',
    desc: '칠흑같이 새까만 벨벳 몸. 아주 순하고 아주 천천히 자라요. 오래 살아요.',
    sling: { carapace: '#6a5e56', abdomen: '#4a3e38', legs: '#6a5e56', accent: '#3a322c', accentAt: 'knee', pattern: 'spot', patternColor: '#2a221e' },
    adult: { carapace: '#1c1c20', abdomen: '#141416', legs: '#1a1a1e', accent: '#2e2e36', accentAt: 'knee', pattern: 'none', patternColor: '#000000' },
  },
  {
    id: 'rosea', name: '칠리안 로즈', sci: 'Grammostola rosea', kind: 'terrestrial', legSpanCm: 14, growth: 1.9, speed: 0.6, appetite: 0.5, temper: 'calm', walk: 'plod',
    desc: '분홍빛 털이 덮인 등갑. 순하지만 몇 달씩 단식하는 고집쟁이예요.',
    sling: { carapace: '#a08070', abdomen: '#7a6050', legs: '#9a7a6a', accent: '#5a4436', accentAt: 'knee', pattern: 'spot', patternColor: '#3a2a20' },
    adult: { carapace: '#b07a70', abdomen: '#6a4a40', legs: '#5a4038', accent: '#c89080', accentAt: 'knee', pattern: 'none', patternColor: '#000000' },
  },
  {
    id: 'geniculata', name: '브라질리안 화이트니', sci: 'Acanthoscurria geniculata', kind: 'terrestrial', legSpanCm: 20, growth: 0.9, speed: 1.1, appetite: 1.5, temper: 'kicker', walk: 'steady',
    desc: '검은 다리에 굵은 흰 띠. 크고 빨리 자라며 먹성이 엄청나요.',
    sling: { carapace: '#8a7a68', abdomen: '#6a5a4a', legs: '#8a7a68', accent: '#d8d0c0', accentAt: 'knee', pattern: 'spot', patternColor: '#2a2018' },
    adult: { carapace: '#2a2624', abdomen: '#24201c', legs: '#1e1c1c', accent: '#f0f0ea', accentAt: 'knee', pattern: 'none', patternColor: '#000000' },
  },
  {
    id: 'parahybana', name: '살몬 핑크 버드이터', sci: 'Lasiodora parahybana', kind: 'terrestrial', legSpanCm: 25, growth: 0.8, speed: 1.0, appetite: 1.5, temper: 'kicker', walk: 'steady',
    desc: '다리 25cm까지 크는 초대형종. 갈색 몸에 연어빛 분홍 털. 정말 빨리 커요.',
    sling: { carapace: '#9a8470', abdomen: '#7a6450', legs: '#9a8470', accent: '#c8a090', accentAt: 'knee', pattern: 'spot', patternColor: '#3a2a20' },
    adult: { carapace: '#6a5444', abdomen: '#4a3a30', legs: '#5a4638', accent: '#e8a090', accentAt: 'knee', pattern: 'none', patternColor: '#000000' },
  },
  {
    id: 'albopilosus', name: '커리 헤어', sci: 'Tliltocatl albopilosus', kind: 'terrestrial', legSpanCm: 15, growth: 1.3, speed: 0.7, appetite: 0.9, temper: 'kicker', walk: 'plod',
    desc: '금빛 곱슬 털로 덮인 복슬복슬한 몸. 순하고 키우기 쉬워요.',
    sling: { carapace: '#a08a6a', abdomen: '#8a7458', legs: '#a08a6a', accent: '#5a4a34', accentAt: 'knee', pattern: 'spot', patternColor: '#3a2a1c' },
    adult: { carapace: '#4e3e30', abdomen: '#3e3026', legs: '#4a3a2c', accent: '#d8b878', accentAt: 'tip', pattern: 'spot', patternColor: '#c8a868' },
  },
  {
    id: 'hapalopus', name: '펌킨 패치', sci: 'Hapalopus sp. Colombia', kind: 'terrestrial', legSpanCm: 6, growth: 0.7, speed: 1.3, appetite: 1.2, temper: 'skittish', walk: 'dart',
    desc: '다리 6cm 남짓한 초소형종. 까만 배에 호박색 무늬. 빨리 커요.',
    sling: { carapace: '#6a5a4a', abdomen: '#4a3e34', legs: '#6a5a4a', accent: '#c8803a', accentAt: 'knee', pattern: 'spot', patternColor: '#c8803a' },
    adult: { carapace: '#2a2622', abdomen: '#1e1a18', legs: '#3a3430', accent: '#e0a050', accentAt: 'knee', pattern: 'spot', patternColor: '#e0802a' },
  },
  {
    id: 'muticus', name: '킹 바분', sci: 'Pelinobius muticus', kind: 'fossorial', legSpanCm: 20, growth: 1.6, speed: 0.9, appetite: 0.8, temper: 'defensive', walk: 'plod',
    desc: '녹슨 주황빛 벨벳 몸의 대형 바분. 깊게 굴을 파고, 위협하면 쉭쉭 소리를 내요.',
    sling: { carapace: '#a07850', abdomen: '#8a6440', legs: '#a07850', accent: '#5a3c20', accentAt: 'knee', pattern: 'none', patternColor: '#000000' },
    adult: { carapace: '#9a6232', abdomen: '#7a4a26', legs: '#8a5a30', accent: '#5a3418', accentAt: 'knee', pattern: 'none', patternColor: '#000000' },
  },
  {
    id: 'fimbriatus', name: '인디언 바이올렛', sci: 'Chilobrachys fimbriatus', kind: 'fossorial', legSpanCm: 15, growth: 0.8, speed: 1.6, appetite: 1.3, temper: 'defensive', walk: 'dart',
    desc: '보랏빛 도는 회청색 몸. 굴을 거미줄로 덮어요. 빠르고 예민해요.',
    sling: { carapace: '#7a7268', abdomen: '#5e564e', legs: '#7a7268', accent: '#3a342e', accentAt: 'knee', pattern: 'chevron', patternColor: '#3a322a' },
    adult: { carapace: '#646a80', abdomen: '#3e3c46', legs: '#6a6a86', accent: '#2a2a3a', accentAt: 'knee', pattern: 'chevron', patternColor: '#26242c' },
  },
  {
    id: 'balfouri', name: '소코트라 블루 바분', sci: 'Monocentropus balfouri', kind: 'fossorial', legSpanCm: 14, growth: 0.8, speed: 1.3, appetite: 1.1, temper: 'defensive', walk: 'steady',
    desc: '파란 다리, 회색 등갑, 줄무늬 배. 바분치고 순하고 거미줄을 많이 쳐요.',
    sling: { carapace: '#8a7a6a', abdomen: '#6e5e4e', legs: '#8a7a6a', accent: '#3a3028', accentAt: 'knee', pattern: 'stripe', patternColor: '#3a2a20' },
    adult: { carapace: '#8e8e96', abdomen: '#6a5040', legs: '#4a70c0', accent: '#2a3a80', accentAt: 'knee', pattern: 'stripe', patternColor: '#3a2a20' },
  },
];

export const SPECIES_LIST = list;
export const SPECIES: Record<string, Species> = Object.fromEntries(list.map((s) => [s.id, s]));
