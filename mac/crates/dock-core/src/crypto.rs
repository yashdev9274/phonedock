use chacha20poly1305::aead::{Aead, KeyInit};
use chacha20poly1305::{ChaCha20Poly1305, Nonce};
use hkdf::Hkdf;
use sha2::{Digest, Sha256};

pub const KEY_LENGTH: usize = 32;
pub type Key = [u8; KEY_LENGTH];

const MAC_TO_PHONE: &[u8] = b"phonedock/1 mac-to-phone";
const PHONE_TO_MAC: &[u8] = b"phonedock/1 phone-to-mac";

pub fn random<const N: usize>() -> [u8; N] {
    let mut bytes = [0; N];
    getrandom::fill(&mut bytes).expect("macOS provides random bytes");
    bytes
}

/// One direction of an encrypted connection. The counter makes every frame valid once, in order.
pub struct Direction {
    cipher: ChaCha20Poly1305,
    counter: u64,
}

impl Direction {
    fn new(key: &Key) -> Self {
        Self { cipher: ChaCha20Poly1305::new(key.into()), counter: 0 }
    }

    pub fn seal(&mut self, plaintext: &[u8]) -> Vec<u8> {
        let nonce = self.next_nonce();
        self.cipher.encrypt(&nonce, plaintext).expect("frames are far below the cipher's limit")
    }

    pub fn open(&mut self, sealed: &[u8]) -> Option<Vec<u8>> {
        let nonce = self.next_nonce();
        self.cipher.decrypt(&nonce, sealed).ok()
    }

    fn next_nonce(&mut self) -> Nonce {
        let mut nonce = [0; 12];
        nonce[4..].copy_from_slice(&self.counter.to_be_bytes());
        self.counter += 1;
        nonce.into()
    }
}

pub struct SessionKeys {
    pub mac_to_phone: Direction,
    pub phone_to_mac: Direction,
}

impl SessionKeys {
    pub fn derive(key: &Key, mac_hello: &[u8], phone_hello: &[u8]) -> Self {
        let mut transcript = Sha256::new();
        transcript.update(Sha256::digest(mac_hello));
        transcript.update(Sha256::digest(phone_hello));
        let hkdf = Hkdf::<Sha256>::new(Some(&transcript.finalize()), key);
        let expand = |info: &[u8]| {
            let mut key = Key::default();
            hkdf.expand(info, &mut key).expect("32 bytes is a valid HKDF length");
            Direction::new(&key)
        };
        Self { mac_to_phone: expand(MAC_TO_PHONE), phone_to_mac: expand(PHONE_TO_MAC) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use base64::prelude::{Engine, BASE64_STANDARD};

    fn keys() -> SessionKeys {
        SessionKeys::derive(&[7; 32], b"mac", b"phone")
    }

    #[test]
    fn matches_the_shared_examples() {
        let file = concat!(env!("CARGO_MANIFEST_DIR"), "/../../../protocol/vectors.json");
        let vectors: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(file).unwrap()).unwrap();
        let bytes = |value: &serde_json::Value| BASE64_STANDARD.decode(value.as_str().unwrap()).unwrap();
        let mut keys = SessionKeys::derive(
            &bytes(&vectors["key"]).try_into().unwrap(),
            vectors["macHello"].as_str().unwrap().as_bytes(),
            vectors["phoneHello"].as_str().unwrap().as_bytes(),
        );
        for frame in vectors["frames"].as_array().unwrap() {
            let direction = match frame["direction"].as_str().unwrap() {
                "mac-to-phone" => &mut keys.mac_to_phone,
                _ => &mut keys.phone_to_mac,
            };
            assert_eq!(
                direction.seal(frame["plaintext"].as_str().unwrap().as_bytes()),
                bytes(&frame["sealed"])
            );
        }
    }

    #[test]
    fn opens_frames_in_order() {
        let (mut sender, mut receiver) = (keys().mac_to_phone, keys().mac_to_phone);
        for text in ["one", "two"] {
            assert_eq!(receiver.open(&sender.seal(text.as_bytes())).unwrap(), text.as_bytes());
        }
    }

    #[test]
    fn refuses_repeated_skipped_and_changed_frames() {
        let mut sender = keys().mac_to_phone;
        let (first, second) = (sender.seal(b"one"), sender.seal(b"two"));

        let mut repeated = keys().mac_to_phone;
        assert!(repeated.open(&first).is_some());
        assert!(repeated.open(&first).is_none());

        assert!(keys().mac_to_phone.open(&second).is_none());

        let mut changed = first.clone();
        changed[0] ^= 1;
        assert!(keys().mac_to_phone.open(&changed).is_none());
    }

    #[test]
    fn refuses_the_wrong_key_hello_or_direction() {
        let sealed = keys().mac_to_phone.seal(b"one");
        assert!(SessionKeys::derive(&[8; 32], b"mac", b"phone").mac_to_phone.open(&sealed).is_none());
        assert!(SessionKeys::derive(&[7; 32], b"mac", b"other").mac_to_phone.open(&sealed).is_none());
        assert!(keys().phone_to_mac.open(&sealed).is_none());
    }
}
