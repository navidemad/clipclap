import { BrowserWindow } from 'electrobun/main';

const url = process.env.LAB_URL;
if (!url || !/^http:\/\/127\.0\.0\.1:\d+\//.test(url)) throw new Error('Démarre avec mesurer.py');
const win = new BrowserWindow({
  title: 'ClipClap Lab',
  url,
  renderer: 'native',
  activate: process.env.LAB_SHOW === '1',
  allowedProtocols: { views: false, appData: false },
  hidden: process.env.LAB_SHOW !== '1',
  sandbox: true,
  frame: { x: 0, y: 0, width: 1280, height: 800 },
});
if (process.platform === 'win32' && process.env.GITHUB_ACTIONS) win.showInactive();
// WKWebView peut refuser la lecture automatique d’une fenêtre masquée.
if (process.platform === 'darwin' && process.env.LAB_SHOW !== '1') {
  const timer = setInterval(() => win.webview.executeJavascript('window.playFromHost?.()'), 250);
  setTimeout(() => clearInterval(timer), 30000);
}
