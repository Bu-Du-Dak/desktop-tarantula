import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { app, BrowserWindow, ipcMain, Menu, type MenuItem, nativeImage, screen, Tray } from 'electron';

import { guessLang, isLang, LANGS, setLang, tr, type Lang } from '../shared/i18n';
import { createUpdater } from './updater';

// 바탕화면 전체를 덮는 투명 창 하나. 거미·귀뚜라미·탈피 껍질 위에서만 클릭을 받고, 나머지는 뒤 창으로 통과한다.

if (!app.isPackaged && process.env.TARANTULA_USERDATA) app.setPath('userData', process.env.TARANTULA_USERDATA);
if (!app.requestSingleInstanceLock()) app.quit();

const fast = !app.isPackaged && !!process.env.TARANTULA_FAST;
const demo = !app.isPackaged && !!process.env.TARANTULA_DEMO;
const file = (name: string) => join(app.getPath('userData'), name);
let win: BrowserWindow | null = null;
let tray: Tray | null = null;
let status: string[] = [];
let updater: ReturnType<typeof createUpdater> = { menu: () => [] };

function readJson(name: string): unknown {
  const p = file(name);
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    renameSync(p, file(`${name}.corrupt-${Date.now()}`)); // 깨진 파일은 덮어쓰지 않고 옆으로 치운다
    return null;
  }
}
function writeJson(name: string, json: string) {
  const tmp = file(`${name}.tmp`);
  writeFileSync(tmp, json);
  renameSync(tmp, file(name)); // 쓰는 도중 꺼져도 원본은 온전하다
}

const settings: { onTop: boolean; lang?: Lang } = { onTop: true, ...(readJson('settings.json') as object | null) };
// 언어를 고르기 전부터 키우던 사람은 한국어 (그 땐 한국어뿐이었다)
if (!isLang(settings.lang) && existsSync(file('save.json'))) settings.lang = 'ko';
const saveSettings = () => writeJson('settings.json', JSON.stringify(settings));
function changeLang(l: Lang) {
  settings.lang = l;
  saveSettings();
  setLang(l);
  refreshTray();
  win?.webContents.reload(); // 렌더러는 켤 때 언어를 읽는다 (끄기 전에 저장한다)
}

function applyOnTop() {
  if (!win) return;
  win.setAlwaysOnTop(settings.onTop, 'floating');
  if (process.platform === 'darwin') win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false, skipTransformProcessType: true });
}

function createWindow() {
  win = new BrowserWindow({
    ...screen.getPrimaryDisplay().workArea,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    movable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    enableLargerThanScreen: true,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.setIgnoreMouseEvents(true, { forward: true });
  applyOnTop();
  win.once('ready-to-show', () => win?.showInactive());
  const dev = process.env.ELECTRON_RENDERER_URL;
  if (dev) win.loadURL(dev);
  else win.loadFile(join(__dirname, '../renderer/index.html'));
  win.on('closed', () => app.quit());
}

/** 데모 촬영: 이 창의 화면만 프레임으로 저장한다 (다른 창은 절대 안 찍힌다). 끝나면 frames.txt(ffmpeg concat 목록)를 남기고 종료 */
function captureDemo(dir: string, secs = 78.5, fps = 20) {
  mkdirSync(dir, { recursive: true });
  const list: string[] = [];
  let n = 0, prev = 0;
  const t0 = Date.now() + 1500; // 화면이 뜰 시간
  const shot = async () => {
    if (!win) return;
    const now = Date.now();
    if (now >= t0) {
      const img = await win.webContents.capturePage();
      const name = `f${String(n++).padStart(5, '0')}.jpg`;
      writeFileSync(join(dir, name), img.resize({ width: win.getBounds().width }).toJPEG(92));
      if (prev) list.push(`duration ${(now - prev) / 1000}`);
      list.push(`file '${name}'`);
      prev = now;
      if (now - t0 > secs * 1000) {
        writeFileSync(join(dir, 'frames.txt'), list.join('\n') + '\n');
        return app.quit();
      }
    }
    setTimeout(shot, Math.max(0, 1000 / fps - (Date.now() - now)));
  };
  shot();
}

const cmd = (c: string) => win?.webContents.send('cmd', c);

// 16x16 거미 아이콘 (메뉴 막대 밝기에 맞춰지는 템플릿 이미지)
const ICON = [
  '................', '..#..........#..', '...#........#...', '#...#..##..#...#',
  '.#...#####.#...#', '..#..######..#..', '...##########...', '.....######.....',
  '...##########...', '..#..######..#..', '.#...######...#.', '#...#.####.#...#',
  '...#..####..#...', '..#...####...#..', '.......##.......', '................',
];
function trayIcon() {
  const S = 2, n = 16 * S;
  const buf = Buffer.alloc(n * n * 4);
  ICON.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '#') for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) buf[((y * S + dy) * n + x * S + dx) * 4 + 3] = 255;
  }));
  const img = nativeImage.createFromBitmap(buf, { width: n, height: n, scaleFactor: S });
  if (process.platform === 'darwin') img.setTemplateImage(true);
  return img;
}

