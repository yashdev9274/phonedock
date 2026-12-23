# Phone Dock: full build plan

Status: plan only, nothing is built yet. Researched on 23 December 2026. Updated the same day for a Tauri and Rust Mac app, a two-row dock, and a dock that appears by itself in landscape. The dock design follows your desk controller photo: app keys only, filling the whole screen.

## 1. What we are building

A phone app that acts as a second Dock for the MacBook. Turn the phone sideways and it becomes a deck of eight large app keys, four in each of two rows, even if you were using another app. Tap Ghostty and Ghostty opens on the Mac; long-press it to quit.

There are two programs, because a phone cannot open Mac apps by itself:

- **Phone app:** built with Expo, Android first. Shows the dock and sends taps.
- **Mac helper:** a small menu bar app built with Tauri and Rust. Lists, opens and quits apps, and tells the phone what is running.

They talk directly over your Wi-Fi. There is no server or cloud account in between.

### In version 1

- **Full-screen key deck** in landscape: 2 rows of 4 app keys, and nothing else on screen
- **Editable in settings:** which app is on each key, and how many keys are in a row
- **Automatic landscape dock:** appears when you turn the phone sideways, even while the app is in the background, and goes away when you turn it back
- Portrait screen with every installed app, plus search
- Tap to open, or bring to the front if already running
- Long-press for Quit, Hide and Force Quit (Force Quit asks first, because unsaved work is lost)
- A dot on running apps that stays correct when you open or close things on the Mac itself
- One-time pairing by QR code, then automatic reconnect

### Not in version 1

- Screen mirroring, trackpad, keyboard, volume or media controls. The knobs and round buttons in the photo are left out
- More than one page of keys
- Use away from home, more than one Mac, app stores
- iPhone. The Expo code can mostly be reused, but the automatic dock cannot (see section 7)

## 2. What the research found

### Checked on this Mac

- macOS 26.7 on Apple silicon, Node 24.3, npm 11.4, git and Apple's Command Line Tools are installed.
- **Not installed:** Rust, Java, the Android tools and full Xcode. Step 0 installs the first three. Xcode is not needed.
- A Rust test program compiled **without Xcode**, using the calls the helper needs to open, hide, quit and force quit apps. It was only used to read information, so no app was opened or closed.
- That test found **98 apps including Finder**, each with a unique bundle ID, so the bundle ID works as the app's identifier. Ghostty is `com.mitchellh.ghostty`.
- A bare Tauri menu bar app also compiled, together with the planned WebSocket, discovery, encryption and QR libraries. The first build took 48 seconds. It was not run.
- **Icons need two sizes.** At 128 px, for the portrait grid, all of them total about 1.6 MB. The dock's large keys need 384 px to look sharp, typically about 100 KB each and at most 154 KB. Only apps on the dock are fetched at that size.
- **Four keys in a row suit a phone.** On typical landscape screens each key comes out close to square, about 195 x 178 in Android's screen units (dp).
- There is no Apple signing certificate here. The helper can be signed locally for use on this Mac, but could not be shared cleanly with others.

### Tauri and Rust

- **Tauri 2.13** is current. Command Line Tools are enough for desktop-only work. [1]
- **Local signing is built in:** set `signingIdentity` to `-`. [2]
- **Hiding the Dock icon** uses Tauri's `Accessory` setting. Some people report the icon still showing in packaged builds, so step 4 checks the packaged app.
- **Tauri has no built-in way to control other apps.** That part is our own Rust code, using the `objc2-app-kit` library to call macOS directly.

### Expo and Android

- **Use Expo SDK 58**, the current stable release. SDK 59 is in beta, with the stable release planned for early January. Start on 58 and upgrade after version 1 works. [3][4]
- **Expo Go is not enough.** The automatic dock needs our own Android code, so we use our own build of the app from the start. [5]
- **Android normally stops background apps from opening a screen.** One exception is an app you have given the "Display over other apps" permission. [6]
- **Background apps get no motion sensor data** unless they run a foreground service, which shows a permanent notification. [7]
- **The service type should be `connectedDevice`.** It is meant for apps talking to another device, and it is not on Android 15's list of types that can't start after a reboot. [8][9]
- **Unencrypted connections are blocked by default** in installed Android apps. Our socket is plain `ws://` with our own encryption inside it, so the build must set `usesCleartextTraffic`. [10]
- **Android 17 adds a local network permission** for apps that target API 37. SDK 58 targets 36, so we don't need it yet. [11]
- **Discovery libraries:** `react-native-zeroconf` (0.17.7) and `@inthepocket/react-native-service-discovery` (0.3.2) both have recent releases. I found no confirmation that either works with SDK 58, so step 7 starts with a short trial.

