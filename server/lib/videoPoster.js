const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const SUFFIX = '.poster.jpg';
// The demuxer is forced from the extension: left to probe the content, ffmpeg would follow a playlist or concat
// script hidden in an uploaded "video" to local files and other hosts.
const DEMUXER = { '.mp4': 'mov', '.m4v': 'mov', '.mov': 'mov', '.webm': 'matroska', '.ogv': 'ogg' };
const VIDEO_EXT = new Set(Object.keys(DEMUXER));
const pending = new Map();
const BUNDLED = path.join(__dirname, '..', '..', 'runtime', 'ffmpeg', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
let ffmpegMissing = false;
// A channel full of videos asks for all its posters at once; parallel ffmpeg runs stall the server.
let queue = Promise.resolve();

function ffmpegBin() {
  return fs.existsSync(BUNDLED) ? BUNDLED : 'ffmpeg';
}

function extract(src, dest) {
  if (pending.has(dest)) return pending.get(dest);
  const tmp = `${dest}.${process.pid}.tmp.jpg`;
  const p = queue.then(() => new Promise((resolve) => {
    execFile(ffmpegBin(), ['-y', '-v', 'error', '-protocol_whitelist', 'file', '-f', DEMUXER[path.extname(src).toLowerCase()], '-ss', '0.1', '-i', src, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '5', tmp],
      { timeout: 15000, windowsHide: true }, (err) => {
        if (err) {
          if (err.code === 'ENOENT') ffmpegMissing = true;
          fs.unlink(tmp, () => {});
          return resolve(false);
        }
        fs.rename(tmp, dest, (e) => resolve(!e));
      });
  })).finally(() => pending.delete(dest));
  queue = p;
  pending.set(dest, p);
  return p;
}

function posterMiddleware(root) {
  const base = path.resolve(root);
  return async (req, res, next) => {
    if (!req.path.endsWith(SUFFIX)) return next();
    let rel;
    try { rel = decodeURIComponent(req.path); } catch { return next(); }
    const dest = path.resolve(base, '.' + rel);
    if (!dest.startsWith(base + path.sep) || /^\/dm-/.test(rel)) return next();
    const src = dest.slice(0, -SUFFIX.length);
    if (!VIDEO_EXT.has(path.extname(src).toLowerCase())) return next();
    if (!fs.existsSync(dest)) {
      if (ffmpegMissing || !fs.existsSync(src)) return res.sendStatus(404);
      if (!(await extract(src, dest))) return res.sendStatus(404);
    }
    res.set('Cache-Control', 'public, max-age=86400').type('image/jpeg').sendFile(dest);
  };
}

module.exports = { posterMiddleware, SUFFIX };
