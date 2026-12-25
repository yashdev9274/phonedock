import CryptoKit
import Foundation

/// One direction of an encrypted connection. The counter makes every frame valid once, in order.
struct Direction {
  private static let tagLength = 16

  private let key: SymmetricKey
  private var counter: UInt64 = 0

  init(key: SymmetricKey) {
    self.key = key
  }

  mutating func seal(_ plaintext: Data) throws -> Data {
    let box = try ChaChaPoly.seal(plaintext, using: key, nonce: nextNonce())
    return box.ciphertext + box.tag
  }

  mutating func open(_ sealed: Data) throws -> Data {
    let nonce = try nextNonce()
    let box = try ChaChaPoly.SealedBox(
      nonce: nonce,
      ciphertext: sealed.dropLast(Self.tagLength),
      tag: sealed.suffix(Self.tagLength)
    )
    return try ChaChaPoly.open(box, using: key)
  }

  private mutating func nextNonce() throws -> ChaChaPoly.Nonce {
    defer { counter += 1 }
    return try ChaChaPoly.Nonce(data: Data(count: 4) + withUnsafeBytes(of: counter.bigEndian) { Data($0) })
  }
}

struct SessionKeys {
  var macToPhone: Direction
  var phoneToMac: Direction

  init(pairingKey: Data, macHello: Data, phoneHello: Data) {
    let transcript = Data(SHA256.hash(data: macHello)) + Data(SHA256.hash(data: phoneHello))
    let salt = Data(SHA256.hash(data: transcript))
    func direction(_ info: String) -> Direction {
      Direction(
        key: HKDF<SHA256>.deriveKey(
          inputKeyMaterial: SymmetricKey(data: pairingKey),
          salt: salt,
          info: Data(info.utf8),
          outputByteCount: 32
        )
      )
    }
    macToPhone = direction("phonedock/1 mac-to-phone")
    phoneToMac = direction("phonedock/1 phone-to-mac")
  }
}