## 3. Main design decisions

- **Tauri with Rust for the helper.** Rust does all the work: apps, icons, server, encryption and storage. The Tauri window only shows the QR code and settings, in plain HTML and TypeScript without a web framework.
- **Mac control code is separate from Tauri.** It can then be tested from the command line, without the window.
- **A small Kotlin module for the automatic dock.** It watches rotation and opens the dock. The dock itself is a normal Expo screen, so it is only written once.
- **Open the app rather than draw a floating window.** The dock needs the "Display over other apps" permission either way, but opening the real screen is much simpler than running it inside an overlay.
- **WebSocket, not plain HTTP requests.** The Mac must be able to tell the phone when something opens or closes.
- **Our own message encryption, not TLS.** React Native's WebSocket gives no simple way to trust a certificate made on your Mac. Both sides instead encrypt with a key shared through the QR code.
- **Quit is polite by default.** It behaves like Cmd+Q, so apps can still ask about unsaved work.
- **The Mac decides what is allowed.** The phone can only name an app the Mac has already listed.

## 4. Project layout

```
yd/
  dock-plan.md
  PROTOCOL.md              messages both sides agree on, with test examples
  mac/
    Cargo.toml             workspace
    crates/dock-core/      app list, icons, open/quit, encryption, server
    crates/dockctl/        command-line tester
    src-tauri/             menu bar, windows, start at login, tauri.conf.json
    ui/                    QR and settings pages (HTML and TypeScript)
  mobile/
    app.json
    app/                   screens: index (all apps), dock, pair, settings
    modules/auto-dock/     Kotlin: rotation service, open and close the dock
    src/connection/        socket, encryption, reconnect
    src/store/             app list, running state, dock keys and settings
    src/components/        DeckKey, Deck, DeckEditor, AppTile, AppGrid, ActionSheet
    src/theme/             colours, sizes and motion in one place
```

## 5. Mac helper (Tauri and Rust)

- **Libraries:** `tauri` with the tray icon feature, `objc2-app-kit`, `tokio`, `tokio-tungstenite`, `mdns-sd`, `chacha20poly1305`, `hkdf`, `sha2`, `qrcode`, and the Tauri `autostart` and `single-instance` plugins.
- **App list:** scans `/Applications`, `/System/Applications`, `~/Applications` and their subfolders, plus Finder. Rescans when a phone connects or asks.
- **Icons:** drawn at 128 px or 384 px as PNG, each with a hash so the phone knows when one changed.
- **Open and focus:** `NSWorkspace` open call with activation on.
- **Quit, Hide, Force Quit:** `terminate`, `hide` and `forceTerminate` on the running app. No Accessibility permission is needed.
- **Quit result:** waits up to 5 seconds. If the app is still open, it reports "still running", which usually means a save dialog is showing.
- **Protected apps:** Finder has no Quit option, and the helper leaves itself out of the list.
- **Live status:** listens for macOS launch, quit, hide and activate notifications. It also remembers when each app was last used, for rows set to "Recently used".
- **Threads:** macOS app calls and notifications stay on the main thread. The server runs separately and passes requests across.
- **Server:** one fixed port, also announced over Bonjour as `_phonedock._tcp`.
- **Menu bar:** connection status, Pair a Phone, Paired Phones (with Remove), Start at Login, Quit. No Dock icon.
- **Window safety:** loads only its own bundled pages, and can call only the few commands those pages need. It never receives the saved phone keys. The QR image is the one exception, since it contains the new pairing key.
- **Key storage:** a file only your user can read, in Application Support. Keychain may ask for permission after each rebuild of a locally signed app.

## 6. Phone app

- **Libraries:** Expo Router, `expo-dev-client`, `expo-camera`, `expo-secure-store`, `expo-crypto`, `expo-file-system`, `expo-image`, `expo-keep-awake`, `expo-screen-orientation`, `expo-haptics`, `expo-navigation-bar`, `expo-linear-gradient`, `expo-build-properties`, `react-native-reanimated`, `react-native-gesture-handler`, `zustand`, `@noble/ciphers`, `@noble/hashes`.
- **Pair screen:** scan the QR code, show the Mac's name, confirm.
- **Portrait screen:** search and a grid of all apps.
- **Tap feedback:** a light vibration and an "opening" state until the Mac confirms. The dot appears only when the Mac says the app is running.
- **Long-press menu:** Open, Hide, Quit, Force Quit, Put on Dock.
- **Connection states:** Connected, Reconnecting, Mac asleep or unreachable, Not paired. The last known apps stay visible but greyed out.
- **Reconnect:** immediately when the app appears, then after 1, 2, 4 and every 10 seconds.

