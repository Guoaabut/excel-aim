use std::fs;
use std::path::PathBuf;
use tauri::Manager;

fn persisted_path(app: &tauri::AppHandle, key: &str) -> Result<PathBuf, String> {
    if key.is_empty()
        || key.len() > 128
        || !key
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
    {
        return Err("Invalid persistence key".to_string());
    }

    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app_data_dir: {e}"))?;

    Ok(dir.join(format!("{key}.json")))
}

#[tauri::command]
fn load_persisted_json(app: tauri::AppHandle, key: String) -> Result<Option<String>, String> {
    let path = persisted_path(&app, &key)?;
    if !path.exists() {
        return Ok(None);
    }
    let content =
        fs::read_to_string(&path).map_err(|e| format!("Failed to read persisted JSON: {e}"))?;
    Ok(Some(content))
}

#[tauri::command]
fn save_persisted_json(app: tauri::AppHandle, key: String, value: String) -> Result<(), String> {
    let path = persisted_path(&app, &key)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create app data directory: {e}"))?;
    }
    fs::write(&path, value).map_err(|e| format!("Failed to write persisted JSON: {e}"))?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            load_persisted_json,
            save_persisted_json
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
