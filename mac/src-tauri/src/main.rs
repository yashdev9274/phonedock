mod menu;
mod pairing;

use dock_core::{Hub, PhoneStore};
use objc2::MainThreadMarker;
use tauri::{Emitter, Manager, RunEvent};
use tauri_plugin_autostart::MacosLauncher;

/// For testing with an emulator: connects to this address without Bonjour, and prints the pairing link
/// because an emulator cannot scan the code.
const ADDRESS_VARIABLE: &str = "PHONEDOCK_ADDRESS";

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| pairing::show(app)))
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .invoke_handler(tauri::generate_handler![pairing::pairing_code])
        .setup(|app| {
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            let main_thread = MainThreadMarker::new().ok_or("setup runs on the main thread")?;
            let phones = PhoneStore::load(PhoneStore::default_path())?;

            let handle = app.handle().clone();
            let hub = Hub::start(main_thread, phones, move |status| {
                let _ = handle.emit("status", &status);
                let app = handle.clone();
                let _ = handle.run_on_main_thread(move || menu::update(&app, &status));
            });
            if let Ok(address) = std::env::var(ADDRESS_VARIABLE) {
                hub.add_address(address.parse()?);
            }

            let status = hub.status();
            app.manage(hub);
            menu::create(app.handle(), &status)?;
            if status.phones.is_empty() {
                pairing::show(app.handle());
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("DockHelper failed to start")
        .run(|_, event| {
            if let RunEvent::ExitRequested { code: None, api, .. } = event {
                api.prevent_exit();
            }
        });
}
