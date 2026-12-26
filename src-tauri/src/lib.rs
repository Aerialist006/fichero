mod vision;

use std::fs;
use std::path::PathBuf;
use tauri::ipc::{InvokeBody, Request};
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

/// Returns basic runtime platform info for UI hints.
#[tauri::command]
fn get_app_info() -> serde_json::Value {
    serde_json::json!({
        "name": "Fichero",
        "version": env!("CARGO_PKG_VERSION"),
        "platform": std::env::consts::OS,
    })
}

/// Returns whether the pure-Rust ONNX YOLO backend + model are active or using native Rust CV.
#[tauri::command]
fn get_detector_status() -> vision::DetectorStatus {
    vision::detector_status()
}

/// Detects domino tiles/pips directly from raw RGBA pixel bytes over Tauri binary IPC (no Base64).
#[tauri::command]
fn detect_dominoes_raw(request: Request<'_>) -> Result<vision::DetectionResponse, String> {
    let width: u32 = request
        .headers()
        .get("x-width")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.parse().ok())
        .ok_or_else(|| "Missing or invalid x-width header".to_string())?;
    let height: u32 = request
        .headers()
        .get("x-height")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.parse().ok())
        .ok_or_else(|| "Missing or invalid x-height header".to_string())?;
    let polarity = request
        .headers()
        .get("x-polarity")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("auto")
        .to_string();
    let sensitivity: f32 = request
        .headers()
        .get("x-sensitivity")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.parse().ok())
        .unwrap_or(0.55);

    let bytes = match request.body() {
        InvokeBody::Raw(raw) => raw.as_slice(),
        InvokeBody::Json(_) => {
            return Err("Expected raw binary RGBA payload, received JSON".to_string())
        }
    };

    vision::detect_from_rgba(bytes, width, height, &polarity, sensitivity)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            load_app_state,
            save_app_state,
            get_app_info,
            get_detector_status,
            detect_dominoes_raw,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Fichero");
}
