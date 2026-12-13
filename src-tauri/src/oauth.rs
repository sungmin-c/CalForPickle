//! GitHub OAuth device flow. The token goes from GitHub into Credential Manager; the webview only ever sees the user code.

use crate::{github, secret};
use serde::Serialize;
use serde_json::Value;
use std::sync::Mutex;
use std::time::{Duration, Instant};

/// The OAuth App's Client ID. It is public (no secret is used in the device flow), so it may live in source.
/// Set CALFORPICKLE_GITHUB_CLIENT_ID at build time to override it without editing this file.
const CLIENT_ID: &str = match option_env!("CALFORPICKLE_GITHUB_CLIENT_ID") {
    Some(id) => id,
    None => "Ov23liF5CZQ2xowbmZme",
};
const DATA_REPO: &str = "calforpickle-data";
const DEVICE_URL: &str = "https://github.com/login/device/code";
const TOKEN_URL: &str = "https://github.com/login/oauth/access_token";
/// The only page the app ever opens; the URI in GitHub's response is ignored.
const VERIFY_URL: &str = "https://github.com/login/device";

/// Only one login at a time; starting again or cancelling replaces it, and the running poll notices and stops.
struct Pending {
    device_code: String,
    interval: u64,
    deadline: Instant,
}
static PENDING: Mutex<Option<Pending>> = Mutex::new(None);

/// Every value placed in a form body is checked to need no URL encoding.
fn plain(s: &str) -> bool {
    !s.is_empty() && s.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-'))
}

fn client_id() -> Result<&'static str, String> {
    if plain(CLIENT_ID) { Ok(CLIENT_ID) } else { Err("GitHub OAuth Client ID is not set (src-tauri/src/oauth.rs)".into()) }
}

/// Both endpoints answer errors as `{"error": ...}`, often with status 200.
async fn post_form(url: &str, body: String) -> Result<Value, String> {
    github::CLIENT
        .post(url)
        .header("Accept", "application/json")
        .header("User-Agent", "CalForPickle")
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(body)
        .send()
        .await
        .map_err(|e| e.without_url().to_string())?
        .json()
        .await
        .map_err(|e| e.without_url().to_string())
}

#[derive(Serialize)]
pub struct DeviceCode {
    user_code: String,
    verification_uri: String,
}

#[tauri::command]
pub async fn gh_device_start() -> Result<DeviceCode, String> {
    let v = post_form(DEVICE_URL, format!("client_id={}&scope=repo", client_id()?)).await?;
    if let Some(e) = v["error"].as_str() {
        return Err(format!("GitHub: {e}"));
    }
    let s = |k: &str| v[k].as_str().unwrap_or_default().to_owned();
    let (device_code, user_code) = (s("device_code"), s("user_code"));
    if !plain(&device_code) || user_code.is_empty() {
        return Err("unexpected GitHub response".into());
    }
    *PENDING.lock().unwrap() = Some(Pending {
        device_code,
        interval: v["interval"].as_u64().unwrap_or(5),
        deadline: Instant::now() + Duration::from_secs(v["expires_in"].as_u64().unwrap_or(900)),
    });
    Ok(DeviceCode { user_code, verification_uri: VERIFY_URL.into() })
}

