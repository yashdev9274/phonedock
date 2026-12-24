use std::net::TcpListener;
use std::path::PathBuf;

use super::*;
use crate::phones::new_id;
use crate::{AppInfo, Icon, Result};

const GHOSTTY: &str = "com.mitchellh.ghostty";

#[derive(Clone, Default)]
struct FakeApps(Arc<Mutex<Vec<String>>>);

impl FakeApps {
    fn act(&self, action: &str, id: &str) -> Result<()> {
        if id != GHOSTTY {
            return Err(Error::NotFound);
        }
        self.0.lock().unwrap().push(format!("{action} {id}"));
        Ok(())
    }
}

impl Apps for FakeApps {
    fn list(&self) -> Vec<AppInfo> {
        vec![AppInfo { name: "Ghostty".into(), icon_hash: "abc".into(), can_quit: true, state: state(true) }]
    }
    fn icon(&self, id: &str, _: IconSize) -> Result<Icon> {
        self.act("icon", id)?;
        Ok(Icon { png: vec![1, 2, 3], hash: "abc".into() })
    }
    fn open(&self, id: &str) -> Result<()> {
        self.act("open", id)
    }
    fn hide(&self, id: &str) -> Result<()> {
        self.act("hide", id)
    }
    fn quit(&self, _: &str) -> Result<()> {
        thread::sleep(Duration::from_millis(300));
        Err(Error::StillRunning)
    }
    fn force_quit(&self, id: &str) -> Result<()> {
        self.act("forceQuit", id)
    }
}

fn state(running: bool) -> AppState {
    AppState { id: GHOSTTY.into(), running, active: false, hidden: false, last_used: None }
}

struct Mac {
    hub: Hub,
    apps: FakeApps,
    listener: TcpListener,
    folder: PathBuf,
}

impl Mac {
    fn new() -> Self {
        let folder = std::env::temp_dir().join(format!("dock-core-hub-{}", new_id()));
        let apps = FakeApps::default();
        let phones = PhoneStore::load(folder.join("phones.json")).unwrap();
        let hub = Hub::new(apps.clone(), phones, "Test Mac".into(), |_| ());
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        Self { hub, apps, listener, folder }
    }

    fn dial(&self) {
        self.hub.add_address(self.listener.local_addr().unwrap());
    }

    fn pair(&self) -> Key {
        self.hub.start_pairing();
        self.hub.state().pairing().unwrap().key
    }

    fn wait_for(&self, check: impl Fn(&Status) -> bool) {
        for _ in 0..100 {
            if check(&self.hub.status()) {
                return;
            }
            thread::sleep(Duration::from_millis(20));
        }
        panic!("status is {:?}", self.hub.status());
    }
}

impl Drop for Mac {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.folder);
    }
}

struct FakePhone {
    stream: TcpStream,
    keys: SessionKeys,
}

impl FakePhone {
    fn accept(mac: &Mac, id: &str, key: &Key, version: u32) -> Self {
        let (mut stream, _) = mac.listener.accept().unwrap();
        stream.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
        let mac_hello = read_frame(&mut stream, MAX_HELLO).unwrap();
        let hello = Hello { v: version, id: id.into(), nonce: BASE64_STANDARD.encode(random::<32>()) };
        let hello = serde_json::to_vec(&hello).unwrap();
        write_frame(&mut stream, &hello).unwrap();
        Self { stream, keys: SessionKeys::derive(key, &mac_hello, &hello) }
    }

    fn connect(mac: &Mac, id: &str, key: &Key) -> Self {
        let mut phone = Self::accept(mac, id, key, PROTOCOL_VERSION);
        assert_eq!(phone.read(), Some(ToPhone::Ready { name: "Test Mac".into() }));
        phone.write(&FromPhone::Ready { name: "Pixel".into() });
        phone
    }

    fn write(&mut self, message: &FromPhone) {
        let sealed = self.keys.phone_to_mac.seal(&serde_json::to_vec(message).unwrap());
        write_frame(&mut self.stream, &sealed).unwrap();
    }

    fn read(&mut self) -> Option<ToPhone> {
        let sealed = read_frame(&mut self.stream, MAX_FRAME).ok()?;
        Some(serde_json::from_slice(&self.keys.mac_to_phone.open(&sealed)?).unwrap())
    }

    fn ask(&mut self, message: &FromPhone) -> ToPhone {
        self.write(message);
        self.read().unwrap()
    }
}

fn paired() -> (Mac, FakePhone, Key) {
    let mac = Mac::new();
    let key = mac.pair();
    mac.dial();
    let phone = FakePhone::connect(&mac, "phone", &key);
    mac.wait_for(|status| status.phones.iter().any(|phone| phone.connected) && !status.pairing);
    (mac, phone, key)
}

#[test]
fn a_paired_phone_lists_and_opens_apps() {
    let (mac, mut phone, _) = paired();
    let ToPhone::Apps { request_id: 1, apps } = phone.ask(&FromPhone::ListApps { request_id: 1 }) else {
        panic!()
    };
    assert_eq!((apps[0].name.as_str(), apps[0].state.running), ("Ghostty", true));

    let reply = phone.ask(&FromPhone::Open { request_id: 2, id: GHOSTTY.into() });
    assert_eq!(reply, ToPhone::result(2, Ok(())));
    assert_eq!(*mac.apps.0.lock().unwrap(), [format!("open {GHOSTTY}")]);
}

