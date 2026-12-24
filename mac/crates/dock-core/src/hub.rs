use std::collections::HashMap;
use std::io;
use std::net::{Shutdown, SocketAddr, TcpStream};
use std::process::Command;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, Instant};

use base64::prelude::{Engine, BASE64_STANDARD};
use objc2::MainThreadMarker;
use serde::Serialize;

use crate::apps::{Apps, MacApps};
use crate::crypto::{random, Direction, Key, SessionKeys};
use crate::discovery::{self, Event, Service};
use crate::phones::{Pairing, Phone, PhoneStore};
use crate::protocol::{read_frame, write_frame, FromPhone, Hello, ToPhone, MAX_FRAME, MAX_HELLO};
use crate::{AppController, AppState, Error, IconSize, PROTOCOL_VERSION};

const CONNECT_TIMEOUT: Duration = Duration::from_secs(3);
const HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(5);
const SILENCE_TIMEOUT: Duration = Duration::from_secs(30);
const WRITE_TIMEOUT: Duration = Duration::from_secs(10);
const RETRY_SECONDS: [u64; 4] = [1, 2, 4, 10];

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct PhoneStatus {
    pub id: String,
    pub name: String,
    pub connected: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Status {
    pub phones: Vec<PhoneStatus>,
    pub pairing: bool,
}

#[derive(Debug)]
enum LinkError {
    Network,
    OtherVersion,
    NotPaired,
}

impl From<io::Error> for LinkError {
    fn from(_: io::Error) -> Self {
        Self::Network
    }
}

struct Session {
    number: u64,
    outgoing: Sender<ToPhone>,
    stream: TcpStream,
}

impl Session {
    fn close(&self) {
        let _ = self.stream.shutdown(Shutdown::Both);
    }
}

struct State {
    phones: PhoneStore,
    pairing: Option<Pairing>,
    pairings_started: u64,
    services: Vec<Service>,
    dialling: Vec<String>,
    sessions: HashMap<String, Session>,
}

impl State {
    fn pairing(&self) -> Option<&Pairing> {
        self.pairing.as_ref().filter(|pairing| pairing.is_valid())
    }

    fn status(&self) -> Status {
        let phones = self.phones.phones().iter().map(|phone| PhoneStatus {
            id: phone.id.clone(),
            name: phone.name.clone(),
            connected: self.sessions.contains_key(&phone.id),
        });
        Status { phones: phones.collect(), pairing: self.pairing().is_some() }
    }
}

struct Inner {
    apps: Box<dyn Apps>,
    mac_name: String,
    state: Mutex<State>,
    changed: Condvar,
    on_change: Box<dyn Fn(Status) + Send + Sync>,
    session_numbers: AtomicU64,
}

/// Finds paired phones on the network, connects to them and answers their requests.
#[derive(Clone)]
pub struct Hub(Arc<Inner>);

enum Target {
    Service(String),
    Address(SocketAddr),
}

impl Hub {
    /// Starts everything for the menu bar app. Runs until the app quits.
    pub fn start(
        main_thread: MainThreadMarker,
        phones: PhoneStore,
        on_change: impl Fn(Status) + Send + Sync + 'static,
    ) -> Self {
        let controller = AppController::new(main_thread);
        let forward: Arc<Mutex<Option<Hub>>> = Arc::default();
        let watcher = controller.watch({
            let forward = Arc::clone(&forward);
            move |state| {
                if let Some(hub) = &*forward.lock().unwrap() {
                    hub.broadcast(state);
                }
            }
        });
        std::mem::forget(watcher);
        let hub = Self::new(MacApps::new(controller, main_thread), phones, mac_name(), on_change);
        *forward.lock().unwrap() = Some(hub.clone());
        hub.discover();
        hub
    }

    pub fn new(
        apps: impl Apps,
        phones: PhoneStore,
        mac_name: String,
        on_change: impl Fn(Status) + Send + Sync + 'static,
    ) -> Self {
        Self(Arc::new(Inner {
            apps: Box::new(apps),
            mac_name,
            state: Mutex::new(State {
                phones,
                pairing: None,
                pairings_started: 0,
                services: Vec::new(),
                dialling: Vec::new(),
                sessions: HashMap::new(),
            }),
            changed: Condvar::new(),
            on_change: Box::new(on_change),
            session_numbers: AtomicU64::new(0),
        }))
    }

    pub fn status(&self) -> Status {
        self.state().status()
    }

    /// Starts pairing and returns the text for the QR code.
    pub fn start_pairing(&self) -> String {
        self.start_pairing_for(Pairing::LIFETIME)
    }

    fn start_pairing_for(&self, lifetime: Duration) -> String {
        let pairing = Pairing::new(lifetime);
        let mut state = self.state();
        let url = pairing.url(state.phones.mac_id(), &self.0.mac_name);
        state.pairing = Some(pairing);
        state.pairings_started += 1;
        self.announce(state);
        url
    }

    pub fn stop_pairing(&self) {
        let mut state = self.state();
        state.pairing = None;
        self.announce(state);
    }

    /// Forgets a phone and cuts it off at once.
    pub fn remove_phone(&self, id: &str) -> io::Result<()> {
        let mut state = self.state();
        let removed = state.phones.remove(id);
        if let Some(session) = state.sessions.remove(id) {
            session.close();
        }
        self.announce(state);
        removed
    }

    pub fn broadcast(&self, app: AppState) {
        for session in self.state().sessions.values() {
            let _ = session.outgoing.send(ToPhone::State(app.clone().into()));
        }
    }

    /// Keeps connecting to a fixed address, for networks without Bonjour and for the emulator.
    pub fn add_address(&self, address: SocketAddr) {
        let hub = self.clone();
        thread::spawn(move || hub.keep_connected(Target::Address(address)));
    }

    fn discover(&self) {
        let hub = self.clone();
        thread::spawn(move || loop {
            let _ = discovery::browse(|event| hub.service_changed(event));
            hub.state().services.clear();
            thread::sleep(Duration::from_secs(5));
        });
    }

    fn service_changed(&self, event: Event) {
        let mut state = self.state();
        match event {
            Event::Lost(service) => state.services.retain(|other| *other != service),
            Event::Found(service) => {
                let name = service.name.clone();
                if !state.services.contains(&service) {
                    state.services.push(service);
                }
                if !state.dialling.contains(&name) {
                    state.dialling.push(name.clone());
                    let hub = self.clone();
                    thread::spawn(move || hub.keep_connected(Target::Service(name)));
                }
            }
        }
        drop(state);
        self.0.changed.notify_all();
    }

    fn keep_connected(&self, target: Target) {
        let mut failures = 0;
        loop {
            let pairings_started = self.state().pairings_started;
            let addresses = match &target {
                Target::Address(address) => Ok(vec![*address]),
                Target::Service(name) => {
                    let mut state = self.state();
                    let Some(service) = state.services.iter().find(|service| service.name == *name).cloned()
                    else {
                        state.dialling.retain(|other| other != name);
                        return;
                    };
                    drop(state);
                    discovery::resolve(&service, HANDSHAKE_TIMEOUT)
                }
            };
            let result =
                addresses.map_err(LinkError::from).and_then(|addresses| self.connect(&addresses, failures));
            let retry = match result {
                Ok(()) => {
                    failures = 0;
                    Some(RETRY_SECONDS[0])
                }
                Err(LinkError::Network) => {
                    let pairing = self.state().pairing().is_some();
                    let wait = if pairing { 0 } else { failures.min(RETRY_SECONDS.len() - 1) };
                    failures += 1;
                    Some(RETRY_SECONDS[wait])
                }
                Err(LinkError::NotPaired | LinkError::OtherVersion) => None,
            };
            self.pause(&target, pairings_started, retry.map(Duration::from_secs));
        }
    }

    /// Waits before the next try. Ends early when pairing starts or the phone goes away.
    fn pause(&self, target: &Target, pairings_started: u64, wait: Option<Duration>) {
        let deadline = wait.map(|wait| Instant::now() + wait);
        let mut state = self.state();
        loop {
            let gone = match target {
                Target::Service(name) => !state.services.iter().any(|service| service.name == *name),
                Target::Address(_) => false,
            };
            let left = deadline.map(|deadline| deadline.saturating_duration_since(Instant::now()));
            if gone || state.pairings_started != pairings_started || left == Some(Duration::ZERO) {
                return;
            }
            state = match left {
                Some(left) => self.0.changed.wait_timeout(state, left).unwrap().0,
                None => self.0.changed.wait(state).unwrap(),
            };
        }
    }

    fn connect(&self, addresses: &[SocketAddr], attempt: usize) -> Result<(), LinkError> {
        let mut stream = addresses
            .iter()
            .find_map(|address| TcpStream::connect_timeout(address, CONNECT_TIMEOUT).ok())
            .ok_or(LinkError::Network)?;
        stream.set_nodelay(true)?;
        stream.set_read_timeout(Some(HANDSHAKE_TIMEOUT))?;
        stream.set_write_timeout(Some(WRITE_TIMEOUT))?;

        let hello = Hello {
            v: PROTOCOL_VERSION,
            id: self.state().phones.mac_id().to_string(),
            nonce: BASE64_STANDARD.encode(random::<32>()),
        };
        let hello = serde_json::to_vec(&hello).expect("a hello is valid JSON");
        write_frame(&mut stream, &hello)?;
        let phone_hello = read_frame(&mut stream, MAX_HELLO)?;
        let phone: Hello = serde_json::from_slice(&phone_hello).map_err(|_| LinkError::Network)?;
        if phone.v != PROTOCOL_VERSION {
            return Err(LinkError::OtherVersion);
        }

        let (key, pairing) = self.key_for(&phone.id, attempt).ok_or(LinkError::NotPaired)?;
        let SessionKeys { mut mac_to_phone, mut phone_to_mac } =
            SessionKeys::derive(&key, &hello, &phone_hello);
        send(&mut stream, &mut mac_to_phone, &ToPhone::Ready { name: self.0.mac_name.clone() })?;
        let FromPhone::Ready { name } = receive(&mut stream, &mut phone_to_mac)? else {
            return Err(LinkError::Network);
        };

        stream.set_read_timeout(Some(SILENCE_TIMEOUT))?;
        let (outgoing, queue) = channel();
        let number = self.0.session_numbers.fetch_add(1, Ordering::Relaxed);
        let session = Session { number, outgoing: outgoing.clone(), stream: stream.try_clone()? };
        self.begin(&phone.id, name, &key, pairing, session)?;

        let mut writer = stream.try_clone()?;
        thread::spawn(move || {
            write_queue(&mut writer, &mut mac_to_phone, queue);
            let _ = writer.shutdown(Shutdown::Both);
        });
        while let Ok(request) = receive(&mut stream, &mut phone_to_mac) {
            self.handle(request, &outgoing);
        }
        let _ = stream.shutdown(Shutdown::Both);
        self.end(&phone.id, number);
        Ok(())
    }

    /// While pairing, a phone may still hold its old key, so tries alternate between the two.
    fn key_for(&self, phone: &str, attempt: usize) -> Option<(Key, bool)> {
        let state = self.state();
        let pairing = state.pairing().map(|pairing| (pairing.key, true));
        let saved = state.phones.get(phone).and_then(Phone::key).map(|key| (key, false));
        let keys: Vec<_> = pairing.into_iter().chain(saved).collect();
        (!keys.is_empty()).then(|| keys[attempt % keys.len()])
    }

    fn begin(
        &self,
        phone: &str,
        name: String,
        key: &Key,
        pairing: bool,
        session: Session,
    ) -> Result<(), LinkError> {
        let mut state = self.state();
        if pairing {
            if !state.pairing().is_some_and(|pairing| pairing.key == *key) {
                return Err(LinkError::NotPaired);
            }
            state.pairing = None;
            state.phones.add(Phone::new(phone.to_string(), name, key))?;
        } else if state.phones.get(phone).and_then(Phone::key) != Some(*key) {
            return Err(LinkError::NotPaired);
        }
        if let Some(old) = state.sessions.insert(phone.to_string(), session) {
            old.close();
        }
        self.announce(state);
        Ok(())
    }

    fn end(&self, phone: &str, number: u64) {
        let mut state = self.state();
        if state.sessions.get(phone).is_some_and(|session| session.number == number) {
            state.sessions.remove(phone);
            self.announce(state);
        }
    }

    fn handle(&self, request: FromPhone, outgoing: &Sender<ToPhone>) {
        let apps = &self.0.apps;
        let reply = match request {
            FromPhone::Ready { .. } => return,
            FromPhone::Ping => ToPhone::Pong,
            FromPhone::ListApps { request_id } => {
                ToPhone::Apps { request_id, apps: apps.list().into_iter().map(Into::into).collect() }
            }
            FromPhone::GetIcon { request_id, id, size } => {
                let icon = IconSize::from_pixels(size)
                    .ok_or(Error::NotAllowed)
                    .and_then(|icon_size| apps.icon(&id, icon_size));
                match icon {
                    Ok(icon) => ToPhone::Icon {
                        request_id,
                        id,
                        size,
                        hash: icon.hash,
                        png: BASE64_STANDARD.encode(icon.png),
                    },
                    Err(error) => ToPhone::result(request_id, Err(error)),
                }
            }
            FromPhone::Open { request_id, id } => {
                return self.run(request_id, outgoing, move |apps| apps.open(&id));
            }
            FromPhone::Hide { request_id, id } => {
                return self.run(request_id, outgoing, move |apps| apps.hide(&id));
            }
            FromPhone::Quit { request_id, id } => {
                return self.run(request_id, outgoing, move |apps| apps.quit(&id));
            }
            FromPhone::ForceQuit { request_id, id } => {
                return self.run(request_id, outgoing, move |apps| apps.force_quit(&id));
            }
        };
        let _ = outgoing.send(reply);
    }

    /// Runs a slow request on its own thread, so one waiting app does not hold up the next tap.
    fn run(
        &self,
        request_id: u64,
        outgoing: &Sender<ToPhone>,
        action: impl FnOnce(&dyn Apps) -> crate::Result<()> + Send + 'static,
    ) {
        let (hub, outgoing) = (self.clone(), outgoing.clone());
        thread::spawn(move || outgoing.send(ToPhone::result(request_id, action(&*hub.0.apps))));
    }

    fn state(&self) -> MutexGuard<'_, State> {
        self.0.state.lock().unwrap()
    }

    fn announce(&self, state: MutexGuard<'_, State>) {
        let status = state.status();
        drop(state);
        self.0.changed.notify_all();
        (self.0.on_change)(status);
    }
}

fn mac_name() -> String {
    let output = Command::new("/usr/sbin/scutil").args(["--get", "ComputerName"]).output();
    let name = output.map(|output| String::from_utf8_lossy(&output.stdout).trim().to_string());
    name.ok().filter(|name| !name.is_empty()).unwrap_or_else(|| "Mac".to_string())
}

fn send(stream: &mut TcpStream, direction: &mut Direction, message: &ToPhone) -> io::Result<()> {
    let bytes = serde_json::to_vec(message)?;
    write_frame(stream, &direction.seal(&bytes))
}

fn receive(stream: &mut TcpStream, direction: &mut Direction) -> io::Result<FromPhone> {
    let sealed = read_frame(stream, MAX_FRAME)?;
    let bytes = direction.open(&sealed).ok_or(io::ErrorKind::InvalidData)?;
    Ok(serde_json::from_slice(&bytes)?)
}

fn write_queue(stream: &mut TcpStream, direction: &mut Direction, queue: Receiver<ToPhone>) {
    for message in queue {
        if send(stream, direction, &message).is_err() {
            return;
        }
    }
}

#[cfg(test)]
mod tests;
