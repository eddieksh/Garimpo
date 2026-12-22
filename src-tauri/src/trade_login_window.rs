//! "Log in with Path of Exile": the official site in a window of its own, where the user logs in as
//! in a browser. Garimpo then takes the session (POESESSID) from it, so nothing has to be copied.
//!
//! - The page is the site's own: Garimpo neither sees nor keeps the password. No command of the app
//!   can be called from it (the window is in no file of capabilities/).
//! - The site gives a POESESSID to visitors too: it is saved only once the site says it is logged in.
//! - Private browsing: nothing stays on the disk but the session, encrypted (trade_session.rs).

use std::sync::atomic::{AtomicU32, Ordering};
use std::time::Duration;

use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Emitter, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use crate::trade::Site;
use crate::{debug, trade, trade_session};

const LABEL: &str = "poe-login";
const HOST: &str = "pathofexile2.com";
/// How often the window's cookies are looked at (on this PC: the site isn't asked).
const LOOK_EVERY: Duration = Duration::from_secs(2);
/// Times the site is asked whether the session is logged in, after each page: it logs in a moment
/// after the page has loaded, without loading another.
const CHECKS: u32 = 3;
static CHECKS_LEFT: AtomicU32 = AtomicU32::new(0);

/// Opens the login window, or brings the one already open to the front.
#[tauri::command]
pub async fn trade_login_open(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(LABEL) {
        return window.set_focus().map_err(|e| e.to_string());
    }
    // The trade page: the site sends visitors to its login from there.
    let url: Url = format!("https://{HOST}/trade").parse().map_err(|_| "bad address")?;
    CHECKS_LEFT.store(0, Ordering::SeqCst);
    let mut builder = WebviewWindowBuilder::new(&app, LABEL, WebviewUrl::External(url))
        .title(HOST)
        .inner_size(1000.0, 780.0)
        .center()
        .incognito(true)
        // The site and the services it offers to log in with (Steam…), never an unprotected page.
        .on_navigation(|url| url.scheme() == "https" || url.as_str() == "about:blank")
        .on_page_load(|window, page| {
            if page.event() != PageLoadEvent::Finished {
                return;
            }
            // No address bar: the title says whose page it is.
            let _ = window.set_title(page.url().host_str().unwrap_or(HOST));
            if is_site(page.url()) {
                CHECKS_LEFT.store(CHECKS, Ordering::SeqCst);
            }
        });
    if let Some(main) = app.get_webview_window(crate::tray::MAIN_LABEL) {
        builder = builder.parent(&main).map_err(|e| e.to_string())?;
    }
    let window = builder.build().map_err(|e| e.to_string())?;
    debug::line("[trade] login window opened");
    tauri::async_runtime::spawn(watch(window));
    Ok(())
}

/// A page of the site itself (or of its translations, br.pathofexile2.com).
fn is_site(url: &Url) -> bool {
    url.scheme() == "https" && url.host_str().is_some_and(|h| h == HOST || h.ends_with(".pathofexile2.com"))
}

/// The session of the window, and whether the site has left its own mark of a logged-in user.
fn session_of(window: &WebviewWindow) -> Option<(String, bool)> {
    let cookies = window.cookies_for_url(format!("https://{HOST}/").parse().ok()?).ok()?;
    let id = cookies.iter().find(|c| c.name() == "POESESSID").and_then(|c| trade_session::clean_id(c.value()))?;
    Some((id, cookies.iter().any(|c| c.name() == "POETOKEN" && !c.value().is_empty())))
}

/// Until the window is closed: saves its session once it is a logged-in one, then closes it.
async fn watch(window: WebviewWindow) {
    let app = window.app_handle().clone();
    loop {
        tokio::time::sleep(LOOK_EVERY).await;
        if app.get_webview_window(LABEL).is_none() {
            return;
        }
        if CHECKS_LEFT.load(Ordering::SeqCst) == 0 {
            continue;
        }
        let reader = window.clone();
        // Not in an event handler nor on the main thread: reading cookies there hangs on Windows.
        let Some((id, marked)) = tauri::async_runtime::spawn_blocking(move || session_of(&reader)).await.ok().flatten() else { continue };
        let left = CHECKS_LEFT.load(Ordering::SeqCst).saturating_sub(1);
        CHECKS_LEFT.store(left, Ordering::SeqCst);
        // The site may not answer the check: its own mark is then enough.
        let logged_in = trade::check_login(&id).await.unwrap_or(marked && left == 0);
        if !logged_in {
            continue;
        }
        // Closed meanwhile: the user changed their mind.
        if app.get_webview_window(LABEL).is_none() {
            return;
        }
        let saved = trade_session::store(&app, Site::Poe2, Some(id));
        debug::line(if saved.is_ok() { "[trade] login saved from the site's window (value not logged)" } else { "[trade] login not saved" });
        let _ = app.emit_to(crate::tray::MAIN_LABEL, "trade-login-done", LoginDone { error: saved.err() });
        let _ = app.emit("trade-login-changed", ());
        let _ = window.destroy();
        return;
    }
}

#[derive(Clone, serde::Serialize)]
struct LoginDone {
    error: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::is_site;

    #[test]
    fn only_the_sites_own_pages() {
        let page = |url: &str| is_site(&url.parse().unwrap());
        assert!(page("https://pathofexile2.com/trade"));
        assert!(page("https://br.pathofexile2.com/login?redir=/trade"));
        assert!(!page("https://notpathofexile2.com/trade"));
        assert!(!page("http://pathofexile2.com/trade"));
        assert!(!page("https://steamcommunity.com/openid/login"));
        assert!(!page("https://pathofexile2.com.example.org/trade"));
    }
}
