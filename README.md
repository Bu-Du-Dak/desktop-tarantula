<p align="center"><img src="docs/icon.png" width="128" alt="Desktop Tarantula 아이콘"></p>

# Desktop Tarantula

바탕화면을 돌아다니는 **타란튤라 다마고치**.
스파이더링(새끼)을 입양해 먹이를 주고, 탈피를 거듭하며 성체로 키우는 데스크톱 펫입니다.
도트 + 블록 느낌의 그래픽으로, 화면을 위에서 내려다보는 시점에서 거미가 돌아다닙니다.

![입양 화면](docs/picker.png)

## 설치

**Mac은 터미널에 한 줄**이면 끝납니다 (내 Mac에 맞는 최신 버전을 받아 확인 후 응용 프로그램 폴더에 설치하고 실행, 경고 창 없음):

```bash
curl -fsSL https://raw.githubusercontent.com/Bu-Du-Dak/desktop-tarantula/main/install.sh | bash
```

직접 받으려면 [Releases](../../releases/latest)에서 내 컴퓨터에 맞는 파일을 받으세요.

| 컴퓨터 | 파일 |
|---|---|
| Mac (Apple 칩, M1~M4) | `Desktop-Tarantula-<버전>-mac-arm64.dmg` |
| Mac (Intel) | `Desktop-Tarantula-<버전>-mac-x64.dmg` |
| Windows | `Desktop-Tarantula-Setup-<버전>-win-x64.exe` |

애플·마이크로소프트 정식 인증서로 서명하지 않은 앱이라 처음 열 때 경고가 뜹니다.

- **Mac**: dmg를 열어 앱을 응용 프로그램 폴더로 끌어 넣습니다. "확인되지 않은 개발자" 경고가 뜨면 앱을 오른쪽 클릭 → **열기**, 또는 시스템 설정 → 개인정보 보호 및 보안 → **그래도 열기**.
- **Windows**: "Windows의 PC 보호" 화면이 뜨면 **추가 정보** → **실행**.

실행하면 Dock·작업 표시줄이 아니라 **메뉴 막대(Windows는 작업 표시줄 오른쪽)의 거미 아이콘**으로 관리합니다.

## 키우는 법

| 할 일 | 방법 |
|---|---|
| 먹이 주기 | 거미 아이콘 → **먹이 주기** → 귀뚜라미 / 밀웜. 거미 근처에 떨어지고, 배고픈 거미가 다가가 사냥해 30초쯤 먹습니다 |
| 먹이 옮기기·빼기 | 귀뚜라미·밀웜을 **끌어서** 옮기고, **짧게 누르면** 뺍니다 |
| 탈피 껍질 치우기 | 바닥에 남은 껍질을 **클릭** |
| 거미줄 치우기 | 거미줄을 **클릭** (메뉴의 *거미줄 걷어내기*는 전부) |
| 상태 보기 | 거미를 **클릭**하거나 거미 아이콘 메뉴 맨 위 |

새 버전이 나오면 앱이 알아서 받아 두었다가, 앱을 끌 때 설치합니다 (메뉴에 *다시 시작해서 업데이트* 도 생깁니다).

투명한 부분은 클릭이 뒤 창으로 통과하니 평소 작업에는 방해되지 않습니다. *항상 위에* 를 끄면 다른 창 뒤로 갑니다.

## 이런 게 있어요

- **탈피 성장**: 먹이 횟수와 시간이 차면 탈피 전(배가 거뭇해지고 먹이 거부) → 탈피(뒤집힘) → 말랑(하얗고 먹이 금지) → 한 령 성장. 1~8령, 스파이더링 → 주버나일 → 서브어덜트 → 성체. 새끼 때 색에서 성체 색으로 서서히 바뀝니다.
- **21종, 실제 종 기반**: 나무위성 6 · 배회성 9 · 버로우성 6. 종마다 크기(앤틸리스 핑크토 기준), 성장 속도, 걸음 속도, 색이 다릅니다.
  - 나무위성: 주로 화면 위쪽에 살며 자주, 크게 실 매트를 깝니다
  - 배회성: 주로 화면 아래쪽을 돌아다닙니다
  - 버로우성: 오른쪽 아래에 굴을 파고 숨어 있다가 가까이 온 먹이에 튀어나옵니다. 가끔 나와 굴 주변을 돌다 들어가고, 사나운 종은 굴 입구에 마우스를 대면 튀어나와 위협합니다
- **종마다 다른 먹성**: 대식가(살몬 핑크 버드이터·브라질리안 화이트니·트리니다드 쉐브론 등)는 빨리 배고파지고 한 끼에 여러 마리를 빨리 먹습니다. 소식가(칠리안 로즈·브라질리안 블랙·멕시칸 레드니)는 오래 버티고 한 마리를 천천히 먹습니다.
- **종마다 다른 걸음과 성격**: 느긋한 종(로즈·골든니·레드니 등)은 몇 걸음마다 멈칫하며 걷고, 예민한 종(바분·구티·쉐브론 등)은 짧게 쏜살같이 달리다 멈춥니다. 마우스를 가까이 대면 가끔(3번에 1번꼴) 성격대로 반응합니다.
  - 겁 많음(핑크토류·쉐브론·펌킨 패치 등): 후다닥 도망쳤다가 얼어붙음
  - 사나움(구대륙 바분류·오너멘탈): 앞다리를 번쩍 들고 엄니를 드러내며 위협, 더 다가가면 내려침
  - 털 날림(신대륙 배회성 대부분): 엉덩이를 돌려 뒷다리로 배 털을 긁어 날림
  - 온순(로즈·골든니·브라질리안 블랙): 슬금슬금 피함