### The dock (landscape)

```
+----------------------------------------------------------------+
| +------------+  +------------+  +------------+  +------------+ |
| |            |  |            |  |            |  |            | |
| |  Ghostty   |  |   Chrome   |  |   Slack    |  |   Figma    | |
| |     --     |  |     --     |  |            |  |            | |
| +------------+  +------------+  +------------+  +------------+ |
| +------------+  +------------+  +------------+  +------------+ |
| |            |  |            |  |            |  |            | |
| |   Xcode    |  |   Notes    |  |   Music    |  |     +      | |
| |            |  |            |  |     --     |  |            | |
| +------------+  +------------+  +------------+  +------------+ |
+----------------------------------------------------------------+
   Each key shows the app's icon. -- means running, + is an empty key.
```

- **Keys fill the whole screen.** No header, search, clock, tabs or scrolling. Android's status and navigation bars are hidden too.
- **2 rows of 4 to start with.** Key size is worked out from the screen, keeping clear of the camera cutout.
- **Tap anywhere on a key** to open the app. Long-press for the menu.
- **The screen stays on** while the dock is showing.

### Look and feel

The aim is a real piece of desk hardware, like the photo, without copying its knobs or buttons.

- **Body:** near-black matte background (`#0E0F11`), so the keys stand out and the phone's edges disappear.
- **Keys:** dark glass tiles (`#1A1C20`) with 24 dp rounded corners, a thin lighter top edge and a soft inner shadow, so they look slightly sunk into the body. The gap between keys and around the edge is 12 dp.
- **Icons:** the real Mac icon, centred, about 60% of the key height. No coloured tile behind it, so the icon gives each key its colour.
- **Running:** a short soft-white bar under the icon.
- **Front app:** a thin white ring around the key.
- **Pressed:** the key sinks to 96% size with a light vibration, then springs back.
- **Opening:** the ring pulses until the Mac confirms. If it fails, the key shakes once and says why.
- **Empty key:** a faint outline and a small plus. Tap it to choose an app.
- **Mac unreachable:** the icons fade to grey and one small line says "Mac asleep or unreachable". Nothing shows when all is well.
- **Idle:** after a minute the keys dim. The layout also shifts by a few pixels now and then, to avoid screen burn-in. The first tap still opens the app.
- **Accessibility:** every key has a spoken name and running state, and movement is reduced if Android is set that way.

### Dock settings

Settings shows a small live copy of the dock. You edit that directly.

**Keys:**

- Tap a key to choose, change or remove its app
- Drag one key onto another to swap them
- Keys per row: 3, 4, 5 or 6 (4 at first). Going down hides the extra keys but remembers them

**Automatic rows (optional):** either row can fill itself instead of using the apps you picked:

- Running apps
- Recently used apps

An automatic row skips apps already on the other row. An app keeps its key for as long as it stays in the row, so keys don't move under your finger. If there are too many apps to fit, the most recently used ones are shown.

**First use:** the dock starts with the apps running on the Mac when you pair. Any keys left over are empty.

**How it looks:** app names on or off (off at first), and icon size small, medium or large.

**When it appears:**

- Show automatically in landscape: on or off
- Only while charging: off at first
- Show over the lock screen: off at first, because anyone holding the phone could then control your Mac apps

## 7. Automatic dock in landscape

### How it works on Android

1. When you turn this on, the app explains and asks for "Display over other apps" and notifications.
2. A small foreground service starts and watches which way the phone is held. Android shows a quiet permanent notification with a Pause button.
3. The phone is held sideways for about 0.7 seconds. The service opens the dock on top of whatever you were using.
4. The dock shows the last known apps straight away, then reconnects to the Mac and updates.
5. You turn the phone upright. The dock closes and you are back in the previous app.

### Details

- **Works with auto-rotate off,** because it reads the motion sensor rather than the screen setting. Step 1 confirms this on your phone.
- **Lying flat:** Android cannot tell the direction, so the dock keeps its current state instead of flickering.
- **Closing it by hand:** Back or swipe down hides the dock until the phone has been upright again.
- **Only automatic docks close by themselves.** If you opened the app yourself, turning it upright shows the portrait screen.
- **Screen off:** nothing happens. The dock appears when the screen is on and unlocked, unless you allow it over the lock screen.
- **After a restart:** the service starts again by itself.
- **Battery:** the service only watches rotation, and only while the screen is on. The Mac connection closes when the dock is hidden, so nothing depends on JavaScript running in the background.

### The main drawback

