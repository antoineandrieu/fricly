fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "saved_server_url",
            "check_server",
            "open_server",
        ]),
    ))
    .expect("failed to run tauri-build");
}
