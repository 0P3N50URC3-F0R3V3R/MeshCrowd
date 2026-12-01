export function staysInSiteFrame(url, appOrigin) {
  try {
    const u = new URL(url);
    return u.origin === appOrigin && u.pathname.startsWith('/site/');
  } catch { return false; }
}
