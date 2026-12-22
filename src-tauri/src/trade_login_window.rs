//! "Log in with Path of Exile": the official site in a window of its own, where the user logs in as
//! in a browser. Garimpo then takes the session (POESESSID) from it, so nothing has to be copied.
//!
//! - The page is the site's own: Garimpo neither sees nor keeps the password. No command of the app
//!   can be called from it (the window is in no file of capabilities/).
//! - The site gives a POESESSID to visitors too: it is saved only once the site says it is logged in.
//! - Private browsing: nothing stays on the disk but the session, encrypted (trade_session.rs).

use std::time::Duration;

use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Emitter, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use crate::{debug, trade, trade_session};

const LABEL: &str = "poe-login";
const HOST: &str = "www.pathofexile.com";

/// Opens the login window, or brings the one already open to the front.
#[tauri::command]
pub async fn trade_login_open(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(LABEL) {
        return window.set_focus().map_err(|e| e.to_string());
    }
    let url: Url = format!("https://{HOST}/login").parse().map_err(|_| "bad address")?;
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
            if may_be_logged_in(page.url()) {
                // Not here: reading cookies from an event handler hangs on Windows.
                tauri::async_runtime::spawn(take_session(window));
            }
        });
    if let Some(main) = app.get_webview_window(crate::tray::MAIN_LABEL) {
        builder = builder.parent(&main).map_err(|e| e.to_string())?;
    }
    builder.build().map_err(|e| e.to_string())?;
    debug::line("[trade] login window opened");
    Ok(())
}

/// A page of the site itself (or of its translations, br.pathofexile.com), past its login form.
fn may_be_logged_in(url: &Url) -> bool {
    url.scheme() == "https" && url.host_str().is_some_and(|h| h == HOST || h.ends_with(".pathofexile.com")) && !url.path().starts_with("/login")
}

/// Saves the window's session if it is a logged-in one, then closes the window.
async fn take_session(window: WebviewWindow) {
    let app = window.app_handle().clone();
    let reader = window.clone();
    let cookies = tauri::async_runtime::spawn_blocking(move || {
        // The cookie of the page that has just loaded may take a moment to be there.
        std::thread::sleep(Duration::from_millis(300));
        reader.cookies_for_url(format!("https://{HOST}/").parse().ok()?).ok()
    });
    let Some(cookies) = cookies.await.ok().flatten() else {
        debug::line("[trade] login window: cookies not readable");
        return;
    };
    let Some(id) = cookies.iter().find(|c| c.name() == "POESESSID").and_then(|c| trade_session::clean_id(c.value())) else {
        return;
    };
    let Some(account) = trade::check_login(&id).await else {
        return;
    };
    // Closed meanwhile: the user changed their mind.
    if app.get_webview_window(LABEL).is_none() {
        return;
    }
    let saved = trade_session::store(&app, Some(id));
    debug::line(if saved.is_ok() { "[trade] login saved from the site's window (value not logged)" } else { "[trade] login not saved" });
    let _ = app.emit_to(crate::tray::MAIN_LABEL, "trade-login-done", LoginDone { account, error: saved.err() });
    let _ = app.emit("trade-login-changed", ());
    let _ = window.destroy();
}

#[derive(Clone, serde::Serialize)]
struct LoginDone {
    /// "Name#1234", when the site says it.
    account: Option<String>,
    error: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::may_be_logged_in;

    #[test]
    fn only_the_sites_own_pages_past_the_form() {
        let page = |url: &str| may_be_logged_in(&url.parse().unwrap());
        assert!(page("https://www.pathofexile.com/my-account"));
        assert!(page("https://www.pathofexile.com/"));
        assert!(page("https://br.pathofexile.com/my-account"));
        assert!(!page("https://notpathofexile.com/my-account"));
        assert!(!page("https://www.pathofexile.com/login"));
        assert!(!page("https://www.pathofexile.com/login/steam"));
        assert!(!page("http://www.pathofexile.com/my-account"));
        assert!(!page("https://steamcommunity.com/openid/login"));
        assert!(!page("https://www.pathofexile.com.example.org/my-account"));
    }
}
