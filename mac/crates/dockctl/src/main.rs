use std::process::ExitCode;
use std::time::UNIX_EPOCH;

use dock_core::{AppController, AppState, Error, IconSize, PendingOpen, PendingQuit};
use objc2::MainThreadMarker;
use objc2_foundation::NSRunLoop;

const USAGE: &str = "Usage:
  dockctl list
  dockctl open <app>
  dockctl hide <app>
  dockctl quit <app>
  dockctl force-quit <app>
  dockctl icon <app> <128|384> <file.png>
  dockctl watch

<app> is a name such as Ghostty or an ID such as com.mitchellh.ghostty.";

fn main() -> ExitCode {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    let arguments: Vec<&str> = arguments.iter().map(String::as_str).collect();
    let main_thread = MainThreadMarker::new().expect("main runs on the main thread");
    let apps = AppController::new(main_thread);

    let result = match arguments[..] {
        ["list"] => {
            list(&apps);
            Ok(())
        }
        ["open", app] => find(&apps, app).and_then(|id| apps.open(&id)?.wait(PendingOpen::TIMEOUT)),
        ["hide", app] => find(&apps, app).and_then(|id| apps.hide(&id)),
        ["quit", app] => find(&apps, app).and_then(|id| apps.quit(&id)?.wait(PendingQuit::TIMEOUT)),
        ["force-quit", app] => {
            find(&apps, app).and_then(|id| apps.force_quit(&id)?.wait(PendingQuit::TIMEOUT))
        }
        ["icon", app, size, file] => save_icon(&apps, app, size, file),
        ["watch"] => {
            let _watcher = apps.watch(|state| println!("{}", describe(&state)));
            println!("Watching. Press Ctrl+C to stop.");
            NSRunLoop::currentRunLoop().run();
            Ok(())
        }
        _ => {
            eprintln!("{USAGE}");
            return ExitCode::from(2);
        }
    };

    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}

fn list(apps: &AppController) {
    let apps = apps.list();
    for app in &apps {
        let mark = if app.state.running { "*" } else { " " };
        println!("{mark} {:<32} {}", app.name, app.state.id);
    }
    println!("{} apps, * means running", apps.len());
}

fn find(apps: &AppController, wanted: &str) -> dock_core::Result<String> {
    apps.list()
        .into_iter()
        .find(|app| app.state.id == wanted || app.name.eq_ignore_ascii_case(wanted))
        .map(|app| app.state.id)
        .ok_or(Error::NotFound)
}

fn save_icon(apps: &AppController, app: &str, size: &str, file: &str) -> dock_core::Result<()> {
    let size = size
        .parse()
        .ok()
        .and_then(IconSize::from_pixels)
        .ok_or_else(|| Error::Failed("the size must be 128 or 384".into()))?;
    let icon = apps.icon(&find(apps, app)?, size)?;
    std::fs::write(file, &icon.png).map_err(|error| Error::Failed(error.to_string()))?;
    println!("{} bytes, hash {}", icon.png.len(), icon.hash);
    Ok(())
}

fn describe(state: &AppState) -> String {
    let status = match state {
        AppState { running: false, .. } => "closed",
        AppState { active: true, .. } => "in front",
        AppState { hidden: true, .. } => "hidden",
        _ => "running",
    };
    let used = state
        .last_used
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|time| format!(", last used {}", time.as_secs()))
        .unwrap_or_default();
    format!("{}: {status}{used}", state.id)
}
