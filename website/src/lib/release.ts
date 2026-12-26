/** The one place to change when a new version is released. */
const VERSION = '0.1.0';
const FILES = `https://github.com/yashdev9274/phonedock/releases/download/v${VERSION}`;

export const RELEASE = {
  version: VERSION,
  mac: { url: `${FILES}/DockHelper-${VERSION}.dmg`, needs: 'macOS 13 or later, 6 MB' },
  android: { url: `${FILES}/PhoneDock-${VERSION}.apk`, needs: 'Android 9 or later, 41 MB' },
};
