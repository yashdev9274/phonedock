use std::cell::RefCell;
use std::collections::HashMap;
use std::ptr::NonNull;
use std::rc::Rc;
use std::sync::mpsc::{channel, Receiver};
use std::time::{Duration, SystemTime};

use block2::RcBlock;
use objc2::rc::Retained;
use objc2::runtime::{NSObjectProtocol, ProtocolObject};
use objc2::MainThreadMarker;
use objc2_app_kit::{
    NSRunningApplication, NSWorkspace, NSWorkspaceApplicationKey,
    NSWorkspaceDidActivateApplicationNotification, NSWorkspaceDidDeactivateApplicationNotification,
    NSWorkspaceDidHideApplicationNotification, NSWorkspaceDidLaunchApplicationNotification,
    NSWorkspaceDidTerminateApplicationNotification, NSWorkspaceDidUnhideApplicationNotification,
    NSWorkspaceOpenConfiguration,
};
use objc2_foundation::{NSError, NSNotification, NSString, NSURL};

use crate::{icon, Catalog, Error, Icon, IconSize, InstalledApp, PendingQuit, Result};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AppState {
    pub id: String,
    pub running: bool,
    pub active: bool,
    pub hidden: bool,
    pub last_used: Option<SystemTime>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AppInfo {
    pub name: String,
    pub icon_hash: String,
    pub can_quit: bool,
    pub state: AppState,
}

/// An app that was asked to open. Waiting blocks, so do it away from the main thread.
#[must_use]
pub struct PendingOpen {
    done: Receiver<Result<()>>,
}

impl PendingOpen {
    pub const TIMEOUT: Duration = Duration::from_secs(15);

    pub fn wait(self, timeout: Duration) -> Result<()> {
        self.done.recv_timeout(timeout).unwrap_or_else(|_| Err(Error::Failed("macOS did not answer".into())))
    }
}

struct Shared {
    catalog: Catalog,
    last_used: HashMap<String, SystemTime>,
}

/// Lists and controls Mac apps. Lives on the main thread.
pub struct AppController {
    shared: Rc<RefCell<Shared>>,
}

impl AppController {
    pub fn new(_main_thread: MainThreadMarker) -> Self {
        let shared = Shared { catalog: Catalog::scan(), last_used: HashMap::new() };
        Self { shared: Rc::new(RefCell::new(shared)) }
    }

    pub fn rescan(&self) {
        self.shared.borrow_mut().catalog = Catalog::scan();
    }

    pub fn list(&self) -> Vec<AppInfo> {
        let shared = self.shared.borrow();
        shared
            .catalog
            .sorted()
            .into_iter()
            .map(|app| AppInfo {
                name: app.name.clone(),
                icon_hash: app.icon_hash.clone(),
                can_quit: app.can_quit(),
                state: shared.state(&app.id),
            })
            .collect()
    }

    pub fn icon(&self, id: &str, size: IconSize) -> Result<Icon> {
        let app = self.installed(id)?;
        Ok(Icon { png: icon::render(&app.path, size)?, hash: app.icon_hash })
    }

    pub fn open(&self, id: &str) -> Result<PendingOpen> {
        let app = self.installed(id)?;
        let url = NSURL::fileURLWithPath(&NSString::from_str(&app.path.to_string_lossy()));
        let configuration = NSWorkspaceOpenConfiguration::configuration();
        configuration.setActivates(true);

        let (sender, done) = channel();
        let finished = RcBlock::new(move |_app: *mut NSRunningApplication, error: *mut NSError| {
            let result = match unsafe { error.as_ref() } {
                None => Ok(()),
                Some(error) => Err(Error::Failed(error.localizedDescription().to_string())),
            };
            let _ = sender.send(result);
        });
        NSWorkspace::sharedWorkspace().openApplicationAtURL_configuration_completionHandler(
            &url,
            &configuration,
            Some(&finished),
        );
        Ok(PendingOpen { done })
    }

    pub fn hide(&self, id: &str) -> Result<()> {
        self.installed(id)?;
        for app in running(id) {
            app.hide();
        }
        Ok(())
    }

    pub fn quit(&self, id: &str) -> Result<PendingQuit> {
        self.stop(id, |app| app.terminate())
    }

    pub fn force_quit(&self, id: &str) -> Result<PendingQuit> {
        self.stop(id, |app| app.forceTerminate())
    }

    /// Calls `on_change` on the main thread whenever a listed app's state changes, until dropped.
    pub fn watch(&self, on_change: impl Fn(AppState) + 'static) -> Watcher {
        let shared = Rc::clone(&self.shared);
        let block = RcBlock::new(move |notification: NonNull<NSNotification>| {
            let notification = unsafe { notification.as_ref() };
            let Some(id) = application(notification).and_then(|app| app.bundleIdentifier()) else {
                return;
            };
            let id = id.to_string();
            let state = {
                let mut shared = shared.borrow_mut();
                if shared.catalog.get(&id).is_err() {
                    return;
                }
                if &*notification.name() == unsafe { NSWorkspaceDidActivateApplicationNotification } {
                    shared.last_used.insert(id.clone(), SystemTime::now());
                }
                shared.state(&id)
            };
            on_change(state);
        });
        let center = NSWorkspace::sharedWorkspace().notificationCenter();
        let names = unsafe {
            [
                NSWorkspaceDidLaunchApplicationNotification,
                NSWorkspaceDidTerminateApplicationNotification,
                NSWorkspaceDidHideApplicationNotification,
                NSWorkspaceDidUnhideApplicationNotification,
                NSWorkspaceDidActivateApplicationNotification,
                NSWorkspaceDidDeactivateApplicationNotification,
            ]
        };
        let observers = names.map(|name| unsafe {
            center.addObserverForName_object_queue_usingBlock(Some(name), None, None, &block)
        });
        Watcher { observers: observers.to_vec() }
    }

    fn installed(&self, id: &str) -> Result<InstalledApp> {
        self.shared.borrow().catalog.get(id).cloned()
    }

    fn stop(&self, id: &str, ask: impl Fn(&NSRunningApplication) -> bool) -> Result<PendingQuit> {
        if !self.installed(id)?.can_quit() {
            return Err(Error::NotAllowed);
        }
        let apps = running(id);
        for app in &apps {
            ask(app);
        }
        Ok(PendingQuit::new(apps.iter().map(|app| app.processIdentifier()).collect()))
    }
}

impl Shared {
    fn state(&self, id: &str) -> AppState {
        let apps = running(id);
        AppState {
            id: id.to_string(),
            running: !apps.is_empty(),
            active: apps.iter().any(|app| app.isActive()),
            hidden: !apps.is_empty() && apps.iter().all(|app| app.isHidden()),
            last_used: self.last_used.get(id).copied(),
        }
    }
}

pub struct Watcher {
    observers: Vec<Retained<ProtocolObject<dyn NSObjectProtocol>>>,
}

impl Drop for Watcher {
    fn drop(&mut self) {
        let center = NSWorkspace::sharedWorkspace().notificationCenter();
        for observer in &self.observers {
            unsafe { center.removeObserver((**observer).as_ref()) };
        }
    }
}

fn running(id: &str) -> Vec<Retained<NSRunningApplication>> {
    NSRunningApplication::runningApplicationsWithBundleIdentifier(&NSString::from_str(id))
        .iter()
        .filter(|app| !app.isTerminated())
        .collect()
}

fn application(notification: &NSNotification) -> Option<Retained<NSRunningApplication>> {
    let app = notification.userInfo()?.objectForKey(unsafe { NSWorkspaceApplicationKey })?;
    app.downcast::<NSRunningApplication>().ok()
}
