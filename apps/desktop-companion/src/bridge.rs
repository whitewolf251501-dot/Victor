use std::{
    env, fs,
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc::Sender,
        Arc,
    },
    thread,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use serde::Deserialize;
use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
use windows::Win32::UI::WindowsAndMessaging::PostMessageW;

pub const DEFAULT_BRIDGE_PORT: u16 = 47821;
pub const MAX_BODY_BYTES: usize = 16 * 1024;
pub const WM_BRIDGE_EVENT: u32 = 0x8000 + 2; // WM_APP + 2

#[derive(Debug, Clone)]
pub enum BridgeCommand {
    SetState {
        state: String,
        verified_execution_id: Option<String>,
        caption: Option<String>,
        ttl_ms: Option<u32>,
    },
    Notify {
        title: String,
        body: Option<String>,
        ttl_ms: Option<u32>,
    },
    WindowAction {
        action: String,
    },
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct StatePayload {
    state: String,
    #[serde(default)]
    verified_execution_id: Option<String>,
    #[serde(default)]
    caption: Option<String>,
    #[serde(default)]
    ttl_ms: Option<u32>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct NotifyPayload {
    title: String,
    #[serde(default)]
    body: Option<String>,
    #[serde(default)]
    ttl_ms: Option<u32>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct WindowPayload {
    action: String,
}

pub fn companion_data_dir() -> PathBuf {
    let root = env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(env::temp_dir);
    root.join("VictorCompanion")
}

pub fn token_file_path() -> PathBuf {
    companion_data_dir().join("bridge.token")
}

pub fn generate_token() -> String {
    // Generate a 256-bit hex token using process/thread/time entropy without extra crates.
    let mut seed: [u8; 32] = [0; 32];
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let pid = std::process::id() as u128;
    let stack_addr = (&seed as *const _ as usize) as u128;
    let mut state = now ^ (pid.rotate_left(37)) ^ (stack_addr.rotate_left(19)) ^ 0x9E37_79B9_7F4A_7C15_F39C_C060_5CED_C834;
    for chunk in seed.chunks_exact_mut(8) {
        // splitmix64-style mixing
        state = state.wrapping_add(0x9E37_79B9_7F4A_7C15_u128);
        let mut z = (state as u64) ^ ((state >> 64) as u64);
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z = z ^ (z >> 31);
        chunk.copy_from_slice(&z.to_le_bytes());
    }
    // Use Windows BCryptGenRandom if available via simple OS fallback?
    // Above uses high-res nanos + ASLR stack address + PID, formatted as 64 hex chars.
    let mut hex = String::with_capacity(64);
    for byte in seed {
        hex.push_str(&format!("{byte:02x}"));
    }
    hex
}

pub fn write_token_file(token: &str) -> std::io::Result<PathBuf> {
    let dir = companion_data_dir();
    fs::create_dir_all(&dir)?;
    let path = token_file_path();
    fs::write(&path, format!("{token}\n"))?;
    Ok(path)
}

pub fn cleanup_token_file() {
    let _ = fs::remove_file(token_file_path());
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff: u8 = 0;
    for (x, y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn valid_state_name(state: &str) -> bool {
    matches!(
        state,
        "idle"
            | "listening"
            | "thinking"
            | "speaking"
            | "notification"
            | "success"
            | "error"
            | "offline"
            | "sleeping"
            | "wake-up"
            | "walking"
            | "running"
            | "working"
            | "sitting"
            | "looking"
            | "waving"
            | "dancing"
    )
}

fn send_http(stream: &mut TcpStream, status: &str, body: &str) {
    let response = format!(
        "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(response.as_bytes());
    let _ = stream.flush();
}

fn read_http_request(stream: &mut TcpStream) -> Option<(String, String, Option<String>, Vec<u8>)> {
    let _ = stream.set_read_timeout(Some(Duration::from_millis(1000)));
    let mut buf = Vec::with_capacity(2048);
    let mut temp = [0u8; 2048];
    let header_end;

    loop {
        match stream.read(&mut temp) {
            Ok(0) => return None,
            Ok(n) => {
                buf.extend_from_slice(&temp[..n]);
                if let Some(pos) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
                    header_end = pos + 4;
                    break;
                }
                if buf.len() > MAX_BODY_BYTES + 4096 {
                    return None;
                }
            }
            Err(_) => return None,
        }
    }

    let header_text = std::str::from_utf8(&buf[..header_end]).ok()?;
    let mut lines = header_text.split("\r\n");
    let request_line = lines.next()?;
    let mut parts = request_line.split_whitespace();
    let method = parts.next()?.to_string();
    let path = parts.next()?.to_string();

    let mut content_length: usize = 0;
    let mut token: Option<String> = None;

    for line in lines {
        if let Some((name, value)) = line.split_once(':') {
            let key = name.trim().to_ascii_lowercase();
            let val = value.trim();
            if key == "content-length" {
                content_length = val.parse::<usize>().ok()?;
            } else if key == "x-victor-bridge-token" {
                token = Some(val.to_string());
            }
        }
    }

    if content_length > MAX_BODY_BYTES {
        return Some((method, path, token, vec![0; MAX_BODY_BYTES + 1]));
    }

    let mut body = buf[header_end..].to_vec();
    while body.len() < content_length {
        match stream.read(&mut temp) {
            Ok(0) => break,
            Ok(n) => {
                body.extend_from_slice(&temp[..n]);
                if body.len() > MAX_BODY_BYTES {
                    return Some((method, path, token, vec![0; MAX_BODY_BYTES + 1]));
                }
            }
            Err(_) => break,
        }
    }
    body.truncate(content_length);

    Some((method, path, token, body))
}

pub struct BridgeHandle {
    pub port: u16,
    stop: Arc<AtomicBool>,
}

impl BridgeHandle {
    pub fn stop(&self) {
        self.stop.store(true, Ordering::Relaxed);
        // Poke the listener so accept() returns promptly.
        let _ = TcpStream::connect(("127.0.0.1", self.port));
        cleanup_token_file();
    }
}

pub fn start_bridge(
    hwnd_raw: isize,
    sender: Sender<BridgeCommand>,
    current_state: Arc<std::sync::Mutex<String>>,
) -> Option<BridgeHandle> {
    let port = env::var("VICTOR_COMPANION_PORT")
        .ok()
        .and_then(|v| v.parse::<u16>().ok())
        .unwrap_or(DEFAULT_BRIDGE_PORT);

    let listener = TcpListener::bind(("127.0.0.1", port)).ok()?;
    let token = generate_token();
    let _ = write_token_file(&token);
    let stop = Arc::new(AtomicBool::new(false));
    let stop_thread = stop.clone();

    thread::spawn(move || {
        for incoming in listener.incoming() {
            if stop_thread.load(Ordering::Relaxed) {
                break;
            }
            let Ok(mut stream) = incoming else {
                continue;
            };
            let Some((method, path, req_token, body)) = read_http_request(&mut stream) else {
                send_http(&mut stream, "400 Bad Request", r#"{"ok":false,"error":"malformed request"}"#);
                continue;
            };

            if body.len() > MAX_BODY_BYTES {
                send_http(&mut stream, "413 Payload Too Large", r#"{"ok":false,"error":"payload exceeds 16KB"}"#);
                continue;
            }

            if method == "GET" && path == "/v1/health" {
                let state = current_state
                    .lock()
                    .map(|g| g.clone())
                    .unwrap_or_else(|_| "unknown".into());
                let resp = format!(
                    r#"{{"ok":true,"app":"victor-companion","version":"0.1.0","port":{port},"state":"{state}"}}"#
                );
                send_http(&mut stream, "200 OK", &resp);
                continue;
            }

            // All mutating endpoints require strict loopback token auth.
            let authorized = req_token
                .as_deref()
                .map(|t| constant_time_eq(t.as_bytes(), token.as_bytes()))
                .unwrap_or(false);

            if !authorized {
                send_http(&mut stream, "401 Unauthorized", r#"{"ok":false,"error":"invalid or missing X-Victor-Bridge-Token"}"#);
                continue;
            }

            match (method.as_str(), path.as_str()) {
                ("POST", "/v1/state") => match serde_json::from_slice::<StatePayload>(&body) {
                    Ok(payload) => {
                        let target = payload.state.trim().to_ascii_lowercase();
                        if !valid_state_name(&target) {
                            send_http(
                                &mut stream,
                                "400 Bad Request",
                                r#"{"ok":false,"error":"unsupported state"}"#,
                            );
                            continue;
                        }
                        // AC-04 Invariant: success state requires verifiedExecutionId evidence.
                        if target == "success"
                            && payload
                                .verified_execution_id
                                .as_deref()
                                .map(str::trim)
                                .unwrap_or("")
                                .is_empty()
                        {
                            send_http(
                                &mut stream,
                                "422 Unprocessable Entity",
                                r#"{"ok":false,"error":"AC-04 violation: success state requires verifiedExecutionId"}"#,
                            );
                            continue;
                        }
                        let _ = sender.send(BridgeCommand::SetState {
                            state: target.clone(),
                            verified_execution_id: payload.verified_execution_id,
                            caption: payload.caption,
                            ttl_ms: payload.ttl_ms,
                        });
                        unsafe {
                            let _ = PostMessageW(
                                Some(HWND(hwnd_raw as *mut _)),
                                WM_BRIDGE_EVENT,
                                WPARAM(0),
                                LPARAM(0),
                            );
                        }
                        let resp = format!(r#"{{"ok":true,"state":"{target}"}}"#);
                        send_http(&mut stream, "200 OK", &resp);
                    }
                    Err(_) => {
                        send_http(&mut stream, "400 Bad Request", r#"{"ok":false,"error":"invalid JSON payload"}"#);
                    }
                },
                ("POST", "/v1/notify") => match serde_json::from_slice::<NotifyPayload>(&body) {
                    Ok(payload) => {
                        let title = payload.title.trim().chars().take(64).collect::<String>();
                        if title.is_empty() {
                            send_http(&mut stream, "400 Bad Request", r#"{"ok":false,"error":"title is required"}"#);
                            continue;
                        }
                        let body_text = payload
                            .body
                            .map(|b| b.trim().chars().take(180).collect::<String>())
                            .filter(|b| !b.is_empty());
                        let _ = sender.send(BridgeCommand::Notify {
                            title,
                            body: body_text,
                            ttl_ms: payload.ttl_ms,
                        });
                        unsafe {
                            let _ = PostMessageW(
                                Some(HWND(hwnd_raw as *mut _)),
                                WM_BRIDGE_EVENT,
                                WPARAM(0),
                                LPARAM(0),
                            );
                        }
                        send_http(&mut stream, "200 OK", r#"{"ok":true,"notified":true}"#);
                    }
                    Err(_) => {
                        send_http(&mut stream, "400 Bad Request", r#"{"ok":false,"error":"invalid JSON payload"}"#);
                    }
                },
                ("POST", "/v1/window") => match serde_json::from_slice::<WindowPayload>(&body) {
                    Ok(payload) => {
                        let action = payload.action.trim().to_ascii_lowercase();
                        if !matches!(
                            action.as_str(),
                            "show" | "hide" | "home" | "pause" | "resume" | "reduced-motion" | "click-through" | "showcase"
                        ) {
                            send_http(&mut stream, "400 Bad Request", r#"{"ok":false,"error":"unsupported window action"}"#);
                            continue;
                        }
                        let _ = sender.send(BridgeCommand::WindowAction {
                            action: action.clone(),
                        });
                        unsafe {
                            let _ = PostMessageW(
                                Some(HWND(hwnd_raw as *mut _)),
                                WM_BRIDGE_EVENT,
                                WPARAM(0),
                                LPARAM(0),
                            );
                        }
                        let resp = format!(r#"{{"ok":true,"action":"{action}"}}"#);
                        send_http(&mut stream, "200 OK", &resp);
                    }
                    Err(_) => {
                        send_http(&mut stream, "400 Bad Request", r#"{"ok":false,"error":"invalid JSON payload"}"#);
                    }
                },
                _ => {
                    send_http(&mut stream, "404 Not Found", r#"{"ok":false,"error":"not found"}"#);
                }
            }
        }
    });

    Some(BridgeHandle { port, stop })
}