Watching a video or playing a game sideways also triggers the dock. "Only while charging", the Pause button and closing it by hand all help. Skipping chosen apps automatically is possible, but needs Android's Usage Access permission, so it is left for later.

### iPhone

iOS does not let an app open itself from the background, whichever framework is used. An iPhone version could show the dock on rotation only while the app is already open. The nearest alternative is a widget in StandBy, the landscape charging display, with a small number of buttons.

## 8. Messages between phone and Mac

Phone to Mac:

- `listApps`: ask for the full list
- `getIcon {id, hash, size}`: ask for one icon, at 128 or 384 px
- `open {id}`, `hide {id}`, `quit {id}`, `forceQuit {id}`
- `ping`

Mac to phone:

- `apps [{id, name, iconHash, running, active, hidden, lastUsed, canQuit}]`
- `icon {id, hash, size, png}`
- `state {id, running, active, hidden, lastUsed}`: sent whenever something changes
- `result {requestId, ok, error}`: errors are `notFound`, `stillRunning`, `notAllowed`, `failed`
- `pong`

Every command carries a `requestId`, and every message a protocol version, so an outdated side can say "please update" instead of breaking. Dock settings stay on the phone and are never sent.

## 9. Pairing and security

1. "Pair a Phone" on the Mac shows a QR code with the Mac's name, addresses, port and a new random 256-bit key. It works once and expires after 2 minutes.
2. The phone saves the key in secure storage. The Mac saves it against that phone.
3. On each connection both sides exchange random values and derive fresh keys from the saved key (HKDF), one for each direction.
4. Every message is encrypted and authenticated with ChaCha20-Poly1305 and numbered. Changed, repeated or out-of-order messages close the connection.

Rules:

- No command accepts a file path, arguments, a URL or shell text.
- Unknown app IDs are refused, even from a paired phone.
- Repeated failed connections are slowed down.
- Removing a phone on the Mac cuts it off immediately.

Accepted for version 1: anyone holding your unlocked phone can open and close Mac apps, and someone who steals the saved key could decrypt traffic they had recorded earlier.

## 10. Build steps

Each step ends with something that can be checked before moving on. The automatic dock is tried first, because it is the least certain part.

### Step 0: Project setup
- Install Rust, a JDK and the Android tools.
- Start the git repo, folders and ignore rules.
- Create the Expo app with the SDK 58 template, and the Rust workspace with a blank Tauri app.
- **Done when:** both empty projects build, and our own build of the blank Expo app opens on your phone.

### Step 1: Try the automatic dock
- Build the Kotlin service and have it open a plain screen with eight blank keys.
- **Done when:** with another app open, turning the phone sideways shows the screen and turning it back returns to that app. It must also work with auto-rotate off, after swiping our app away, and after an hour in the background.

### Step 2: Control apps from the Mac
- Build the app list, icons, open, hide, quit and live status in `dock-core`.
- Build `dockctl list | open | quit | watch`.
- **Done when:** `dockctl` opens, focuses and quits Ghostty, and `watch` shows changes made by hand.

### Step 3: Connection and encryption
- Write `PROTOCOL.md`, including encryption examples both sides must match.
- Build the server, handshake and paired-phone storage.
- **Done when:** a Node test client opens Ghostty over the network, and wrong keys, repeated messages and unknown app IDs are all refused.

### Step 4: Tauri menu bar app
- Build the menu, QR window, paired phones list and Start at Login.
- Package it with local signing.
- **Done when:** the packaged app runs from a double-click with no Dock icon, shows a working QR code, and can still open and focus Ghostty.

### Step 5: First working phone app
- Build pairing, connection, the portrait grid, icons, tap to open and the long-press menu.
- **Done when:** you scan the code, tap Ghostty on the phone, and it opens on the Mac.

### Step 6: The dock and its settings
- Build the keys, all their states and the full-screen layout. Check the look on your phone before building settings.
- Build the live editor: choose, swap and remove apps, keys per row, automatic rows and appearance.
- **Done when:** eight keys fill your phone's screen with sharp icons, edits show on the dock at once, and they survive restarting the app.

### Step 7: Join it all up and install
- Connect the step 1 service to the real dock, and add its settings, the permission screens and start after reboot.
- Add icon cache, reconnect and clear error messages.
- Try both discovery libraries and keep the one that works. If neither does, add Android's own discovery service to our Kotlin module.
- Allow the plain socket, then build and install the release APK.
- **Done when:** the installed app works with the development server off, sits beside the Mac for a day, recovers from sleep without help, and finds the Mac after its address changes.

### Step 8: Final checks
- Run the full test list below, fix what fails and write a short README.

## 11. Testing

