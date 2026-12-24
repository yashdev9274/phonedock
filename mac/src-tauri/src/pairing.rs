use dock_core::Hub;
use qrcode::render::svg;
use qrcode::QrCode;
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder, WindowEvent};

const WINDOW: &str = "pair";

pub fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(WINDOW) {
        let _ = window.set_focus();
        return;
    }
    let window = WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::App("index.html".into()))
        .title("Pair a Phone")
        .inner_size(360.0, 500.0)
        .resizable(false)
        .maximizable(false)
        .center()
        .build();
    match window {
        Ok(window) => {
            let _ = window.set_focus();
            let app = app.clone();
            window.on_window_event(move |event| {
                if let WindowEvent::Destroyed = event {
                    app.state::<Hub>().stop_pairing();
                }
            });
        }
        Err(error) => eprintln!("could not open the pairing window: {error}"),
    }
}

/// Starts pairing and returns the QR code as an SVG image. It holds the new key, so only the pairing
/// window ever gets it.
#[tauri::command]
pub fn pairing_code(hub: State<'_, Hub>) -> Result<String, String> {
    let link = hub.start_pairing();
    if std::env::var_os(crate::ADDRESS_VARIABLE).is_some() {
        println!("{link}");
    }
    let code = QrCode::new(link).map_err(|error| error.to_string())?;
    Ok(code.render::<svg::Color>().min_dimensions(280, 280).build())
}
