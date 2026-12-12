//! GitHub token (PAT or OAuth) in Windows Credential Manager. The token is never returned to the webview.

use keyring::{Entry, Error};

const SERVICE: &str = "CalForPickle";
const USER: &str = "github-pat";
/// OAuth logins whose access token expires also get a one-use token that buys the next pair (oauth.rs).
const REFRESH: &str = "github-refresh";

fn entry() -> Result<Entry, String> {
    Entry::new(SERVICE, USER).map_err(|e| e.to_string())
}

fn refresh_entry() -> Result<Entry, String> {
    Entry::new(SERVICE, REFRESH).map_err(|e| e.to_string())
}

pub fn refresh_token() -> Option<String> {
    refresh_entry().ok()?.get_password().ok()
}

/// Removing an absent entry is not an error.
fn remove(e: Entry) -> Result<(), String> {
    match e.delete_credential() {
        Ok(()) | Err(Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

/// For Rust-side HTTP only.
pub fn token() -> Result<String, String> {
    entry()?.get_password().map_err(|e| match e {
        Error::NoEntry => "no GitHub token stored".to_string(),
        e => e.to_string(),
    })
}

/// Replaces the stored token (PAT or OAuth) and its refresh token; None drops a previous login's.
pub fn store(token: &str, refresh: Option<&str>) -> Result<(), String> {
    let t = token.trim();
    if t.is_empty() {
        return Err("empty token".into());
    }
    // Refresh first: it was issued once and cannot be fetched again.
    match refresh {
        Some(r) => refresh_entry()?.set_password(r).map_err(|e| e.to_string())?,
        None => remove(refresh_entry()?)?,
    }
    entry()?.set_password(t).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn secret_set(token: String) -> Result<(), String> {
    store(&token, None)
}

#[tauri::command]
pub fn secret_exists() -> Result<bool, String> {
    match entry()?.get_password() {
        Ok(_) => Ok(true),
        Err(Error::NoEntry) => Ok(false),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Touches the real Credential Manager under a throwaway name: `cargo test -- --ignored`.
    #[test]
    #[ignore]
    fn credential_manager_roundtrip() {
        let e = Entry::new("CalForPickle-selftest", "dummy").unwrap();
        e.set_password("not-a-real-token").unwrap();
        assert_eq!(e.get_password().unwrap(), "not-a-real-token");
        e.delete_credential().unwrap();
        assert!(matches!(e.get_password(), Err(Error::NoEntry)));
    }
}

/// "연결 해제": removing an absent token is not an error.
#[tauri::command]
pub fn secret_delete() -> Result<(), String> {
    remove(refresh_entry()?)?;
    remove(entry()?)
}