- **타란튤라식 거미줄**: 일반 거미처럼 뿜지 않고, 배 끝 실젖을 바닥에 대고 좌우로 흔들며 걸어 다닌 자취가 엉킨 실 매트가 됩니다. 기분 내킬 때 아무 데나 칩니다.
- **암수와 수명**: 성비는 수컷 70 : 암컷 30. 주버나일 때 탈피 껍질로 성별을 알게 됩니다.
  - 수컷: 마지막 탈피로 성숙하면 다리가 길쭉해지고 배가 작아지며, 더듬이다리 끝 생식기관과 앞다리 갈고리가 생깁니다. 수명이 짧습니다(성숙 후 약 30일).
  - 암컷: 배가 크고, 다 자라도 가끔 탈피하며 오래 삽니다(성체 후 약 1년, 느리게 크는 종일수록 더 깁니다).
  - 세상을 떠나면 데스컬 자세로 웅크리고, 영혼이 떠오른 뒤 국화 한 송이가 남습니다. 메뉴의 *새로 입양하기* 로 새 스파이더링을 맞을 수 있습니다.

<details>
<summary>종 목록</summary>

| 분류 | 종 | 학명 | 다리 최대 | 먹성 |
|---|---|---|---|---|
| 나무위성 | 앤틸리스 핑크토 | *Caribena versicolor* | 15cm | 보통 |
| | 핑크토 | *Avicularia avicularia* | 12cm | 보통 |
| | 구티 사파이어 | *Poecilotheria metallica* | 16cm | 보통 |
| | 트리니다드 쉐브론 | *Psalmopoeus cambridgei* | 18cm | 대식가 |
| | 인디언 오너멘탈 | *Poecilotheria regalis* | 18cm | 보통 |
| | 베네수엘라 선타이거 | *Psalmopoeus irminia* | 15cm | 대식가 |
| 배회성 | 멕시칸 레드니 | *Brachypelma hamorii* | 14cm | 소식가 |
| | 그린보틀 블루 | *Chromatopelma cyaneopubescens* | 14cm | 보통 |
| | 차코 골든니 | *Grammostola pulchripes* | 20cm | 보통 |
| | 브라질리안 블랙 | *Grammostola pulchra* | 18cm | 소식가 |
| | 칠리안 로즈 | *Grammostola rosea* | 14cm | 소식가 |
| | 브라질리안 화이트니 | *Acanthoscurria geniculata* | 20cm | 대식가 |
| | 살몬 핑크 버드이터 | *Lasiodora parahybana* | 25cm | 대식가 |
| | 커리 헤어 | *Tliltocatl albopilosus* | 15cm | 보통 |
| | 펌킨 패치 | *Hapalopus sp. Colombia* | 6cm | 보통 |
| 버로우성 | 오렌지 바분 | *Pterinochilus murinus* | 13cm | 대식가 |
| | 코발트 블루 | *Cyriopagopus lividus* | 13cm | 보통 |
| | 혼드 바분 | *Ceratogyrus darlingi* | 13cm | 보통 |
| | 킹 바분 | *Pelinobius muticus* | 20cm | 보통 |
| | 인디언 바이올렛 | *Chilobrachys fimbriatus* | 15cm | 대식가 |
| | 소코트라 블루 바분 | *Monocentropus balfouri* | 14cm | 보통 |

크기·성장 속도·색은 사육 자료(케어시트·포럼) 기준 대략값입니다.
</details>

## 개발

Electron + TypeScript, 그림은 캔버스에 도트를 직접 찍습니다 (거미줄만 화면 해상도로 가늘게).

```bash
nvm use            # Node 22
npm install
npm run dev        # 실행
npm run dev:fast   # 빠른 성장: 하루 = 2분
npm test
npm run dist:mac   # release/ 에 Mac dmg (arm64, x64)
npm run dist:win   # release/ 에 Windows 설치 파일
npm run release:mac   # GitHub 릴리스에 올리기 (설치한 앱이 자동 업데이트로 받아 감)
npm run release:win
```

개발 실행에서는 거미 아이콘 메뉴에 **개발: 다음 탈피**, **개발: 수명 1분 남기기** 가 생깁니다.
실제 저장 데이터를 건드리지 않으려면 `TARANTULA_USERDATA=/tmp/tara-test npm run dev`.

```
src/shared/species.ts  종 21개
src/shared/sim.ts      성장·탈피·암수·수명 규칙 (+ sim.test.ts)
src/renderer/draw.ts   도트 그리기: 거미·걸음·먹이·실 매트·굴·영혼·국화
src/renderer/main.ts   행동(배회·사냥·먹기·실 깔기·굴), 클릭·끌기, 입양 화면
src/main/index.ts      전체 화면 투명 창, 메뉴 막대, 저장
```
