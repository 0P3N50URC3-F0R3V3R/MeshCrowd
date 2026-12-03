// Which status line the Android push selector shows, from the app's settings.
export function pushStatusKey(s) {
  if (s.pushProvider === 'google') {
    if (s.pushError === 'device') return 'm.pushGoogleNoDevice';
    if (s.pushError === 'server') return 'm.pushGoogleNoServer';
    return s.googleRegistered ? 'm.pushOn' : 'm.pushGoogleWaiting';
  }
  if (s.pushProvider === 'unifiedpush') return s.pushRegistered ? 'm.pushOn' : 'm.pushWaiting';
  return 'm.pushOff';
}
