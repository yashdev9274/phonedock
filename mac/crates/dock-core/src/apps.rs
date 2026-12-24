use dispatch2::MainThreadBound;
use objc2::MainThreadMarker;

use crate::{AppController, AppInfo, Icon, IconSize, PendingOpen, PendingQuit, Result};

/// What a paired phone can ask for. Calls come from connection threads and may block.
pub trait Apps: Send + Sync + 'static {
    fn list(&self) -> Vec<AppInfo>;
    fn icon(&self, id: &str, size: IconSize) -> Result<Icon>;
    fn open(&self, id: &str) -> Result<()>;
    fn hide(&self, id: &str) -> Result<()>;
    fn quit(&self, id: &str) -> Result<()>;
    fn force_quit(&self, id: &str) -> Result<()>;
}

/// Passes each call to the main thread, where macOS expects it, and waits for slow results off it.
pub struct MacApps(MainThreadBound<AppController>);

impl MacApps {
    pub fn new(controller: AppController, main_thread: MainThreadMarker) -> Self {
        Self(MainThreadBound::new(controller, main_thread))
    }
}

impl Apps for MacApps {
    fn list(&self) -> Vec<AppInfo> {
        self.0.get_on_main(|apps| {
            apps.rescan();
            apps.list()
        })
    }

    fn icon(&self, id: &str, size: IconSize) -> Result<Icon> {
        self.0.get_on_main(|apps| apps.icon(id, size))
    }

    fn open(&self, id: &str) -> Result<()> {
        self.0.get_on_main(|apps| apps.open(id))?.wait(PendingOpen::TIMEOUT)
    }

    fn hide(&self, id: &str) -> Result<()> {
        self.0.get_on_main(|apps| apps.hide(id))
    }

    fn quit(&self, id: &str) -> Result<()> {
        self.0.get_on_main(|apps| apps.quit(id))?.wait(PendingQuit::TIMEOUT)
    }

    fn force_quit(&self, id: &str) -> Result<()> {
        self.0.get_on_main(|apps| apps.force_quit(id))?.wait(PendingQuit::TIMEOUT)
    }
}
