# Phone Dock protocol, version 1

How the phone and the Mac talk. Both sides must match this file and the examples in
[protocol/vectors.json](protocol/vectors.json), which the Rust and Kotlin tests both check.

## Connection

The Mac connects to the phone, because a Mac firewall can block incoming connections.

1. While the app is on screen, the phone listens on TCP port 47811 (or any free port if that one is
   taken) and announces `_phonedock._tcp` over Bonjour. The service name is the phone's ID.
2. The Mac finds the service, connects, and both sides say hello.
3. The phone closes the port when the app leaves the screen.

## Frames

Every frame is a 4-byte big-endian length followed by that many bytes. A hello is at most 1024 bytes.
Any later frame is at most 1 MiB. A longer frame closes the connection.

## Hello

The Mac sends its hello first, then the phone replies. These are the only unencrypted frames:

```json
{ "v": 1, "id": "16 hex characters", "nonce": "32 random bytes, base64" }
```

- `v` is the protocol version. If they differ, both sides stop and ask the user to update.
- `id` never changes for one Mac or phone. Each side uses it to find the key it saved when pairing.
- A side that has no key for the other closes the connection.

## Keys

```
salt         = SHA-256( SHA-256(Mac hello bytes) || SHA-256(phone hello bytes) )
mac-to-phone = HKDF-SHA-256(key = pairing key, salt, info = "phonedock/1 mac-to-phone", 32 bytes)
phone-to-mac = HKDF-SHA-256(key = pairing key, salt, info = "phonedock/1 phone-to-mac", 32 bytes)
```

Each later frame is one JSON message encrypted with ChaCha20-Poly1305 and no associated data. The
12-byte nonce is 4 zero bytes followed by an 8-byte big-endian counter. Each direction counts its own
frames from 0. A frame that was changed, repeated, dropped or reordered fails to decrypt, and that
closes the connection.

The Mac sends `ready` first and the phone answers with its own `ready`. Decrypting it proves the other
side has the key, so neither side acts on anything before that.

## Phone to Mac

| Message | Meaning |
| - | - |
| `{type: "ready", name}` | The phone's name |
| `{type: "listApps", requestId}` | Scan again and send the full list |
| `{type: "getIcon", requestId, id, size}` | `size` is 128 or 384 |
| `{type: "open", requestId, id}` | Open, or bring to the front |
| `{type: "hide", requestId, id}` | |
| `{type: "quit", requestId, id}` | Like Cmd+Q |
| `{type: "forceQuit", requestId, id}` | |
| `{type: "ping"}` | Every 10 seconds. The Mac disconnects after 30 seconds of silence |

## Mac to phone

| Message | Meaning |
| - | - |
| `{type: "ready", name}` | The Mac's name |
| `{type: "apps", requestId, apps}` | Each app is `{id, name, iconHash, canQuit, running, active, hidden, lastUsed}` |
| `{type: "icon", requestId, id, size, hash, png}` | `png` is base64 |
| `{type: "state", id, running, active, hidden, lastUsed}` | Sent whenever an app changes |
| `{type: "result", requestId, ok, error}` | Answers every other request |
| `{type: "pong"}` | |

- `lastUsed` is milliseconds since 1970, or null.
- `iconHash` changes when the app is updated. The phone only compares it.
- `error` is null, `notFound`, `stillRunning`, `notAllowed` or `failed`.
- A failed `getIcon` is answered with `result`.

No message carries a path, arguments, a URL or a shell command. An app the Mac has not listed is
`notFound`.

## Pairing

The Mac shows a QR code that works once and expires after 2 minutes:

```
phonedock://pair?v=1&id=<Mac ID>&name=<Mac name>&key=<32 random bytes, base64url without padding>
```

The phone asks the user to confirm, saves the key and starts listening. The Mac saves the key against
the phone's ID once that phone has proved it has the key.
