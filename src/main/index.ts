import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { app, BrowserWindow, ipcMain, Menu, nativeImage, screen, Tray } from 'electron';

import { createUpdater } from './updater';

// 바탕화면 전체를 덮는 투명 창 하나. 거미·귀뚜라미·탈피 껍질 위에서만 클릭을 받고, 나머지는 뒤 창으로 통과한다.

if (!app.isPackaged && process.env.TARANTULA_USERDATA) app.setPath('userData', process.env.TARANTULA_USERDATA);
if (!app.requestSingleInstanceLock()) app.quit();

const fast = !app.isPackaged && !!process.env.TARANTULA_FAST;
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

const settings = { onTop: true, ...(readJson('settings.json') as object | null) };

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
    { label: '먹이 주기', submenu: [
      { label: '귀뚜라미', click: () => cmd('cricket') },
      { label: '밀웜', click: () => cmd('worm') },
    ] },
    { label: '깃털로 놀아 주기 (다시 누르면 넣기)', click: () => cmd('toy') },
    { label: '꾸미기', submenu: [
      { label: '코르크 은신처', click: () => cmd('cork') },
      { label: '나뭇가지', click: () => cmd('branch') },
      { label: '물그릇', click: () => cmd('water') },
      { type: 'separator' },
      { label: '꾸미기 모두 치우기', click: () => cmd('clearDecor') },
    ] },
    { label: '탈피 껍질·먹이 찌꺼기 모두 치우기', click: () => cmd('cleanMolts') },
    { label: '거미줄 걷어내기', click: () => cmd('clearWebs') },
    { type: 'separator' },
    { label: '항상 위에', type: 'checkbox', checked: settings.onTop, click: (m) => {
      settings.onTop = m.checked;
      writeJson('settings.json', JSON.stringify(settings));
      applyOnTop();
    } },
    { label: '보이기/숨기기', click: () => (win?.isVisible() ? win.hide() : win?.showInactive()) },
    { label: '사용법 보기', click: () => {
      win?.showInactive();
      cmd('tour');
    } },
    { label: '새로 입양하기…', click: () => {
      win?.showInactive();
      cmd('adopt');
    } },
    ...(app.isPackaged ? [] : [{ type: 'separator' as const }, { label: '개발: 다음 탈피', click: () => cmd('devMolt') }, { label: '개발: 수명 1분 남기기', click: () => cmd('devAge') }]),
    { type: 'separator' },
    { label: '종료', role: 'quit' },
  ]));
}

ipcMain.handle('config', () => ({ fast }));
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
  createWindow();
  updater = createUpdater(refreshTray);
  tray = new Tray(trayIcon());
  tray.setToolTip('Desktop Tarantula');
  refreshTray();
  // 해상도·Dock 위치가 바뀌면 창도 맞춘다
  screen.on('display-metrics-changed', () => win?.setBounds(screen.getPrimaryDisplay().workArea));
});
