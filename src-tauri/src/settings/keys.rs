//! The keys and mouse buttons of the shortcuts.

use serde::{Deserialize, Deserializer, Serialize, de::Error};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Binding {
    /// What it types on a QWERTY keyboard ("KeyV", "F5", "AltLeft"), whatever the user's; or "MouseLeft", "MouseRight",
    /// "MouseMiddle", "MouseBack", "MouseForward". "": no key, so the shortcut is off.
    pub code: String,
    /// Windows' number for it.
    pub vk: u32,
    /// Of "Ctrl", "Alt" and "Shift".
    #[serde(default)]
    pub modifiers: Vec<String>,
    /// As the user reads it: "Alt + V".
    pub label: String,
}

impl Binding {
    pub fn none() -> Self {
        Self { code: String::new(), vk: 0, modifiers: Vec::new(), label: "Not set".into() }
    }
    fn plain(code: &str, vk: u32, label: &str) -> Self {
        Self { code: code.into(), vk, modifiers: Vec::new(), label: label.into() }
    }
    /// Alt with a letter.
    fn alt(letter: char) -> Self {
        Self { code: format!("Key{letter}"), vk: letter.into(), modifiers: vec!["Alt".into()], label: format!("Alt + {letter}") }
    }

    pub fn is_set(&self) -> bool {
        !self.code.is_empty()
    }
    pub fn is_mouse(&self) -> bool {
        self.code.starts_with("Mouse")
    }
    pub fn has(&self, modifier: &str) -> bool {
        self.modifiers.iter().any(|held| held == modifier)
    }
}

/// Each shortcut with the key it starts with.
macro_rules! shortcuts {
    ($($(#[$about:meta])* $name:ident = $start:expr;)*) => {
        #[derive(Clone, Debug, Serialize, Deserialize)]
        #[serde(rename_all = "camelCase", default)]
        pub struct Shortcuts { $($(#[$about])* pub $name: Binding,)* }

        impl Default for Shortcuts {
            fn default() -> Self {
                Self { $($name: $start,)* }
            }
        }
        impl Shortcuts {
            pub fn none() -> Self {
                Self { $($name: Binding::none(),)* }
            }
        }
    };
}

shortcuts! {
    /// Copies the item under the mouse and shows what it can roll…
    mod_check = Binding::alt('V');
    /// …and stays without a key held.
    mod_check_sticky = Binding::none();
    /// Held, it keeps the overlay on screen while the mouse goes elsewhere.
    keep_open = Binding::plain("AltLeft", 0x12, "Alt");
    /// The game has this key back as soon as the overlay is gone.
    close_overlay = Binding::plain("Escape", 0x1b, "Escape");
    /// Garimpo's window.
    show_window = Binding::none();
    /// Copies the item under the mouse and shows what it sells for…
    trade_search = Binding::alt('F');
    /// …or opens its search on the trade site.
    trade_site = Binding::alt('T');
    /// Writes /hideout in the game's chat, where the user allowed chat commands.
    hideout = Binding::plain("F5", 0x74, "F5");
    /// Reads what is on screen and can't be copied.
    screen_read = Binding::alt('B');
    /// Copies the item under the mouse and puts it beside the user's own.
    compare = Binding::none();
    /// Copies the item under the mouse and opens the craft simulation on it.
    advanced_crafting = Binding::none();
    /// Opens the full trade search, on the item under the mouse if there is one.
    advanced_trading = Binding::none();
    notepad = Binding::none();
    /// Goes to the hideout of who sells the hunter's offer on screen: one press, one request.
    buy_offer = Binding::plain("F6", 0x75, "F6");
    /// Puts that offer away, before the overlay under it: they share the key.
    dismiss_offer = Binding::plain("Escape", 0x1b, "Escape");
}

/// The second keys: a shortcut that isn't in the file has none, not a copy of its first.
pub(super) fn second_keys<'de, D: Deserializer<'de>>(file: D) -> Result<Shortcuts, D::Error> {
    let mut all = serde_json::to_value(Shortcuts::none()).map_err(D::Error::custom)?;
    super::merge(&mut all, serde_json::Value::deserialize(file)?);
    serde_json::from_value(all).map_err(D::Error::custom)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn first_keys() {
        let keys = Shortcuts::default();
        assert_eq!(keys.mod_check, Binding { code: "KeyV".into(), vk: 0x56, modifiers: vec!["Alt".into()], label: "Alt + V".into() });
        assert_eq!((keys.buy_offer.vk, keys.hideout.vk, keys.keep_open.vk), (0x75, 0x74, 0x12));
        for unset in [keys.mod_check_sticky, keys.show_window, keys.compare, keys.advanced_crafting, keys.advanced_trading, keys.notepad] {
            assert!(!unset.is_set());
        }
    }

    #[test]
    fn modifiers_and_mouse() {
        let back = Binding { code: "MouseBack".into(), vk: 5, modifiers: vec!["Ctrl".into()], label: String::new() };
        assert!(back.is_mouse() && back.has("Ctrl") && !back.has("Alt"));
        assert!(!Binding::alt('V').is_mouse());
    }
}
