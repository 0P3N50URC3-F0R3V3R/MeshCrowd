// Drives the Android app's debuggable WebView over CDP; taps go through adb so the recording shows them.
import { adb, sh } from './droid.mjs';
import { sleep } from './lib.mjs';

const PORT = 9333;

export async function attach() {
  const pid = sh('pidof com.meshcrowd.app').trim();
  adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
  const page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((p) => p.type === 'page');
  const offsetY = JSON.parse(page.description).screenY;
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); pending.get(m.id)?.(m); pending.delete(m.id); };
  const send = (method, params) => new Promise((res) => { pending.set(++id, res); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;

  // Finds a visible element by CSS selector, optionally narrowed by its text; returns screen pixels.
  const locate = (sel, text) => js(`(() => {
    const els = [...document.querySelectorAll(${JSON.stringify(sel)})].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width && r.height && getComputedStyle(e).visibility !== 'hidden' && (${JSON.stringify(text || '')} === '' || e.textContent.includes(${JSON.stringify(text || '')}));
    });
    const el = els[0]; if (!el) return null;
    let r = el.getBoundingClientRect();
    if (r.top < 60 || r.bottom > innerHeight - 70) { el.scrollIntoView({ block: 'center' }); r = el.getBoundingClientRect(); }
    return { x: (r.left + r.width / 2) * devicePixelRatio, y: (r.top + Math.min(r.height / 2, 30)) * devicePixelRatio };
  })()`);

  const tap = async (sel, text, pause = 1600) => {
    for (let i = 0; i < 10; i++) {
      const p = await locate(sel, text);
      if (p) { sh(`input tap ${Math.round(p.x)} ${Math.round(p.y + offsetY)}`); await sleep(pause); return; }
      await sleep(500);
    }
    throw new Error(`no element ${sel} ${text || ''}`);
  };
  const type = async (sel, text, pause = 900) => {
    await tap(sel, '', 500);
    await js(`document.querySelector(${JSON.stringify(sel)}).focus()`);
    for (const ch of text) { await send('Input.insertText', { text: ch }); await sleep(35); }
    await sleep(pause);
  };
  return { js, tap, type, locate, send, close: () => ws.close() };
}
