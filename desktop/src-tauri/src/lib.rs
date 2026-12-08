use std::fs;
use std::net::{TcpStream, ToSocketAddrs};
use std::time::Duration;

use tauri::menu::{MenuBuilder, MenuItemBuilder, SubmenuBuilder};
use tauri::{AppHandle, Manager, Url};

const UNREACHABLE: &str =
    "Fricly ne répond pas à cette adresse. Vérifiez-la, ou demandez à la personne qui a installé Fricly.";

fn parse_fricly_url(input: &str) -> Result<Url, String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err("Indiquez l'adresse de votre Fricly.".into());
    }
    if trimmed.len() > 2048 {
        return Err("Cette adresse est trop longue.".into());
    }
    let url = trimmed
        .parse::<Url>()
        .map_err(|_| "L'adresse doit commencer par http:// ou https://.".to_string())?;
    match url.scheme() {
        "http" | "https" => {}
        _ => return Err("L'adresse doit commencer par http:// ou https://.".into()),
    }
    if url.host_str().is_none() {
        return Err("Cette adresse est incomplète.".into());
    }
    Ok(url)
}

/// Something must accept TCP on the URL's host and port before we leave the launcher.
fn server_reachable(url: &Url) -> bool {
    let Some(host) = url.host_str() else {
        return false;
    };
    let Some(port) = url.port_or_known_default() else {
        return false;
    };
    let host_for_lookup = if host.contains(':') {
        format!("[{host}]")
    } else {
        host.to_string()
    };
    let Ok(addrs) = (host_for_lookup.as_str(), port).to_socket_addrs() else {
        return false;
    };
    addrs
        .take(8)
        .any(|addr| TcpStream::connect_timeout(&addr, Duration::from_millis(800)).is_ok())
}

fn server_url_path(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|error| error.to_string())?;
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir.join("server-url.txt"))
}

fn launcher_url(choose: bool) -> Url {
    // `tauri dev` serves the launcher through Vite, which stays up while the window shows Fricly.
    // Packaged builds serve it from the asset protocol. macOS uses `tauri://localhost`.
    let base = if cfg!(dev) {
        "http://localhost:1420/"
    } else if cfg!(any(windows, target_os = "android")) {
        "http://tauri.localhost/"
    } else {
        "tauri://localhost/"
    };
    let raw = if choose {
        format!("{base}?choose=1")
    } else {
        base.to_string()
    };
    raw.parse().expect("launcher url")
}

fn install_menu(app: &tauri::App) -> tauri::Result<()> {
    let show_launcher = MenuItemBuilder::with_id("show-launcher", "Changer d'adresse…")
        .accelerator("CmdOrCtrl+Shift+L")
        .build(app)?;
    let menu = MenuBuilder::new(app)
        .item(
            &SubmenuBuilder::new(app, "Fricly")
                .item(&show_launcher)
                .separator()
                .hide()
                .quit_with_text("Quitter Fricly")
                .build()?,
        )
        .item(
            &SubmenuBuilder::new(app, "Édition")
                .undo()
                .redo()
                .separator()
                .cut()
                .copy()
                .paste()
                .select_all()
                .build()?,
        )
        .build()?;
    app.set_menu(menu)?;
    app.on_menu_event(|app, event| {
        if event.id() == "show-launcher" {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.navigate(launcher_url(true));
            }
        }
    });
    Ok(())
}

#[tauri::command]
fn saved_server_url(app: AppHandle) -> Option<String> {
    let path = server_url_path(&app).ok()?;
    let raw = fs::read_to_string(path).ok()?;
    parse_fricly_url(&raw).ok().map(|url| url.to_string())
}

#[tauri::command]
fn check_server(url: String) -> Result<String, String> {
    let parsed = parse_fricly_url(&url)?;
    if !server_reachable(&parsed) {
        return Err(UNREACHABLE.into());
    }
    Ok(parsed.to_string())
}

#[tauri::command]
fn open_server(app: AppHandle, url: String) -> Result<(), String> {
    let parsed = parse_fricly_url(&url)?;
    if !server_reachable(&parsed) {
        return Err(UNREACHABLE.into());
    }
    let path = server_url_path(&app)?;
    fs::write(&path, parsed.as_str()).map_err(|error| error.to_string())?;
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Fenêtre introuvable.".to_string())?;
    window.navigate(parsed).map_err(|error| error.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            saved_server_url,
            check_server,
            open_server
        ])
        .setup(|app| {
            install_menu(app)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::{parse_fricly_url, server_reachable};

    #[test]
    fn accepts_http_and_https_servers() {
        assert!(parse_fricly_url("http://localhost:3000").is_ok());
        assert!(parse_fricly_url("  https://fricly.home/dashboard  ").is_ok());
        assert!(parse_fricly_url("http://[::1]:3000").is_ok());
    }

    #[test]
    fn rejects_anything_other_than_a_web_address() {
        for input in [
            "",
            "   ",
            "localhost:3000",
            "javascript:alert(1)",
            "file:///etc/passwd",
            "http://",
            "ftp://localhost",
        ] {
            assert!(parse_fricly_url(input).is_err(), "{input}");
        }
    }

    #[test]
    fn sees_an_open_local_port() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let url = parse_fricly_url(&format!("http://127.0.0.1:{port}")).unwrap();
        assert!(server_reachable(&url));
    }
}
