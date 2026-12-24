//! Everything the Mac helper does that is not a window: apps, icons, server, encryption.

mod apps;
mod catalog;
mod controller;
mod crypto;
mod discovery;
mod hub;
mod icon;
mod phones;
mod process;
mod protocol;

pub use apps::{Apps, MacApps};
pub use catalog::{Catalog, InstalledApp, FINDER_ID, HELPER_ID};
pub use controller::{AppController, AppInfo, AppState, PendingOpen, Watcher};
pub use hub::{Hub, PhoneStatus, Status};
pub use icon::{Icon, IconSize};
pub use phones::PhoneStore;
pub use process::PendingQuit;

/// Protocol version sent with every message.
pub const PROTOCOL_VERSION: u32 = 1;

/// Why a request was refused or failed. Matches the error names in the phone protocol.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Error {
    NotFound,
    StillRunning,
    NotAllowed,
    Failed(String),
}

impl std::fmt::Display for Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Error::NotFound => write!(f, "app not found"),
            Error::StillRunning => write!(f, "still running, it may be asking about unsaved work"),
            Error::NotAllowed => write!(f, "not allowed for this app"),
            Error::Failed(reason) => write!(f, "failed: {reason}"),
        }
    }
}

impl std::error::Error for Error {}

pub type Result<T> = std::result::Result<T, Error>;
