use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

fn state_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data directory: {e}"))?;
    fs::create_dir_all(&dir)
        .map_err(|e| format!("Failed to create app data directory: {e}"))?;
    Ok(dir.join("fichero_state.json"))
}

/// Loads persisted Fichero match state, shortcuts, and presets from app storage.
#[tauri::command]
fn load_app_state(app: AppHandle) -> Result<Option<String>, String> {
    let path = state_file_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    let contents = fs::read_to_string(&path)
        .map_err(|e| format!("Failed to read app state: {e}"))?;
    Ok(Some(contents))
}

/// Persists Fichero match state, shortcuts, and presets to app storage atomically.
#[tauri::command]
fn save_app_state(app: AppHandle, payload: String) -> Result<(), String> {
    let path = state_file_path(&app)?;
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, payload.as_bytes())
        .map_err(|e| format!("Failed to write temp state: {e}"))?;
    fs::rename(&tmp_path, &path)
        .map_err(|e| format!("Failed to commit app state: {e}"))?;
    Ok(())
}

/// Returns basic runtime platform info for UI hints (camera, haptics, export).
#[tauri::command]
fn get_app_info() -> serde_json::Value {
    serde_json::json!({
        "name": "Fichero",
        "version": env!("CARGO_PKG_VERSION"),
        "platform": std::env::consts::OS,
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            load_app_state,
            save_app_state,
            get_app_info
        ])
        .run(tauri::generate_context!())
        .expect("error while running Fichero");
}