#[test]
fn unknown_apps_and_icon_sizes_are_refused() {
    let (mac, mut phone, _) = paired();
    for id in ["com.other.app", "/bin/sh", ""] {
        let reply = phone.ask(&FromPhone::Open { request_id: 3, id: id.into() });
        assert_eq!(reply, ToPhone::result(3, Err(Error::NotFound)));
    }
    let reply = phone.ask(&FromPhone::GetIcon { request_id: 4, id: GHOSTTY.into(), size: 9999 });
    assert_eq!(reply, ToPhone::result(4, Err(Error::NotAllowed)));
    assert!(mac.apps.0.lock().unwrap().is_empty());
}

#[test]
fn a_slow_quit_does_not_block_the_next_tap() {
    let (_mac, mut phone, _) = paired();
    phone.write(&FromPhone::Quit { request_id: 5, id: GHOSTTY.into() });
    let reply = phone.ask(&FromPhone::Open { request_id: 6, id: GHOSTTY.into() });
    assert_eq!(reply, ToPhone::result(6, Ok(())));
    assert_eq!(phone.read(), Some(ToPhone::result(5, Err(Error::StillRunning))));
}

#[test]
fn state_changes_reach_the_phone() {
    let (mac, mut phone, _) = paired();
    mac.hub.broadcast(state(false));
    assert_eq!(phone.read(), Some(ToPhone::State(state(false).into())));
}

#[test]
fn a_repeated_message_closes_the_connection() {
    let (mac, mut phone, _) = paired();
    let request = serde_json::to_vec(&FromPhone::Open { request_id: 7, id: GHOSTTY.into() }).unwrap();
    let sealed = phone.keys.phone_to_mac.seal(&request);
    write_frame(&mut phone.stream, &sealed).unwrap();
    assert!(phone.read().is_some());
    write_frame(&mut phone.stream, &sealed).unwrap();
    assert_eq!(phone.read(), None);
    assert_eq!(mac.apps.0.lock().unwrap().len(), 1);
}

#[test]
fn a_phone_with_the_wrong_key_is_not_paired() {
    let mac = Mac::new();
    mac.pair();
    mac.dial();
    let mut phone = FakePhone::accept(&mac, "phone", &[9; 32], PROTOCOL_VERSION);
    assert_eq!(phone.read(), None);
    phone.write(&FromPhone::Ready { name: "Stranger".into() });
    phone.write(&FromPhone::Open { request_id: 1, id: GHOSTTY.into() });
    assert_eq!(phone.read(), None);
    assert!(mac.hub.status().phones.is_empty() && mac.hub.status().pairing);
    assert!(mac.apps.0.lock().unwrap().is_empty());
}

#[test]
fn an_unpaired_phone_or_another_version_gets_nothing() {
    let mac = Mac::new();
    mac.dial();
    assert_eq!(FakePhone::accept(&mac, "phone", &[0; 32], PROTOCOL_VERSION).read(), None);
    let key = mac.pair();
    assert_eq!(FakePhone::accept(&mac, "phone", &key, PROTOCOL_VERSION + 1).read(), None);
    assert!(mac.hub.status().phones.is_empty());
}

#[test]
fn a_pairing_code_works_once_and_expires() {
    let (mac, phone, key) = paired();
    drop(phone);
    let mut stranger = FakePhone::accept(&mac, "stranger", &key, PROTOCOL_VERSION);
    assert_eq!(stranger.read(), None);
    assert_eq!(mac.hub.status().phones.len(), 1);

    let expired = Mac::new();
    expired.hub.start_pairing_for(Duration::ZERO);
    assert!(!expired.hub.status().pairing);
    assert_eq!(expired.hub.key_for("phone", 0), None);
}

#[test]
fn reconnects_with_the_saved_key() {
    let (mac, phone, key) = paired();
    drop(phone);
    let mut again = FakePhone::connect(&mac, "phone", &key);
    assert_eq!(again.ask(&FromPhone::Ping), ToPhone::Pong);
}

#[test]
fn pairs_again_when_the_phone_lost_its_key() {
    let (mac, phone, old_key) = paired();
    let new_key = mac.pair();
    assert_ne!(old_key, new_key);
    drop(phone);
    for _ in 0..3 {
        let mut phone = FakePhone::accept(&mac, "phone", &new_key, PROTOCOL_VERSION);
        if phone.read().is_some() {
            phone.write(&FromPhone::Ready { name: "Pixel".into() });
            assert_eq!(phone.ask(&FromPhone::Ping), ToPhone::Pong);
            assert_eq!(mac.hub.status().phones.len(), 1);
            return;
        }
    }
    panic!("the new key was never used");
}

#[test]
fn removing_a_phone_cuts_it_off() {
    let (mac, mut phone, key) = paired();
    mac.hub.remove_phone("phone").unwrap();
    assert_eq!(phone.read(), None);
    assert!(mac.hub.status().phones.is_empty());
    assert_eq!(FakePhone::accept(&mac, "phone", &key, PROTOCOL_VERSION).read(), None);
}
