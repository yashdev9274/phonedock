use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::os::unix::fs::OpenOptionsExt;
use std::path::PathBuf;
use std::time::{Duration, Instant};

use base64::prelude::{Engine, BASE64_URL_SAFE_NO_PAD};
use serde::{Deserialize, Serialize};

use crate::crypto::{random, Key};
use crate::PROTOCOL_VERSION;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Phone {
    pub id: String,
    pub name: String,
    key: String,
}

impl Phone {
    pub fn new(id: String, name: String, key: &Key) -> Self {
        Self { id, name, key: BASE64_URL_SAFE_NO_PAD.encode(key) }
    }

    pub fn key(&self) -> Option<Key> {
        BASE64_URL_SAFE_NO_PAD.decode(&self.key).ok()?.try_into().ok()
    }
}

#[derive(Debug, Serialize, Deserialize)]
struct Saved {
    id: String,
    phones: Vec<Phone>,
}

/// This Mac's ID and the phones it is paired with, in a file only this user can read.
#[derive(Debug)]
pub struct PhoneStore {
    path: PathBuf,
    saved: Saved,
}

impl PhoneStore {
    pub fn default_path() -> PathBuf {
        let home = std::env::var_os("HOME").map(PathBuf::from).unwrap_or_default();
        home.join("Library/Application Support/com.phonedock.helper/phones.json")
    }

    pub fn load(path: PathBuf) -> io::Result<Self> {
        match fs::read(&path) {
            Ok(bytes) => Ok(Self { path, saved: serde_json::from_slice(&bytes)? }),
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                let store = Self { path, saved: Saved { id: new_id(), phones: Vec::new() } };
                store.save()?;
                Ok(store)
            }
            Err(error) => Err(error),
        }
    }

    pub fn mac_id(&self) -> &str {
        &self.saved.id
    }

    pub fn phones(&self) -> &[Phone] {
        &self.saved.phones
    }

    pub fn get(&self, id: &str) -> Option<&Phone> {
        self.saved.phones.iter().find(|phone| phone.id == id)
    }

    pub fn add(&mut self, phone: Phone) -> io::Result<()> {
        self.saved.phones.retain(|other| other.id != phone.id);
        self.saved.phones.push(phone);
        self.save()
    }

    pub fn remove(&mut self, id: &str) -> io::Result<()> {
        self.saved.phones.retain(|phone| phone.id != id);
        self.save()
    }

    fn save(&self) -> io::Result<()> {
        if let Some(folder) = self.path.parent() {
            fs::create_dir_all(folder)?;
        }
        let temporary = self.path.with_extension("tmp");
        let _ = fs::remove_file(&temporary);
        let mut file = OpenOptions::new().write(true).create_new(true).mode(0o600).open(&temporary)?;
        file.write_all(&serde_json::to_vec_pretty(&self.saved)?)?;
        file.sync_all()?;
        fs::rename(&temporary, &self.path)
    }
}

pub fn new_id() -> String {
    random::<8>().iter().map(|byte| format!("{byte:02x}")).collect()
}

/// A pairing key that works for one phone, for a short time.
#[derive(Debug, Clone)]
pub struct Pairing {
    pub key: Key,
    expires: Instant,
}

impl Pairing {
    pub const LIFETIME: Duration = Duration::from_secs(120);

    pub fn new(lifetime: Duration) -> Self {
        Self { key: random(), expires: Instant::now() + lifetime }
    }

    pub fn is_valid(&self) -> bool {
        Instant::now() < self.expires
    }

    pub fn url(&self, mac_id: &str, mac_name: &str) -> String {
        let name: String = mac_name
            .bytes()
            .map(|byte| match byte {
                b'a'..=b'z' | b'A'..=b'Z' | b'0'..=b'9' | b'-' | b'_' | b'.' => (byte as char).to_string(),
                _ => format!("%{byte:02X}"),
            })
            .collect();
        let key = BASE64_URL_SAFE_NO_PAD.encode(self.key);
        format!("phonedock://pair?v={PROTOCOL_VERSION}&id={mac_id}&name={name}&key={key}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;

    #[test]
    fn remembers_phones_in_a_private_file() {
        let folder = std::env::temp_dir().join(format!("dock-core-phones-{}", std::process::id()));
        let path = folder.join("phones.json");
        let mut store = PhoneStore::load(path.clone()).unwrap();
        store.add(Phone::new("p1".into(), "Old name".into(), &[1; 32])).unwrap();
        store.add(Phone::new("p1".into(), "Pixel".into(), &[2; 32])).unwrap();

        let loaded = PhoneStore::load(path.clone()).unwrap();
        assert_eq!(loaded.mac_id(), store.mac_id());
        assert_eq!(loaded.phones().len(), 1);
        assert_eq!(loaded.get("p1").unwrap().key(), Some([2; 32]));
        assert_eq!(fs::metadata(&path).unwrap().permissions().mode() & 0o777, 0o600);

        store.remove("p1").unwrap();
        assert!(PhoneStore::load(path).unwrap().phones().is_empty());
        fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn pairing_expires_and_its_url_is_escaped() {
        assert!(!Pairing::new(Duration::ZERO).is_valid());
        let pairing = Pairing::new(Pairing::LIFETIME);
        assert!(pairing.is_valid());
        let url = pairing.url("abc", "yash’s Mac & co");
        assert!(url.starts_with("phonedock://pair?v=1&id=abc&name=yash%E2%80%99s%20Mac%20%26%20co&key="));
    }
}
