'use strict';

const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

// A small window with a progress bar for the download that runs before the client closes. Closing it
// only hides the progress; the download goes on.
function showDownloadWindow(BrowserWindow, text) {
  const win = new BrowserWindow({
    width: 380, height: 150, useContentSize: true, resizable: false, maximizable: false, fullscreenable: false,
    autoHideMenuBar: true, title: text.title, webPreferences: { sandbox: true },
  });
  win.setMenu(null);
  const html = `<!doctype html><meta charset="utf-8"><title>${escape(text.title)}</title>
    <body style="margin:0;padding:26px 24px;background:#2b2d31;color:#f2f3f5;font:14px 'Segoe UI',sans-serif">
    <div id="t">${escape(text.downloading)}</div><progress id="p" max="100" style="width:100%;height:14px;margin-top:14px;accent-color:#0d9488"></progress></body>`;
  let shown = -1;
  const loaded = win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`).catch(() => {});
  return {
    set(fraction) {
      const percent = Math.floor(Math.min(1, fraction) * 100);
      if (percent === shown) return;
      shown = percent;
      loaded.then(() => {
        if (win.isDestroyed()) return;
        win.webContents.executeJavaScript(`document.getElementById('p').value=${percent};document.getElementById('t').textContent=${JSON.stringify(`${text.downloading} ${percent}%`)}`).catch(() => {});
      });
    },
    close() { if (!win.isDestroyed()) win.destroy(); },
  };
}

module.exports = { showDownloadWindow };
