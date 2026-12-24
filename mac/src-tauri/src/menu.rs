use dock_core::{Hub, Status};
use tauri::image::Image;
use tauri::menu::{CheckMenuItem, IsMenuItem, Menu, MenuEvent, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager, Wry};
use tauri_plugin_autostart::ManagerExt;

use crate::pairing;

const TRAY: &str = "tray";
const PAIR: &str = "pair";
const LOGIN: &str = "login";
const QUIT: &str = "quit";
const REMOVE: &str = "remove:";

pub fn create(app: &AppHandle, status: &Status) -> tauri::Result<()> {
    TrayIconBuilder::with_id(TRAY)
        .icon_templated(icon())
        .tooltip("DockHelper")
        .menu(&build(app, status)?)
        .on_menu_event(on_click)
        .build(app)?;
    Ok(())
}

pub fn update(app: &AppHandle, status: &Status) {
    if let (Some(tray), Ok(menu)) = (app.tray_by_id(TRAY), build(app, status)) {
        let _ = tray.set_menu(Some(menu));
    }
}

fn on_click(app: &AppHandle, event: MenuEvent) {
    match event.id().as_ref() {
        PAIR => pairing::show(app),
        QUIT => app.exit(0),
        LOGIN => {
            let login = app.autolaunch();
            let result = if login.is_enabled().unwrap_or(false) { login.disable() } else { login.enable() };
            if let Err(error) = result {
                eprintln!("could not change Start at Login: {error}");
            }
            update(app, &app.state::<Hub>().status());
        }
        id => {
            if let Some(Err(error)) = id.strip_prefix(REMOVE).map(|id| app.state::<Hub>().remove_phone(id)) {
                eprintln!("could not save the paired phones: {error}");
            }
        }
    }
}

fn build(app: &AppHandle, status: &Status) -> tauri::Result<Menu<Wry>> {
    let title = MenuItem::new(app, summary(status), false, None::<&str>)?;
    let pair = MenuItem::with_id(app, PAIR, "Pair a Phone…", true, None::<&str>)?;
    let phones = Submenu::new(app, "Paired Phones", !status.phones.is_empty())?;
    for phone in &status.phones {
        let remove = MenuItem::with_id(app, format!("{REMOVE}{}", phone.id), "Remove", true, None::<&str>)?;
        phones.append(&Submenu::with_items(app, &phone.name, true, &[&remove])?)?;
    }
    let enabled = app.autolaunch().is_enabled().unwrap_or(false);
    let login = CheckMenuItem::with_id(app, LOGIN, "Start at Login", true, enabled, None::<&str>)?;
    let quit = MenuItem::with_id(app, QUIT, "Quit DockHelper", true, None::<&str>)?;
    let line = || PredefinedMenuItem::separator(app);
    let items: [&dyn IsMenuItem<Wry>; 8] =
        [&title, &line()?, &pair, &phones, &line()?, &login, &line()?, &quit];
    Menu::with_items(app, &items)
}

fn summary(status: &Status) -> String {
    let connected: Vec<_> =
        status.phones.iter().filter(|phone| phone.connected).map(|phone| phone.name.as_str()).collect();
    match (connected.is_empty(), status.phones.is_empty()) {
        (false, _) => format!("Connected to {}", connected.join(", ")),
        (true, false) => "Waiting for your phone".to_string(),
        (true, true) => "No phone paired".to_string(),
    }
}

/// Two rows of four keys, like the dock itself.
fn icon() -> Image<'static> {
    const WIDTH: usize = 44;
    const HEIGHT: usize = 36;
    let is_key =
        |x: usize, y: usize| (2..10).contains(&(x % 11)) && ((7..16).contains(&y) || (20..29).contains(&y));
    let pixels =
        (0..WIDTH * HEIGHT).flat_map(|i| [0, 0, 0, if is_key(i % WIDTH, i / WIDTH) { 255 } else { 0 }]);
    Image::new_owned(pixels.collect(), WIDTH as u32, HEIGHT as u32)
}

#[cfg(test)]
mod tests {
    use super::*;
    use dock_core::PhoneStatus;

    fn status(phones: &[(&str, bool)]) -> Status {
        let phone = |(name, connected): &(&str, bool)| PhoneStatus {
            id: name.to_lowercase(),
            name: name.to_string(),
            connected: *connected,
        };
        Status { phones: phones.iter().map(phone).collect(), pairing: false }
    }

    #[test]
    fn the_first_line_says_what_is_going_on() {
        assert_eq!(summary(&status(&[])), "No phone paired");
        assert_eq!(summary(&status(&[("Pixel", false)])), "Waiting for your phone");
        assert_eq!(summary(&status(&[("Pixel", true), ("Old", false)])), "Connected to Pixel");
    }

    #[test]
    fn the_icon_has_two_rows_of_four_keys() {
        let icon = icon();
        let filled = |x: usize, y: usize| icon.rgba()[(y * icon.width() as usize + x) * 4 + 3] == 255;
        let count = |line: Vec<bool>| line.windows(2).filter(|pair| !pair[0] && pair[1]).count();
        assert_eq!(count((0..icon.width() as usize).map(|x| filled(x, 10)).collect()), 4);
        assert_eq!(count((0..icon.height() as usize).map(|y| filled(5, y)).collect()), 2);
    }
}