/// Opens the verification page in the default browser. Takes no URL from the webview.
#[tauri::command]
pub fn gh_device_open() -> Result<(), String> {
    if PENDING.lock().unwrap().is_none() {
        return Err("cancelled".into());
    }
    std::process::Command::new("explorer").arg(VERIFY_URL).spawn().map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn gh_device_cancel() {
    *PENDING.lock().unwrap() = None;
}

#[derive(Debug, PartialEq)]
enum Poll {
    /// Access token, and the refresh token when the access token expires (8 h).
    Token(String, Option<String>),
    Wait(u64),
    Fail(String),
}

/// expired_token / access_denied are passed through as-is: the UI shows its own message for them.
fn poll_step(v: &Value, interval: u64) -> Poll {
    if let Some(t) = v["access_token"].as_str() {
        return Poll::Token(t.to_owned(), v["refresh_token"].as_str().map(str::to_owned));
    }
    match v["error"].as_str() {
        Some("authorization_pending") => Poll::Wait(interval),
        // GitHub sends the new interval; it stays in force for every later poll.
        Some("slow_down") => Poll::Wait(v["interval"].as_u64().unwrap_or(interval + 5)),
        Some(e @ ("expired_token" | "access_denied")) => Poll::Fail(e.to_owned()),
        Some(e) => Poll::Fail(format!("GitHub: {e}")),
        None => Poll::Fail("unexpected GitHub response".into()),
    }
}

/// Polls until the user approves, then finds or creates the private data repo and only then stores the token,
/// so a login that ends on a public repo leaves the previous connection untouched.
#[tauri::command]
pub async fn gh_device_finish() -> Result<github::Connected, String> {
    let (token, refresh_token) = approved().await?;
    let c = github::ensure_repo(&token, DATA_REPO).await?;
    secret::store(&token, refresh_token.as_deref())?;
    Ok(c)
}

/// A forgotten diary password: the person must sign in as `owner`, the account that holds the diary repo.
/// The token only reads the login: it is never stored and creates nothing, so another account changes no connection.
#[tauri::command]
pub async fn gh_device_verify(owner: String) -> Result<(), String> {
    let (token, _) = approved().await?;
    if github::login(&token).await?.eq_ignore_ascii_case(&owner) { Ok(()) } else { Err("other_account".into()) }
}

/// Polls the pending device flow until the user approves: access token and refresh token.
async fn approved() -> Result<(String, Option<String>), String> {
    let (code, mut interval, deadline) = {
        let p = PENDING.lock().unwrap();
        let p = p.as_ref().ok_or("cancelled")?;
        (p.device_code.clone(), p.interval, p.deadline)
    };
    let current = || PENDING.lock().unwrap().as_ref().is_some_and(|p| p.device_code == code);
    let body = format!(
        "client_id={}&device_code={code}&grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Adevice_code",
        client_id()?
    );
    let (token, refresh_token) = loop {
        tokio::time::sleep(Duration::from_secs(interval)).await;
        if !current() {
            return Err("cancelled".into());
        }
        if Instant::now() >= deadline {
            return Err("expired_token".into());
        }
        match poll_step(&post_form(TOKEN_URL, body.clone()).await?, interval) {
            Poll::Token(t, r) => break (t, r),
            Poll::Wait(n) => interval = n,
            Poll::Fail(e) => return Err(e),
        }
    };
    if current() {
        gh_device_cancel();
    }
    Ok((token, refresh_token))
}

/// A refresh token works once, so only one caller may spend it.
static REFRESHING: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

/// The token to retry with after `rejected` got a 401. None when there is nothing to refresh with (a PAT, a login from
/// before refresh tokens were kept) or GitHub refuses: then only logging in again helps. A device flow needs no client secret.
pub async fn refresh(rejected: &str) -> Result<Option<String>, String> {
    let _one = REFRESHING.lock().await;
    let stored = secret::token()?;
    if stored != rejected {
        return Ok(Some(stored)); // another request refreshed while this one waited
    }
    let Some(refresh_token) = secret::refresh_token().filter(|t| plain(t)) else { return Ok(None) };
    let body = format!("client_id={}&grant_type=refresh_token&refresh_token={refresh_token}", client_id()?);
    let Poll::Token(token, next) = poll_step(&post_form(TOKEN_URL, body).await?, 0) else { return Ok(None) };
    secret::store(&token, next.as_deref())?;
    Ok(Some(token))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn poll_responses() {
        assert_eq!(poll_step(&json!({"access_token": "t", "scope": "repo"}), 5), Poll::Token("t".into(), None));
        let expiring = json!({"access_token": "t", "expires_in": 28800, "refresh_token": "r"});
        assert_eq!(poll_step(&expiring, 5), Poll::Token("t".into(), Some("r".into())));
        assert_eq!(poll_step(&json!({"error": "authorization_pending"}), 5), Poll::Wait(5));
        assert_eq!(poll_step(&json!({"error": "slow_down", "interval": 10}), 5), Poll::Wait(10));
        assert_eq!(poll_step(&json!({"error": "slow_down"}), 10), Poll::Wait(15));
        assert_eq!(poll_step(&json!({"error": "expired_token"}), 5), Poll::Fail("expired_token".into()));
        assert_eq!(poll_step(&json!({"error": "access_denied"}), 5), Poll::Fail("access_denied".into()));
        assert_eq!(poll_step(&json!({"error": "device_flow_disabled"}), 5), Poll::Fail("GitHub: device_flow_disabled".into()));
        assert_eq!(poll_step(&json!({}), 5), Poll::Fail("unexpected GitHub response".into()));
    }

    #[test]
    fn form_values_need_no_encoding() {
        assert!(plain("Ov23liAbc.123_x-y"));
        assert!(!plain(""));
        assert!(!plain("a&scope=admin"));
        assert!(!plain("a b"));
    }
}
