'use strict';

// Strings for the native update prompt. The main process has no i18n, so it follows the OS language.
const TEXT = {
  en: {
    title: 'MeshCrowd update', message: 'MeshCrowd {version} is available.', prerelease: ' (pre-release)',
    detail: 'Update now? The client will close, update and start again. Your data is kept.',
    update: 'Update', later: 'Not now', ignore: 'Ignore this version',
    downloading: 'Downloading the update…',
    failedTitle: 'Update failed', failed: 'The update could not be downloaded or verified. Nothing was changed.',
  },
  hu: {
    title: 'MeshCrowd frissítés', message: 'Elérhető a MeshCrowd {version}.', prerelease: ' (előzetes kiadás)',
    detail: 'Frissítsünk most? A kliens bezárul, frissül, majd újraindul. Az adataid megmaradnak.',
    update: 'Frissítés', later: 'Most nem', ignore: 'Ezt a verziót kihagyom',
    downloading: 'A frissítés letöltése…',
    failedTitle: 'Sikertelen frissítés', failed: 'A frissítést nem sikerült letölteni vagy ellenőrizni. Semmi sem változott.',
  },
};

function updateText(locale) { return TEXT[String(locale || '').toLowerCase().startsWith('hu') ? 'hu' : 'en']; }

module.exports = { updateText };
