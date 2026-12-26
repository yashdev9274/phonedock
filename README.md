# Phone Dock

Turn an Android phone sideways and it becomes a dock for your Mac: tap a key to open an app, hold it to
hide or quit. The phone and the Mac talk directly over your own Wi-Fi, encrypted, with no account or
server.

You need both apps:

- **DockHelper** on a Mac with macOS 13 or later (`DockHelper-<version>.dmg`)
- **Phone Dock** on a 64-bit phone with Android 9 or later (`PhoneDock-<version>.apk`)

## Install on the Mac

1. Open the `.dmg` and drag DockHelper to Applications.
2. Open DockHelper. This build is not notarized by Apple, so macOS blocks it the first time.
3. Go to System Settings → Privacy & Security, scroll down and choose **Open Anyway**.
4. If macOS asks about devices on your local network, choose **Allow**.

DockHelper lives in the menu bar and has no Dock icon.

## Install on the phone

1. Open the `.apk` on the phone and allow your browser or file app to install it.
2. Open Phone Dock and tap **Scan code**.
3. On the Mac, choose **Pair a Phone** from the DockHelper menu, then scan the code. Both devices must be
   on the same Wi-Fi.

To make the dock appear when you turn the phone sideways, open Settings in Phone Dock, allow the three
permissions and switch on **Automatic dock**. If Android will not let you allow "Display over other
apps", open the phone's Settings → Apps → Phone Dock, tap the ⋮ menu, choose **Allow restricted
settings**, then try again.

## If they do not connect

- Use the same Wi-Fi on both. Guest and office networks often stop devices from seeing each other.
- Check System Settings → Privacy & Security → Local Network and make sure DockHelper is on.
- Keep Phone Dock open on the phone. It only listens while it is on screen.

## Develop

`dock-plan.md` explains the design and `PROTOCOL.md` the connection.

```bash
source env.sh
(cd mac && cargo test --workspace)
(cd mobile && npm install && npm run typecheck && npm test)
mobile/scripts/build-android.sh debug
```

## Release

`scripts/release.sh` builds both files into `dist/`. It needs the Android signing key in
`~/.phonedock`, which is not in this repository. **Keep a backup of that folder.** Without it, nobody
who installed the app can update it.

## License

Phone Dock is source-available under the [MIT License with the Commons Clause](LICENSE).

- **You can** clone it, run or host it yourself, change it, and share your version for free. Keep the
  `LICENSE` file with any copy.
- **You cannot** sell it, or sell a product or paid service whose value comes mostly from it, without
  permission.
- **To sell it,** ask the author first: [@yashdev9274](https://github.com/yashdev9274).

This is a summary. The `LICENSE` file is what counts.

Some files belong to others and are not covered. The app icons in `website/public/icons` and the Apple and
Android logos are trademarks of their owners, and are there only to show which apps Phone Dock works with.
The Funnel fonts in `website/src/fonts` and `website/src/og` use the SIL Open Font License.
