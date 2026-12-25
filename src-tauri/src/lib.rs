//! Garimpo: the windows' side, with all that the pages can't do by themselves.

mod chat_command;
mod client_log;
mod crash;
mod debug;
mod diagnostics;
mod dock;
mod game_exit;
mod hot_corner;
mod hotkeys;
mod hunter;
mod hunter_core;
mod install;
mod item_check;
mod item_copy;
mod labels;
mod library;
mod log;
mod moved_in;
mod names_key;
mod notes;
mod ocr;
mod overlay;
mod played;
mod prices;
mod pulse;
mod screen_read;
mod session;
mod settings;
mod trade;
mod trade_login_window;
mod trade_session;
mod transfer;
mod tray;
mod turn;
mod unique_colour;
mod wealth;
mod win;

/// What the sites are told.
pub const USER_AGENT: &str = concat!("Garimpo/", env!("CARGO_PKG_VERSION"));

pub fn run() {
    if !install::webview_ready() {
        return;
    }
    let moved_in = moved_in::run();
    tauri::Builder::default()
        // Before the others: started again, Garimpo only shows the window of the one that runs.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| tray::show_main_window(app)))
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_opener::init())
        .on_window_event(tray::on_window_event)
        .manage(overlay::OverlayState::default())
        .manage(settings::SettingsState::default())
        .invoke_handler(tauri::generate_handler![
            notes::read_note,
            notes::place_note,
            notes::hide_note,
            notes::edit_note,
            wealth::wealth_capture,
            played::played_answers,
            played::send_played,
            played::played_window,
            session::session_events,
            item_copy::copy_price_note,
            overlay::show_overlay,
            overlay::hide_overlay,
            overlay::overlay_max_height,
            overlay::set_overlay_pinned,
            overlay::remember_overlay_position,
            overlay::fit_overlay_height,
            overlay::overlay_ready,
            labels::show_labels,
            labels::hide_labels,
            trade::trade_search,
            trade::trade_exchange,
            trade::trade_fetch,
            trade::trade_travel,
            trade_session::trade_login_status,
            trade_session::trade_login_set,
            trade_session::trade_login_clear,
            trade_login_window::trade_login_open,
            prices::price_leagues,
            prices::price_overview,
            prices::price_pairs,
            prices::unique_overview,
            hunter::hunter_sync,
            hunter::hunter_alert,
            hunter::hunter_current,
            hunter::game_open,
            dock::dock_fit,
            dock::dock_drag,
            dock::dock_open,
            tray::minimize_main_window,
            tray::open_options,
            tray::open_help,
            tray::back_to_overlay,
            overlay::overlay_keyboard,
            transfer::export_settings,
            transfer::import_pick,
            transfer::import_apply,
            library::saved_list,
            library::saved_get,
            library::saved_put,
            library::saved_rename,
            library::saved_delete,
            settings::get_settings,
            settings::save_settings,
            log::log_message,
            crash::report_crash,
            crash::take_pending_crash,
            install::install_source,
            install::startup_get,
            install::startup_set,
            diagnostics::diagnostic_info,
            diagnostics::open_log,
            debug::debug_status,
            debug::debug_record,
            debug::debug_line,
            debug::debug_report,
            debug::open_debug_report,
        ])
        .setup(move |app| {
            log::init(app.handle());
            log::line(format!("Garimpo {} started ({:?}).", app.package_info().version, install::source()));
            moved_in.iter().for_each(log::line);
            crash::install(app.handle());
            // For the live searches. An error: one is there already.
            #[allow(deprecated)]
            let _ = rustls::crypto::ring::default_provider().install_default();
            settings::current(app.handle());
            tray::create(app)?;
            for start in [notes::start, hot_corner::start, hotkeys::start, pulse::start] {
                start(app.handle().clone());
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Garimpo could not start");
}
