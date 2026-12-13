//! Fold native shell.
//!
//! The React studio is the product; this crate only supplies the native
//! window, mobile entry points, and a small place to grow the armable
//! computer-control layer. Keep OS automation explicit and reviewable: a
//! command must be invoked by the UI, scoped to a run, and visible to the
//! person at the machine.

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            #[cfg(debug_assertions)]
            {
                if let Some(window) = app.get_webview_window("main") {
                    window.open_devtools();
                }
            }
            let _ = app;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![shell_info])
        .run(tauri::generate_context!())
        .expect("error while running Fold");
}

/// Tiny handshake used by the studio to prove it is inside the native shell.
/// Extend this module with the armed cursor bridge when the perception
/// sidecar is wired up; keep every command idempotent and auditable.
#[tauri::command]
fn shell_info() -> serde_json::Value {
    serde_json::json!({
        "name": "Fold",
        "native": true,
        "platform": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "version": env!("CARGO_PKG_VERSION"),
    })
}
