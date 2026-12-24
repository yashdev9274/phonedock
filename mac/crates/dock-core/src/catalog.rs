use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use objc2_foundation::{NSBundle, NSFileManager, NSString, NSURL};
use sha2::{Digest, Sha256};

use crate::{Error, Result};

pub const FINDER_ID: &str = "com.apple.finder";
pub const HELPER_ID: &str = "com.phonedock.helper";

const FINDER_PATH: &str = "/System/Library/CoreServices/Finder.app";
const FOLDER_DEPTH: usize = 2;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InstalledApp {
    pub id: String,
    pub name: String,
    pub path: PathBuf,
    pub icon_hash: String,
}

impl InstalledApp {
    pub fn can_quit(&self) -> bool {
        self.id != FINDER_ID
    }
}

/// The only apps the phone may name. Anything else is refused.
#[derive(Debug, Default)]
pub struct Catalog {
    apps: HashMap<String, InstalledApp>,
}

impl Catalog {
    pub fn scan() -> Self {
        let mut folders = vec![PathBuf::from("/Applications"), PathBuf::from("/System/Applications")];
        if let Some(home) = std::env::var_os("HOME") {
            folders.push(Path::new(&home).join("Applications"));
        }
        let mut catalog = Self::scan_folders(&folders);
        catalog.add(Path::new(FINDER_PATH));
        catalog
    }

    pub fn scan_folders(folders: &[PathBuf]) -> Self {
        let mut catalog = Self::default();
        for folder in folders {
            catalog.scan_folder(folder, FOLDER_DEPTH);
        }
        catalog
    }

    pub fn get(&self, id: &str) -> Result<&InstalledApp> {
        self.apps.get(id).ok_or(Error::NotFound)
    }

    pub fn sorted(&self) -> Vec<&InstalledApp> {
        let mut apps: Vec<_> = self.apps.values().collect();
        apps.sort_by_cached_key(|app| (app.name.to_lowercase(), app.id.clone()));
        apps
    }

    fn scan_folder(&mut self, folder: &Path, depth: usize) {
        let Ok(entries) = std::fs::read_dir(folder) else {
            return;
        };
        let mut paths: Vec<_> = entries.flatten().map(|entry| entry.path()).collect();
        paths.sort();
        for path in paths {
            if path.extension().is_some_and(|extension| extension == "app") {
                self.add(&path);
            } else if depth > 0 && path.is_dir() {
                self.scan_folder(&path, depth - 1);
            }
        }
    }

    fn add(&mut self, path: &Path) {
        let Some(id) = bundle_id(path) else { return };
        if id == HELPER_ID {
            return;
        }
        self.apps.entry(id.clone()).or_insert_with(|| InstalledApp {
            id,
            name: display_name(path),
            path: path.to_path_buf(),
            icon_hash: icon_hash(path),
        });
    }
}

fn bundle_id(path: &Path) -> Option<String> {
    let url = NSURL::fileURLWithPath(&NSString::from_str(path.to_str()?));
    Some(NSBundle::bundleWithURL(&url)?.bundleIdentifier()?.to_string())
}

fn icon_hash(path: &Path) -> String {
    let mut hash = Sha256::new();
    hash.update(path.as_os_str().as_encoded_bytes());
    if let Ok(modified) = path.join("Contents/Info.plist").metadata().and_then(|info| info.modified()) {
        let age = modified.duration_since(UNIX_EPOCH).unwrap_or_default();
        hash.update(age.as_nanos().to_be_bytes());
    }
    hash.finalize().iter().take(8).map(|byte| format!("{byte:02x}")).collect()
}

fn display_name(path: &Path) -> String {
    let path = NSString::from_str(&path.to_string_lossy());
    let name = NSFileManager::defaultManager().displayNameAtPath(&path).to_string();
    name.strip_suffix(".app").unwrap_or(&name).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    struct TempFolder(PathBuf);

    impl TempFolder {
        fn new(name: &str) -> Self {
            let path = std::env::temp_dir().join(format!("dock-core-{}-{name}", std::process::id()));
            let _ = fs::remove_dir_all(&path);
            fs::create_dir_all(&path).unwrap();
            Self(path)
        }

        fn app(&self, relative: &str, id: &str) {
            let contents = self.0.join(relative).join("Contents");
            fs::create_dir_all(&contents).unwrap();
            fs::write(
                contents.join("Info.plist"),
                format!(
                    r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleIdentifier</key><string>{id}</string>
<key>CFBundlePackageType</key><string>APPL</string></dict></plist>"#
                ),
            )
            .unwrap();
        }
    }

    impl Drop for TempFolder {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn finds_apps_in_subfolders_but_not_inside_other_apps() {
        let folder = TempFolder::new("subfolders");
        folder.app("One.app", "test.one");
        folder.app("Tools/Two.app", "test.two");
        folder.app("One.app/Contents/Helpers/Inner.app", "test.inner");
        let catalog = Catalog::scan_folders(std::slice::from_ref(&folder.0));
        let ids: Vec<_> = catalog.sorted().iter().map(|app| app.id.as_str()).collect();
        assert_eq!(ids, ["test.one", "test.two"]);
        assert_eq!(catalog.get("test.one").unwrap().name, "One");
    }

    #[test]
    fn keeps_the_first_copy_of_a_duplicate() {
        let first = TempFolder::new("first");
        let second = TempFolder::new("second");
        first.app("App.app", "test.same");
        second.app("Old App.app", "test.same");
        let catalog = Catalog::scan_folders(&[first.0.clone(), second.0.clone()]);
        assert_eq!(catalog.get("test.same").unwrap().path, first.0.join("App.app"));
    }

    #[test]
    fn leaves_out_the_helper_and_bundles_without_an_id() {
        let folder = TempFolder::new("excluded");
        folder.app("Helper.app", HELPER_ID);
        fs::create_dir_all(folder.0.join("Broken.app/Contents")).unwrap();
        assert!(Catalog::scan_folders(std::slice::from_ref(&folder.0)).sorted().is_empty());
    }

    #[test]
    fn refuses_anything_that_was_not_scanned() {
        let folder = TempFolder::new("unknown");
        folder.app("One.app", "test.one");
        let catalog = Catalog::scan_folders(std::slice::from_ref(&folder.0));
        for id in ["test.other", "", "/Applications/One.app", "file:///bin/sh", "TEST.ONE"] {
            assert_eq!(catalog.get(id), Err(Error::NotFound));
        }
    }

    #[test]
    fn finds_finder_and_protects_it_from_quitting() {
        let catalog = Catalog::scan();
        assert!(!catalog.get(FINDER_ID).unwrap().can_quit());
        assert!(catalog.get("com.apple.calculator").unwrap().can_quit());
    }
}
