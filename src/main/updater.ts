import { app, Notification, type MenuItemConstructorOptions } from 'electron';
import electronUpdater from 'electron-updater';

import { tr } from '../shared/i18n';

// 자동 업데이트: GitHub 릴리스(Bu-Du-Dak/desktop-tarantula)에서 새 버전을 받아 두고, 앱을 끌 때 설치한다.
// 받는 파일은 latest*.yml의 sha512로 확인된다. 설치본에서만 돈다 (개발 중에는 아무것도 안 함).

const CHECK_EVERY_MS = 6 * 60 * 60_000;

export function createUpdater(onChange: () => void) {
  let ready: string | null = null; // 받아 둔 새 버전
  if (!app.isPackaged) return { menu: (): MenuItemConstructorOptions[] => [] };

  const { autoUpdater } = electronUpdater;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  // 오프라인·저장소 없음 등. 메시지에 응답 헤더까지 붙어 와서 첫 줄만
  autoUpdater.on('error', (err) => console.error('[update]', String(err?.message ?? err).split('\n')[0]));
  autoUpdater.on('update-downloaded', (info) => {
    ready = info.version;
    onChange();
    if (Notification.isSupported()) new Notification({ title: 'Desktop Tarantula', body: tr.updateNote(info.version) }).show();
  });
  const check = () => void autoUpdater.checkForUpdates().catch(() => {}); // 오프라인 등은 error 이벤트로 기록만
  setTimeout(check, 15_000);
  setInterval(check, CHECK_EVERY_MS).unref();

  return {
    menu: (): MenuItemConstructorOptions[] =>
      ready ? [{ label: tr.updateMenu(ready), click: () => autoUpdater.quitAndInstall() }] : [],
  };
}