function refreshTray() {
  tray?.setContextMenu(Menu.buildFromTemplate([
    ...status.map((label) => ({ label, enabled: false })),
    ...updater.menu(),
    { type: 'separator' },
    { label: tr.menu.feed, submenu: [
      { label: tr.food.cricket, click: () => cmd('cricket') },
      { label: tr.food.worm, click: () => cmd('worm') },
    ] },
    { label: tr.menu.toy, click: () => cmd('toy') },
    { label: tr.menu.decorate, submenu: [
      { label: tr.decor.cork, click: () => cmd('cork') },
      { label: tr.decor.branch, click: () => cmd('branch') },
      { label: tr.decor.water, click: () => cmd('water') },
      { type: 'separator' },
      { label: tr.menu.clearDecor, click: () => cmd('clearDecor') },
    ] },
    { label: tr.menu.clean, click: () => cmd('cleanMolts') },
    { label: tr.menu.clearWebs, click: () => cmd('clearWebs') },
    { type: 'separator' },
    { label: tr.menu.onTop, type: 'checkbox', checked: settings.onTop, click: (m) => {
      settings.onTop = m.checked;
      saveSettings();
      applyOnTop();
    } },
    { label: tr.menu.showHide, click: () => (win?.isVisible() ? win.hide() : win?.showInactive()) },
    // 설치본에서만: 개발 중엔 Electron 실행 파일이 등록돼 버린다
    ...(app.isPackaged ? [{ label: tr.menu.autoStart, type: 'checkbox' as const, checked: app.getLoginItemSettings().openAtLogin, click: (m: MenuItem) => app.setLoginItemSettings({ openAtLogin: m.checked }) }] : []),
    { label: tr.menu.language, submenu: LANGS.map(([l, name]) => ({ label: name, type: 'radio' as const, checked: settings.lang === l, click: () => changeLang(l) })) },
    { label: tr.menu.howTo, click: () => {
      win?.showInactive();
      cmd('tour');
    } },
    { label: tr.menu.adopt, click: () => {
      win?.showInactive();
      cmd('adopt');
    } },
    ...(app.isPackaged ? [] : [{ type: 'separator' as const }, { label: '개발: 다음 탈피', click: () => cmd('devMolt') }, { label: '개발: 수명 1분 남기기', click: () => cmd('devAge') }]),
    { type: 'separator' },
    { label: tr.menu.quit, role: 'quit' },
  ]));
}

ipcMain.handle('config', () => ({ fast, demo, lang: settings.lang ?? null }));
ipcMain.on('setLang', (_e, l: unknown) => {
  if (isLang(l)) changeLang(l);
});
ipcMain.handle('load', () => readJson('save.json'));
ipcMain.on('save', (_e, json: unknown) => {
  if (typeof json === 'string') writeJson('save.json', json);
});
ipcMain.on('saveSync', (e, json: unknown) => {
  if (typeof json === 'string') writeJson('save.json', json);
  e.returnValue = true;
});
ipcMain.on('interactive', (_e, on: unknown) => win?.setIgnoreMouseEvents(!on, { forward: true }));
ipcMain.on('status', (_e, lines: unknown) => {
  if (!Array.isArray(lines)) return;
  status = lines.map(String);
  refreshTray();
});

app.on('web-contents-created', (_e, c) => {
  c.on('will-navigate', (e, url) => {
    if (!process.env.ELECTRON_RENDERER_URL || !url.startsWith(process.env.ELECTRON_RENDERER_URL)) e.preventDefault();
  });
  c.setWindowOpenHandler(() => ({ action: 'deny' }));
});

app.whenReady().then(() => {
  if (process.platform === 'darwin') app.dock?.hide();
  setLang(isLang(settings.lang) ? settings.lang : guessLang(app.getLocale()));
  createWindow();
  if (demo && process.env.TARANTULA_DEMO_OUT) captureDemo(process.env.TARANTULA_DEMO_OUT);
  updater = createUpdater(refreshTray);
  tray = new Tray(trayIcon());
  tray.setToolTip('Desktop Tarantula');
  refreshTray();
  // 해상도·Dock 위치가 바뀌면 창도 맞춘다
  screen.on('display-metrics-changed', () => win?.setBounds(screen.getPrimaryDisplay().workArea));
});
