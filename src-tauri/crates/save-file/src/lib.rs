//! The desktop app's one file writer (bug, owner 14 Dec 2026: *"save excel is not
//! working"* in the Mac app).
//!
//! WHY IT EXISTS: the desktop app loads https://www.setnayan.com in WKWebView /
//! WebView2, and every save on the site ends in an object-URL `<a download>`
//! click. The app had no download handling, so that click did nothing: Save as
//! Excel, every Prints PDF, every QR silently saved nothing. The page now hands
//! the file's bytes to the `save_download` command instead, and this crate
//! decides what lands on disk.
//!
//! WHAT IT WILL WRITE, AND NOTHING ELSE:
//!   · into the ONE folder the caller passes (the command passes the user's
//!     Downloads folder and nothing else; the page never names a folder);
//!   · under a scrubbed name: no path separators, no leading dots (no hidden
//!     files, no `..`), no characters Windows or Finder refuse, no Windows
//!     device names, at most `MAX_NAME_CHARS` characters, extension kept;
//!   · as a NEW file: `create_new`, so it never overwrites, never follows a
//!     symlink already sitting at that name; a taken name becomes
//!     "name (2).csv", "name (3).csv" … like a browser does;
//!   · at most `MAX_BYTES` bytes, and never an empty file (an empty answer is a
//!     failed file, and saying "saved" for it would be a lie).

use base64::Engine as _;
use std::fs::OpenOptions;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};

/// The largest file the app will save: 100 MB. The biggest real save today is a
/// Prints PDF of every guest's pass; this is far above it and far below
/// anything that would strain the webview holding the base64 copy.
pub const MAX_BYTES: usize = 100 * 1024 * 1024;

/// The longest file name written, in characters (extension included).
pub const MAX_NAME_CHARS: usize = 120;

/// How many "name (n).ext" candidates are tried before giving up.
pub const MAX_COPIES: u32 = 999;

/// The name used when the page's name scrubs down to nothing.
pub const FALLBACK_NAME: &str = "Setnayan file";

/// Why nothing was saved. `code()` is the stable word the page maps to a sentence.
#[derive(Debug)]
pub enum SaveError {
    /// The data was not valid base64.
    BadData,
    /// The file has no bytes.
    Empty,
    /// The file is over `MAX_BYTES`.
    TooLarge,
    /// Every name up to "(MAX_COPIES)" is taken.
    NoFreeName,
    /// The disk said no (no permission, disk full, folder missing …).
    Io(std::io::Error),
}

impl SaveError {
    pub fn code(&self) -> &'static str {
        match self {
            SaveError::BadData => "bad_data",
            SaveError::Empty => "empty",
            SaveError::TooLarge => "too_large",
            SaveError::NoFreeName => "no_free_name",
            SaveError::Io(_) => "write_failed",
        }
    }
}