- **Automated, Mac (`cargo test`):** app scan, protocol, encryption, refused commands, quit timeout.
- **Automated, phone:** encryption against the same examples, reconnect timing, state updates, which app is on each key for every setting.
- **Automated, Kotlin:** when to show and hide, given a list of angles, including flat and quick turns.
- **By hand, on the real devices:**
  - Open, focus, hide and quit Ghostty
  - Quit an app with unsaved work and see "still running"
  - Open an app on the Mac and see the dot appear within about a second
  - Turn the phone sideways from the home screen, from another app, while locked, and during a video
  - Close the dock by hand and check it stays away until the phone has been upright
  - Turn off the "Display over other apps" permission and see a clear message
  - Restart the phone and check the automatic dock still works
  - Try 3, 4, 5 and 6 keys per row, and automatic rows with no apps and with many
  - Swap, change and remove keys, then restart the app
  - Read the dock from arm's length, in a bright room and a dark one
  - Sleep and wake the Mac; turn Wi-Fi off and on; restart the Mac; change its address
  - Try to connect with an unpaired phone, then with a removed one
  - Install or delete a Mac app and refresh
  - Leave the dock on for an hour, and the background service on for a day, and check battery and heat

## 12. Risks

- **The phone maker stops the background service.** Some brands close background apps aggressively. Step 1 finds out early; the fix is usually to exempt the app from battery limits in Android settings.
- **Android blocks the permission for apps installed from an APK.** Newer versions may need "Allow restricted settings" turned on first, on the app's info page. The permission screen explains this.
- **Google Play might reject the automatic dock.** This does not matter while you install it yourself, but it would need another look before publishing.
- **The dock is slow to appear.** If Android has closed the app, it must start fresh. Step 1 measures this.
- **An app opens on the Mac but does not come to the front.** macOS limits this in some cases, so steps 2 and 4 both check it.
- **Bonjour from Rust clashes with the Mac's own.** If `mdns-sd` misbehaves, register through macOS's Bonjour service instead.
- **The network blocks devices from seeing each other.** Common on office and guest Wi-Fi. Test early in step 3; a phone hotspot is the fallback.
- **macOS asks about the firewall or local network.** Allow it once. It may ask again after a rebuild.
- **The Mac is asleep or locked.** Asleep, it cannot be reached and the phone says so. Locked, apps may open behind the lock screen.

## 13. After version 1

1. Skip the automatic dock over chosen apps, such as YouTube
2. More pages of keys, changed with a swipe
3. Workspaces: one key opens a set of apps, such as Ghostty, browser and Slack
4. Volume, media and lock-screen buttons
5. iPhone version, with the limits in section 7
6. Use away from home, most simply through Tailscale
7. Trackpad and keyboard, which would need Accessibility permission on the Mac

## 14. Decisions for you

None of these block the start. The assumed answer is used unless you change it.

1. **When the dock appears:** assumed every time the phone is sideways, as you asked. "Only while charging" would avoid interrupting videos.
2. **Which phones:** assumed Android only for version 1. The automatic dock cannot work on iPhone.
3. **How to build the phone app:** now assumed on this Mac, because the Kotlin module will need many rebuilds and Expo's free cloud plan lists 15 Android builds a month. [12] This means installing a JDK and the Android tools.
4. **Who uses it:** assumed only you. Sharing the Mac helper would need a paid Apple Developer account.
5. **Where it works:** assumed the same Wi-Fi only.

## Sources

1. [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)
2. [Tauri macOS signing](https://v2.tauri.app/distribute/sign/macos/)
3. [Expo SDK 58 release notes](https://expo.dev/changelog/sdk-58)
4. [Expo SDK 59 beta](https://expo.dev/changelog/sdk-59-beta)
5. [Expo Go compared with development builds](https://docs.expo.dev/develop/development-builds/faq/)
6. [Android limits on opening screens from the background](https://developer.android.com/guide/components/activities/background-starts)
7. [Android sensors overview](https://developer.android.com/develop/sensors-and-location/sensors/sensors_overview)
8. [Android foreground service types](https://developer.android.com/develop/background-work/services/fgs/service-types)
9. [Android 15 behaviour changes](https://developer.android.com/about/versions/15/behavior-changes-15)
10. [expo-build-properties, SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/build-properties)
11. [Android local network permission](https://developer.android.com/privacy-and-security/local-network-permission)
12. [Expo pricing](https://expo.dev/pricing)

Library versions come from the npm and crates.io registries. Facts about this Mac come from read-only tests that did not open or close any apps. The iPhone limit, the phone-maker battery limits and the "restricted settings" step come from general platform knowledge, not from a source above.
