import { contextBridge, ipcRenderer } from 'electron';

// 렌더러에 열어 주는 기능은 이것뿐
const api = {
  config: (): Promise<{ fast: boolean }> => ipcRenderer.invoke('config'),
  load: (): Promise<unknown> => ipcRenderer.invoke('load'),
  save: (json: string) => ipcRenderer.send('save', json),
  saveSync: (json: string) => ipcRenderer.sendSync('saveSync', json),
  interactive: (on: boolean) => ipcRenderer.send('interactive', on),
  status: (lines: string[]) => ipcRenderer.send('status', lines),
  onCmd: (cb: (c: string) => void) => ipcRenderer.on('cmd', (_e, c: string) => cb(c)),
};
export type TaraApi = typeof api;

contextBridge.exposeInMainWorld('tara', api);