/// Windows refuses these as a file's stem whatever the extension ("CON.csv").
const WINDOWS_DEVICE_NAMES: &[&str] = &[
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

/// Scrub a name the page sent into one safe file name. Never returns an empty
/// string, a name with a path separator, or a name starting with a dot.
pub fn sanitize_file_name(raw: &str) -> String {
    // 1. Every character a file system or Finder would read as structure becomes "-".
    let replaced: String = raw
        .chars()
        .map(|c| match c {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '-',
            c if c.is_control() => '-',
            c => c,
        })
        .collect();
    // 2. No leading dots or spaces (hidden files, `..`), no trailing dots or
    //    spaces (Windows drops them silently, so the saved name would differ).
    let trimmed = replaced.trim_matches(|c: char| c == '.' || c.is_whitespace());
    let mut name = if trimmed.is_empty() {
        FALLBACK_NAME.to_string()
    } else {
        trimmed.to_string()
    };
    // 3. A Windows device name gets a prefix rather than being written as a device.
    let stem_upper = split_ext(&name).0.to_ascii_uppercase();
    if WINDOWS_DEVICE_NAMES.contains(&stem_upper.as_str()) {
        name = format!("Setnayan-{name}");
    }
    // 4. The length cap, in characters, keeping the extension.
    cap_length(&name)
}

/// `("Guest-list", ".csv")`. A name with no dot, or whose only dot is first,
/// has no extension. Extensions longer than 10 characters are not treated as one.
fn split_ext(name: &str) -> (&str, &str) {
    match name.rfind('.') {
        Some(i) if i > 0 && name[i..].chars().count() <= 11 => (&name[..i], &name[i..]),
        _ => (name, ""),
    }
}

fn cap_length(name: &str) -> String {
    if name.chars().count() <= MAX_NAME_CHARS {
        return name.to_string();
    }
    let (stem, ext) = split_ext(name);
    let keep = MAX_NAME_CHARS - ext.chars().count();
    let stem: String = stem.chars().take(keep).collect();
    let stem = stem.trim_end_matches(|c: char| c == '.' || c.is_whitespace());
    format!("{stem}{ext}")
}

/// The n-th candidate for a name: n = 1 is the name itself, n = 2 is
/// "Guest-list (2).csv". The copy number never pushes the name past the cap.
pub fn numbered_name(name: &str, n: u32) -> String {
    if n <= 1 {
        return name.to_string();
    }
    let (stem, ext) = split_ext(name);
    let suffix = format!(" ({n})");
    let room = MAX_NAME_CHARS.saturating_sub(ext.chars().count() + suffix.chars().count());
    let stem: String = stem.chars().take(room).collect();
    format!("{stem}{suffix}{ext}")
}

/// Decode the page's base64 into bytes, refusing an oversized file BEFORE the
/// decode allocates it, and refusing an empty one.
pub fn decode_file(data_base64: &str) -> Result<Vec<u8>, SaveError> {
    // A tolerant read: a `data:…;base64,` prefix (FileReader.readAsDataURL) is dropped.
    let data = match data_base64.find(";base64,") {
        Some(i) if data_base64.starts_with("data:") => &data_base64[i + ";base64,".len()..],
        _ => data_base64,
    };
    // 4 characters carry 3 bytes; anything longer than the cap's encoding is over it.
    if data.len() > MAX_BYTES.div_ceil(3) * 4 {
        return Err(SaveError::TooLarge);
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data)
        .map_err(|_| SaveError::BadData)?;
    check_size(bytes.len())?;
    Ok(bytes)
}

/// The size rule, on its own: never empty, never over `MAX_BYTES`.
pub fn check_size(len: usize) -> Result<(), SaveError> {
    if len == 0 {
        return Err(SaveError::Empty);
    }
    if len > MAX_BYTES {
        return Err(SaveError::TooLarge);
    }
    Ok(())
}

/// Write `bytes` into `dir` under the scrubbed `raw_name`, as a new file, taking
/// "name (2).ext" … when the name is taken. Returns the path written. A failed
/// write removes its partial file: half a spreadsheet is not "saved".
pub fn save_into(dir: &Path, raw_name: &str, bytes: &[u8]) -> Result<PathBuf, SaveError> {
    check_size(bytes.len())?;
    let name = sanitize_file_name(raw_name);
    for n in 1..=MAX_COPIES {
        let path = dir.join(numbered_name(&name, n));
        let mut file = match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(f) => f,
            Err(e) if e.kind() == ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(SaveError::Io(e)),
        };
        if let Err(e) = file.write_all(bytes).and_then(|_| file.sync_all()) {
            drop(file);
            let _ = std::fs::remove_file(&path);
            return Err(SaveError::Io(e));
        }
        return Ok(path);
    }
    Err(SaveError::NoFreeName)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};

    fn scratch_dir() -> PathBuf {
        static N: AtomicU32 = AtomicU32::new(0);
        let dir = std::env::temp_dir().join(format!(
            "setnayan-save-file-test-{}-{}",
            std::process::id(),
            N.fetch_add(1, Ordering::SeqCst)
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn a_plain_name_is_kept() {
        assert_eq!(
            sanitize_file_name("Guest-list-2026-12-14.csv"),
            "Guest-list-2026-12-14.csv"
        );
        assert_eq!(
            sanitize_file_name("Ana & Ben — passes.pdf"),
            "Ana & Ben — passes.pdf"
        );
    }

    #[test]
    fn a_name_can_never_climb_out_of_the_folder() {
        for raw in [
            "../../etc/passwd",
            "..\\..\\Windows\\win.ini",
            "/etc/passwd",
            "a/b\\c.csv",
            "C:\\x.csv",
        ] {
            let name = sanitize_file_name(raw);
            assert!(
                !name.contains('/') && !name.contains('\\') && !name.contains(':'),
                "{raw} -> {name}"
            );
            assert!(!name.starts_with('.'), "{raw} -> {name}");
        }
        assert_eq!(sanitize_file_name("../../etc/passwd"), "-..-etc-passwd");
    }

    #[test]
    fn no_hidden_files_and_no_empty_names() {
        assert_eq!(sanitize_file_name(".bashrc"), "bashrc");
        assert_eq!(sanitize_file_name("...csv"), "csv");
        assert_eq!(sanitize_file_name(".."), FALLBACK_NAME);
        assert_eq!(sanitize_file_name(""), FALLBACK_NAME);
        assert_eq!(sanitize_file_name("   "), FALLBACK_NAME);
        assert_eq!(sanitize_file_name("report.pdf. "), "report.pdf");
    }

    #[test]
    fn control_and_reserved_characters_become_dashes() {
        assert_eq!(sanitize_file_name("a\u{0}b\nc\t.csv"), "a-b-c-.csv");
        assert_eq!(sanitize_file_name("what?<>|\"*.csv"), "what------.csv");
    }

    #[test]
    fn windows_device_names_are_prefixed() {
        assert_eq!(sanitize_file_name("CON.csv"), "Setnayan-CON.csv");
        assert_eq!(sanitize_file_name("nul"), "Setnayan-nul");
        assert_eq!(sanitize_file_name("CONSOLE.csv"), "CONSOLE.csv");
    }

    #[test]
    fn a_long_name_is_capped_and_keeps_its_extension() {
        let long = format!("{}.pdf", "é".repeat(500));
        let name = sanitize_file_name(&long);
        assert_eq!(name.chars().count(), MAX_NAME_CHARS);
        assert!(name.ends_with(".pdf"));
    }

    #[test]
    fn copies_are_numbered_like_a_browser() {
        assert_eq!(numbered_name("Guest-list.csv", 1), "Guest-list.csv");
        assert_eq!(numbered_name("Guest-list.csv", 2), "Guest-list (2).csv");
        assert_eq!(numbered_name("README", 3), "README (3)");
        let long = format!("{}.csv", "b".repeat(MAX_NAME_CHARS - 4));
        let n = numbered_name(&long, 999);
        assert!(
            n.chars().count() <= MAX_NAME_CHARS && n.ends_with(" (999).csv"),
            "{n}"
        );
    }

    #[test]
    fn the_size_cap_and_the_empty_file_are_refused() {
        assert!(matches!(check_size(0), Err(SaveError::Empty)));
        assert!(check_size(1).is_ok());
        assert!(check_size(MAX_BYTES).is_ok());
        assert!(matches!(
            check_size(MAX_BYTES + 1),
            Err(SaveError::TooLarge)
        ));
        assert_eq!(SaveError::TooLarge.code(), "too_large");
    }

    #[test]
    fn base64_is_decoded_and_an_oversized_one_is_refused_before_decoding() {
        assert_eq!(decode_file("aGk=").unwrap(), b"hi");
        assert_eq!(decode_file("data:text/csv;base64,aGk=").unwrap(), b"hi");
        assert!(matches!(decode_file(""), Err(SaveError::Empty)));
        assert!(matches!(
            decode_file("not base64!"),
            Err(SaveError::BadData)
        ));
        let over = "A".repeat(MAX_BYTES.div_ceil(3) * 4 + 4);
        assert!(matches!(decode_file(&over), Err(SaveError::TooLarge)));
    }

    #[test]
    fn a_save_never_overwrites_and_takes_the_next_number() {
        let dir = scratch_dir();
        let first = save_into(&dir, "Guest-list.csv", b"one").unwrap();
        let second = save_into(&dir, "Guest-list.csv", b"two").unwrap();
        let third = save_into(&dir, "Guest-list.csv", b"three").unwrap();
        assert_eq!(first.file_name().unwrap(), "Guest-list.csv");
        assert_eq!(second.file_name().unwrap(), "Guest-list (2).csv");
        assert_eq!(third.file_name().unwrap(), "Guest-list (3).csv");
        assert_eq!(std::fs::read(&first).unwrap(), b"one");
        assert_eq!(std::fs::read(&second).unwrap(), b"two");
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_hostile_name_still_lands_inside_the_folder() {
        let dir = scratch_dir();
        let path = save_into(&dir, "../../escape.csv", b"x").unwrap();
        assert_eq!(path.parent().unwrap(), dir.as_path());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn an_empty_or_oversized_file_writes_nothing() {
        let dir = scratch_dir();
        assert!(matches!(
            save_into(&dir, "a.csv", b""),
            Err(SaveError::Empty)
        ));
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 0);
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_missing_folder_is_an_error_not_a_save() {
        let dir = scratch_dir().join("not-there");
        let err = save_into(&dir, "a.csv", b"x").unwrap_err();
        assert_eq!(err.code(), "write_failed");
    }
}
