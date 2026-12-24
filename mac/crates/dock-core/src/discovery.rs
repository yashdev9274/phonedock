//! Finds phones with the Mac's own Bonjour service, which keeps working when the firewall blocks
//! incoming connections to apps.

use std::ffi::{c_char, c_int, c_uchar, c_void, CStr, CString};
use std::io;
use std::net::{SocketAddr, ToSocketAddrs};
use std::ptr;
use std::time::{Duration, Instant};

const SERVICE_TYPE: &CStr = c"_phonedock._tcp";
const FLAG_ADD: u32 = 0x2;

type ServiceRef = *mut c_void;
type BrowseReply =
    extern "C" fn(ServiceRef, u32, u32, i32, *const c_char, *const c_char, *const c_char, *mut c_void);
type ResolveReply = extern "C" fn(
    ServiceRef,
    u32,
    u32,
    i32,
    *const c_char,
    *const c_char,
    u16,
    u16,
    *const c_uchar,
    *mut c_void,
);

extern "C" {
    fn DNSServiceBrowse(
        service: *mut ServiceRef,
        flags: u32,
        interface: u32,
        kind: *const c_char,
        domain: *const c_char,
        reply: BrowseReply,
        context: *mut c_void,
    ) -> i32;
    fn DNSServiceResolve(
        service: *mut ServiceRef,
        flags: u32,
        interface: u32,
        name: *const c_char,
        kind: *const c_char,
        domain: *const c_char,
        reply: ResolveReply,
        context: *mut c_void,
    ) -> i32;
    fn DNSServiceProcessResult(service: ServiceRef) -> i32;
    fn DNSServiceRefSockFD(service: ServiceRef) -> c_int;
    fn DNSServiceRefDeallocate(service: ServiceRef);
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Service {
    pub name: String,
    domain: String,
    interface: u32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Event {
    Found(Service),
    Lost(Service),
}

struct Query(ServiceRef);

impl Query {
    fn start(begin: impl FnOnce(*mut ServiceRef) -> i32) -> io::Result<Self> {
        let mut service = ptr::null_mut();
        check(begin(&mut service))?;
        Ok(Self(service))
    }

    fn process(&self, timeout: Option<Duration>) -> io::Result<()> {
        let mut poll =
            libc::pollfd { fd: unsafe { DNSServiceRefSockFD(self.0) }, events: libc::POLLIN, revents: 0 };
        let timeout = timeout.map_or(-1, |timeout| timeout.as_millis() as c_int);
        match unsafe { libc::poll(&mut poll, 1, timeout) } {
            0 => Err(io::ErrorKind::TimedOut.into()),
            count if count < 0 => {
                let error = io::Error::last_os_error();
                if error.kind() == io::ErrorKind::Interrupted {
                    Ok(())
                } else {
                    Err(error)
                }
            }
            _ => check(unsafe { DNSServiceProcessResult(self.0) }),
        }
    }
}

impl Drop for Query {
    fn drop(&mut self) {
        unsafe { DNSServiceRefDeallocate(self.0) };
    }
}

/// Reports phones appearing and disappearing. Blocks until Bonjour itself fails.
pub fn browse(mut on_event: impl FnMut(Event)) -> io::Result<()> {
    extern "C" fn reply(
        _: ServiceRef,
        flags: u32,
        interface: u32,
        error: i32,
        name: *const c_char,
        _: *const c_char,
        domain: *const c_char,
        context: *mut c_void,
    ) {
        if error != 0 {
            return;
        }
        let events = unsafe { &mut *context.cast::<Vec<Event>>() };
        let service = Service { name: text(name), domain: text(domain), interface };
        events.push(if flags & FLAG_ADD != 0 { Event::Found(service) } else { Event::Lost(service) });
    }

    let events: *mut Vec<Event> = Box::into_raw(Box::default());
    let result = (|| {
        let query = Query::start(|service| unsafe {
            DNSServiceBrowse(service, 0, 0, SERVICE_TYPE.as_ptr(), ptr::null(), reply, events.cast())
        })?;
        loop {
            query.process(None)?;
            for event in std::mem::take(unsafe { &mut *events }) {
                on_event(event);
            }
        }
    })();
    drop(unsafe { Box::from_raw(events) });
    result
}

pub fn resolve(service: &Service, timeout: Duration) -> io::Result<Vec<SocketAddr>> {
    extern "C" fn reply(
        _: ServiceRef,
        _: u32,
        _: u32,
        error: i32,
        _: *const c_char,
        host: *const c_char,
        port: u16,
        _: u16,
        _: *const c_uchar,
        context: *mut c_void,
    ) {
        if error == 0 {
            unsafe { *context.cast::<Option<(String, u16)>>() = Some((text(host), u16::from_be(port))) };
        }
    }

    let name = CString::new(service.name.as_str())?;
    let domain = CString::new(service.domain.as_str())?;
    let found: *mut Option<(String, u16)> = Box::into_raw(Box::default());
    let result: io::Result<_> = (|| {
        let query = Query::start(|query| unsafe {
            DNSServiceResolve(
                query,
                0,
                service.interface,
                name.as_ptr(),
                SERVICE_TYPE.as_ptr(),
                domain.as_ptr(),
                reply,
                found.cast(),
            )
        })?;
        let deadline = Instant::now() + timeout;
        loop {
            query.process(Some(deadline.saturating_duration_since(Instant::now())))?;
            if let Some(found) = unsafe { (*found).take() } {
                return Ok(found);
            }
        }
    })();
    drop(unsafe { Box::from_raw(found) });
    Ok(result?.to_socket_addrs()?.collect())
}

fn check(error: i32) -> io::Result<()> {
    if error == 0 {
        Ok(())
    } else {
        Err(io::Error::other(format!("Bonjour error {error}")))
    }
}

fn text(value: *const c_char) -> String {
    unsafe { CStr::from_ptr(value) }.to_string_lossy().into_owned()
}
