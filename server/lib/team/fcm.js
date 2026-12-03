'use strict';

// Google push (FCM HTTP v1) for self-built Android apps. Inactive until data/fcm-service-account.json exists.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { CONFIG_PATH } = require('../config');
const logger = require('../logger');

const TIMEOUT_MS = 8000;
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const TOKEN_RE = /^fcm:[A-Za-z0-9_:-]{20,400}$/;

const settings = {
  keyFile: path.join(path.dirname(CONFIG_PATH), 'fcm-service-account.json'),
  apiBase: 'https://fcm.googleapis.com',
};

let access = null; // { token, until }

function readKey() {
  try {
    const key = JSON.parse(fs.readFileSync(settings.keyFile, 'utf8'));
    return key.project_id && key.client_email && key.private_key && key.token_uri ? key : null;
  } catch { return null; }
}

const available = () => readKey() !== null;
const validToken = (address) => TOKEN_RE.test(address);

async function accessToken(key) {
  if (access && Date.now() < access.until) return access.token;
  const now = Math.floor(Date.now() / 1000);
  const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iss: key.client_email, scope: SCOPE, aud: key.token_uri, iat: now, exp: now + 3600 })}`;
  const assertion = `${unsigned}.${crypto.sign('RSA-SHA256', Buffer.from(unsigned), key.private_key).toString('base64url')}`;
  const res = await fetch(key.token_uri, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS),
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.access_token) throw new Error(`Google refused the service account (${res.status} ${data?.error || ''})`);
  access = { token: data.access_token, until: Date.now() + (Number(data.expires_in || 3600) - 60) * 1000 };
  return access.token;
}

async function send(address) {
  const key = readKey();
  if (!key) return 'failed';
  try {
    const res = await fetch(`${settings.apiBase}/v1/projects/${encodeURIComponent(key.project_id)}/messages:send`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { authorization: `Bearer ${await accessToken(key)}`, 'content-type': 'application/json' },
      body: JSON.stringify({ message: { token: address.slice(4), data: { t: 'wake' }, android: { priority: 'HIGH', ttl: '86400s', collapse_key: 'wake' } } }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok) return 'ok';
    if (res.status === 404 || data?.error?.details?.some((d) => d.errorCode === 'UNREGISTERED')) return 'gone';
    if (res.status === 401) access = null;
    logger.warn(`[push] Google push refused: ${res.status} ${data?.error?.status || ''}`);
  } catch (err) { logger.warn(`[push] Google push failed: ${err.message}${err.cause?.code ? ` (${err.cause.code})` : ''}`); }
  return 'failed';
}

function _reset() { access = null; }

module.exports = { settings, available, validToken, send, _reset };
