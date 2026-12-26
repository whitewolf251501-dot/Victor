#![windows_subsystem = "windows"]

mod bridge;
mod toast;

use std::{
    collections::{HashMap, VecDeque},
    env, fs,
    mem::{size_of, zeroed},
    path::PathBuf,
    ptr::copy_nonoverlapping,
    sync::{
        mpsc::{self, Receiver},
        Arc, Mutex,
    },
    time::{SystemTime, UNIX_EPOCH},
};

use bridge::{companion_data_dir, start_bridge, BridgeCommand, BridgeHandle, WM_BRIDGE_EVENT};
use image::{DynamicImage, ImageReader, RgbaImage};
use rust_embed::RustEmbed;
use serde::Deserialize;
use toast::ToastWindow;
use windows::{
    core::{w, PCWSTR},
    Win32::{
        Foundation::{
            CloseHandle, GetLastError, COLORREF, ERROR_ALREADY_EXISTS, HANDLE, HINSTANCE, HWND,
            LPARAM, LRESULT, POINT, RECT, SIZE, WPARAM,
        },
        Graphics::Gdi::{
            CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, GetDC, GetMonitorInfoW,
            MonitorFromPoint, ReleaseDC, SelectObject, AC_SRC_ALPHA, AC_SRC_OVER, BITMAPINFO,
            BITMAPINFOHEADER, BI_RGB, BLENDFUNCTION, DIB_RGB_COLORS, HBITMAP, HGDIOBJ, MONITORINFO,
            MONITOR_DEFAULTTONEAREST,
        },
        System::{LibraryLoader::GetModuleHandleW, Threading::CreateMutexW},
        UI::{
            HiDpi::{SetProcessDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2},
            Input::KeyboardAndMouse::{ReleaseCapture, SetCapture},
            Shell::{
                Shell_NotifyIconW, NIF_ICON, NIF_MESSAGE, NIF_TIP, NIM_ADD, NIM_DELETE,
                NOTIFYICONDATAW,
            },
            WindowsAndMessaging::{
                AppendMenuW, CreatePopupMenu, CreateWindowExW, DefWindowProcW, DestroyMenu,
                DestroyWindow, DispatchMessageW, GetCursorPos, GetMessageW, GetWindowLongPtrW,
                GetWindowRect, IsWindowVisible, KillTimer, LoadCursorW, LoadIconW, PostQuitMessage,
                RegisterClassW, SetForegroundWindow, SetTimer, SetWindowLongPtrW, SetWindowPos,
                SetWindowTextW, ShowWindow, TrackPopupMenu, TranslateMessage, UpdateLayeredWindow,
                CREATESTRUCTW, CS_HREDRAW, CS_VREDRAW, CW_USEDEFAULT, GWL_EXSTYLE, GWLP_USERDATA,
                HWND_TOPMOST, IDC_ARROW, IDI_APPLICATION, MF_CHECKED, MF_POPUP, MF_SEPARATOR,
                MF_STRING, MF_UNCHECKED, MSG, SWP_FRAMECHANGED, SWP_NOMOVE, SWP_NOSIZE,
                SWP_NOZORDER, SW_HIDE, SW_SHOW, TPM_BOTTOMALIGN, TPM_LEFTALIGN, ULW_ALPHA,
                WINDOW_EX_STYLE, WM_APP, WM_COMMAND, WM_DESTROY, WM_LBUTTONDOWN, WM_LBUTTONUP,
                WM_MOUSEMOVE, WM_NCCREATE, WM_RBUTTONUP, WM_TIMER, WNDCLASSW, WS_EX_LAYERED,
                WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_EX_TRANSPARENT, WS_POPUP,
            },
        },
    },
};

const TIMER_ANIMATION: usize = 1;
const TIMER_AMBIENT: usize = 2;
const TIMER_SHOWCASE: usize = 3;
const SHOWCASE_INTERVAL_MS: u32 = 3200;
const TRAY_ID: u32 = 1;
const WM_TRAY: u32 = WM_APP + 1;
const MAX_CACHED_NON_IDLE_STATES: usize = 2;

const SHOWCASE_SEQUENCE: [(&str, &str); 11] = [
    ("sleeping", "Sleeping (Sleeping)"),
    ("wake-up", "Wake Up (LayToIdle)"),
    ("idle", "Standing Idle (Idle_A)"),
    ("walking", "Walking (Walk)"),
    ("running", "Running (Jog)"),
    ("thinking", "Meditating (Meditate)"),
    ("working", "Working / Tinkering (Fixing_Kneeling)"),
    ("sitting", "Sitting (Sitting_Idle)"),
    ("looking", "Looking Around (Confused)"),
    ("waving", "Waving (Help_One_Arm)"),
    ("dancing", "Dancing (Dance_Charleston)"),
];

const CMD_IDLE: usize = 100;
const CMD_LISTENING: usize = 101;
const CMD_THINKING: usize = 102;
const CMD_SPEAKING: usize = 103;
const CMD_NOTIFICATION: usize = 104;
const CMD_SUCCESS: usize = 105;
const CMD_ERROR: usize = 106;
const CMD_OFFLINE: usize = 107;

const CMD_SHOWCASE_TOGGLE: usize = 110;
const CMD_SC_SLEEPING: usize = 130;
const CMD_SC_WAKE_UP: usize = 131;
const CMD_SC_WALKING: usize = 132;
const CMD_SC_RUNNING: usize = 133;
const CMD_SC_MEDITATING: usize = 134;
const CMD_SC_WORKING: usize = 135;
const CMD_SC_SITTING: usize = 136;
const CMD_SC_STANDING: usize = 137;
const CMD_SC_LOOKING: usize = 138;
const CMD_SC_WAVING: usize = 139;
const CMD_SC_DANCING: usize = 140;

const CMD_PAUSE: usize = 120;
const CMD_REDUCED: usize = 121;
const CMD_CLICK_THROUGH: usize = 122;
const CMD_SHOW_HIDE: usize = 123;
const CMD_HOME: usize = 124;
const CMD_EXIT: usize = 125;

#[derive(RustEmbed)]
#[folder = "pet_bundle/"]
struct PetAssets;

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StateSpec {
    #[serde(default)]
    files: Vec<String>,
    #[serde(default)]
    durations_ms: Vec<u32>,
    #[serde(rename = "loop", default)]
    looped: bool,
    #[serde(default)]
    mirror_of: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PetConfig {
    id: String,
    display_name: String,
    frame_width: u32,
    frame_height: u32,
    scale: f32,
    #[serde(default = "default_margin")]
    screen_margin: i32,
    #[serde(default = "default_click_threshold")]
    click_threshold: i32,
    #[serde(default = "default_ambient_interval")]
    ambient_interval_ms: u32,
    #[serde(default)]
    click_actions: Vec<String>,
    #[serde(default)]
    ambient_actions: Vec<String>,
    states: HashMap<String, StateSpec>,
}

fn default_margin() -> i32 {
    24
}
fn default_click_threshold() -> i32 {
    7
}
fn default_ambient_interval() -> u32 {
    24_000
}

#[derive(Clone)]
struct Frame {
    width: i32,
    height: i32,
    bgra: Vec<u8>,
}

struct AppState {
    config: PetConfig,
    cache: HashMap<String, Vec<Frame>>,
    cache_order: VecDeque<String>,
    current_state: String,
    shared_state_name: Arc<Mutex<String>>,
    frame_index: usize,
    paused: bool,
    reduced_motion: bool,
    click_through: bool,
    showcase_active: bool,
    showcase_index: usize,
    dragging: bool,
    drag_origin: POINT,
    window_origin: POINT,
    last_drag_x: i32,
    click_index: usize,
    tray: NOTIFYICONDATAW,
    bridge_rx: Option<Receiver<BridgeCommand>>,
    bridge_handle: Option<BridgeHandle>,
    toast: Option<ToastWindow>,
    instance_mutex: HANDLE,
}

impl AppState {
    fn load(instance_mutex: HANDLE) -> Result<Self, String> {
        let config_bytes = PetAssets::get("desktop_pet.json").ok_or("missing desktop_pet.json")?;
        let config: PetConfig = serde_json::from_slice(config_bytes.data.as_ref())
            .map_err(|error| format!("invalid desktop_pet.json: {error}"))?;
        if !config.states.contains_key("idle") {
            return Err("idle state is required".into());
        }
        Ok(Self {
            config,
            cache: HashMap::new(),
            cache_order: VecDeque::new(),
            current_state: "idle".into(),
            shared_state_name: Arc::new(Mutex::new("idle".into())),
            frame_index: 0,
            paused: false,
            reduced_motion: false,
            click_through: false,
            showcase_active: false,
            showcase_index: 0,
            dragging: false,
            drag_origin: POINT::default(),
            window_origin: POINT::default(),
            last_drag_x: 0,
            click_index: 0,
            tray: unsafe { zeroed() },
            bridge_rx: None,
            bridge_handle: None,
            toast: None,
            instance_mutex,
        })
    }

    fn decode_state(&self, name: &str) -> Result<Vec<Frame>, String> {
        let spec = self
            .config
            .states
            .get(name)
            .ok_or_else(|| format!("unknown state: {name}"))?;
        let (files, mirror) = if let Some(source) = &spec.mirror_of {
            let source_spec = self
                .config
                .states
                .get(source)
                .ok_or("invalid mirrorOf state")?;
            (&source_spec.files, true)
        } else {
            (&spec.files, false)
        };
        if files.is_empty() {
            return Err(format!("state has no frames: {name}"));
        }
        files
            .iter()
            .map(|path| {
                let asset = PetAssets::get(path).ok_or_else(|| format!("missing frame: {path}"))?;
                let image = ImageReader::new(std::io::Cursor::new(asset.data.as_ref()))
                    .with_guessed_format()
                    .map_err(|error| error.to_string())?
                    .decode()
                    .map_err(|error| format!("cannot decode {path}: {error}"))?;
                frame_from_image(image, mirror, self.config.scale)
            })
            .collect()
    }

    fn ensure_state(&mut self, name: &str) -> Result<(), String> {
        if self.cache.contains_key(name) {
            if name != "idle" {
                self.cache_order.retain(|item| item != name);
                self.cache_order.push_back(name.to_string());
            }
            return Ok(());
        }
        let frames = self.decode_state(name)?;
        self.cache.insert(name.to_string(), frames);
        if name != "idle" {
            self.cache_order.push_back(name.to_string());
            while self.cache_order.len() > MAX_CACHED_NON_IDLE_STATES {
                if let Some(evicted) = self.cache_order.pop_front() {
                    if evicted != self.current_state {
                        self.cache.remove(&evicted);
                    } else {
                        self.cache_order.push_back(evicted);
                        break;
                    }
                }
            }
        }
        Ok(())
    }

    fn set_state(&mut self, hwnd: HWND, name: &str, restart: bool) {
        let target = if self.config.states.contains_key(name) {
            name
        } else {
            "idle"
        };
        if target == self.current_state && !restart {
            return;
        }
        if self.ensure_state(target).is_err() {
            if target != "idle" && self.ensure_state("idle").is_ok() {
                self.current_state = "idle".to_string();
                self.frame_index = 0;
                self.render(hwnd);
                self.schedule(hwnd);
            }
            return;
        }
        self.current_state = target.to_string();
        if let Ok(mut guard) = self.shared_state_name.lock() {
            *guard = self.current_state.clone();
        }
        self.frame_index = 0;
        self.render(hwnd);
        self.schedule(hwnd);
    }

    fn spec(&self) -> &StateSpec {
        &self.config.states[&self.current_state]
    }

    fn duration(&self) -> u32 {
        if self.reduced_motion {
            return 900;
        }
        let durations = &self.spec().durations_ms;
        durations
            .get(self.frame_index % durations.len().max(1))
            .copied()
            .unwrap_or(100)
            .max(30)
    }

    fn schedule(&self, hwnd: HWND) {
        unsafe {
            SetTimer(Some(hwnd), TIMER_ANIMATION, self.duration(), None);
        }
    }

    fn advance(&mut self, hwnd: HWND) {
        if self.paused {
            return;
        }
        let count = self
            .cache
            .get(&self.current_state)
            .map(Vec::len)
            .unwrap_or(0);
        if count == 0 {
            return;
        }
        let next = self.frame_index + 1;
        if next >= count {
            if self.spec().looped || self.dragging {
                self.frame_index = 0;
            } else {
                self.set_state(hwnd, "idle", true);
                return;
            }
        } else {
            self.frame_index = next;
        }
        self.render(hwnd);
        self.schedule(hwnd);
    }

    fn render(&self, hwnd: HWND) {
        let Some(frame) = self
            .cache
            .get(&self.current_state)
            .and_then(|frames| frames.get(self.frame_index))
        else {
            return;
        };
        unsafe {
            draw_layered(hwnd, frame);
        }
    }

    fn play_ambient(&mut self, hwnd: HWND) {
        if self.reduced_motion
            || self.dragging
            || self.paused
            || self.showcase_active
            || self.current_state != "idle"
            || self.config.ambient_actions.is_empty()
        {
            return;
        }
        let tick = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as usize;
        let action = self.config.ambient_actions[tick % self.config.ambient_actions.len()].clone();
        self.set_state(hwnd, &action, true);
    }

    unsafe fn start_showcase(&mut self, hwnd: HWND) {
        self.showcase_active = true;
        self.showcase_index = 0;
        self.play_current_showcase(hwnd);
        let _ = SetTimer(Some(hwnd), TIMER_SHOWCASE, SHOWCASE_INTERVAL_MS, None);
    }

    unsafe fn stop_showcase(&mut self, hwnd: HWND) {
        if self.showcase_active {
            self.showcase_active = false;
            let _ = KillTimer(Some(hwnd), TIMER_SHOWCASE);
        }
    }

    unsafe fn toggle_showcase(&mut self, hwnd: HWND) {
        if self.showcase_active {
            self.stop_showcase(hwnd);
            self.set_state(hwnd, "idle", true);
            if let Some(toast) = &self.toast {
                toast.hide();
            }
        } else {
            self.start_showcase(hwnd);
        }
    }

    unsafe fn play_current_showcase(&mut self, hwnd: HWND) {
        let idx = self.showcase_index % SHOWCASE_SEQUENCE.len();
        let (state_key, label) = SHOWCASE_SEQUENCE[idx];
        self.set_state(hwnd, state_key, true);
        if let Some(toast) = &self.toast {
            toast.show_above(
                hwnd,
                &format!("VICTOR SHOWCASE • {}/{}", idx + 1, SHOWCASE_SEQUENCE.len()),
                Some(label),
                SHOWCASE_INTERVAL_MS.saturating_sub(250),
            );
        }
    }

    unsafe fn advance_showcase(&mut self, hwnd: HWND) {
        if !self.showcase_active || self.paused || self.dragging {
            return;
        }
        self.showcase_index = (self.showcase_index + 1) % SHOWCASE_SEQUENCE.len();
        self.play_current_showcase(hwnd);
    }

    fn click_action(&mut self, hwnd: HWND) {
        if self.config.click_actions.is_empty() {
            return;
        }
        let action =
            self.config.click_actions[self.click_index % self.config.click_actions.len()].clone();
        self.click_index += 1;
        self.set_state(hwnd, &action, true);
    }

    unsafe fn set_click_through(&mut self, hwnd: HWND, enabled: bool) {
        self.click_through = enabled;
        let mut ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        if enabled {
            ex |= WS_EX_TRANSPARENT.0;
        } else {
            ex &= !WS_EX_TRANSPARENT.0;
        }
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex as isize);
        let _ = SetWindowPos(
            hwnd,
            None,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_FRAMECHANGED,
        );
    }

    unsafe fn drain_bridge_commands(&mut self, hwnd: HWND) {
        let mut pending = Vec::new();
        if let Some(rx) = &self.bridge_rx {
            while let Ok(cmd) = rx.try_recv() {
                pending.push(cmd);
            }
        }
        for cmd in pending {
            match cmd {
                BridgeCommand::SetState {
                    state,
                    verified_execution_id,
                    caption,
                    ttl_ms,
                } => {
                    if state == "success"
                        && verified_execution_id
                            .as_deref()
                            .map(str::trim)
                            .unwrap_or("")
                            .is_empty()
                    {
                        continue;
                    }
                    self.set_state(hwnd, &state, true);
                    if let Some(text) = caption {
                        if let Some(toast) = &self.toast {
                            toast.show_above(
                                hwnd,
                                &format!("VICTOR • {}", state.to_ascii_uppercase()),
                                Some(&text),
                                ttl_ms.unwrap_or(4500),
                            );
                        }
                    }
                }
                BridgeCommand::Notify {
                    title,
                    body,
                    ttl_ms,
                } => {
                    self.set_state(hwnd, "notification", true);
                    if let Some(toast) = &self.toast {
                        toast.show_above(hwnd, &title, body.as_deref(), ttl_ms.unwrap_or(5000));
                    }
                }
                BridgeCommand::WindowAction { action } => match action.as_str() {
                    "show" => {
                        let _ = ShowWindow(hwnd, SW_SHOW);
                    }
                    "hide" => {
                        if let Some(toast) = &self.toast {
                            toast.hide();
                        }
                        let _ = ShowWindow(hwnd, SW_HIDE);
                    }
                    "home" => {
                        place_bottom_right(hwnd, self.config.screen_margin);
                        let mut rect = RECT::default();
                        let _ = GetWindowRect(hwnd, &mut rect);
                        save_position(&self.config.id, rect.left, rect.top);
                    }
                    "pause" => {
                        self.paused = true;
                    }
                    "resume" => {
                        self.paused = false;
                        self.schedule(hwnd);
                    }
                    "reduced-motion" => {
                        self.reduced_motion = !self.reduced_motion;
                        self.schedule(hwnd);
                    }
                    "click-through" => {
                        self.set_click_through(hwnd, !self.click_through);
                    }
                    "showcase" => {
                        self.toggle_showcase(hwnd);
                    }
                    _ => {}
                },
            }
        }
    }
}

fn frame_from_image(image: DynamicImage, mirror: bool, scale: f32) -> Result<Frame, String> {
    let mut rgba: RgbaImage = image.into_rgba8();
    if (scale - 1.0).abs() > f32::EPSILON {
        let width = ((rgba.width() as f32 * scale).round() as u32).max(1);
        let height = ((rgba.height() as f32 * scale).round() as u32).max(1);
        rgba = image::imageops::resize(&rgba, width, height, image::imageops::FilterType::Lanczos3);
    }
    if mirror {
        rgba = image::imageops::flip_horizontal(&rgba);
    }
    let (width, height) = rgba.dimensions();
    let mut bgra = Vec::with_capacity((width * height * 4) as usize);
    for pixel in rgba.pixels() {
        let [r, g, b, a] = pixel.0;
        let alpha = a as u16;
        bgra.push(((b as u16 * alpha + 127) / 255) as u8);
        bgra.push(((g as u16 * alpha + 127) / 255) as u8);
        bgra.push(((r as u16 * alpha + 127) / 255) as u8);
        bgra.push(a);
    }
    Ok(Frame {
        width: width as i32,
        height: height as i32,
        bgra,
    })
}

unsafe fn draw_layered(hwnd: HWND, frame: &Frame) {
    let screen_dc = GetDC(None);
    let memory_dc = CreateCompatibleDC(Some(screen_dc));
    let info = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: frame.width,
            biHeight: -frame.height,
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB.0,
            ..Default::default()
        },
        ..Default::default()
    };
    let mut bits = std::ptr::null_mut();
    let bitmap: HBITMAP =
        CreateDIBSection(Some(screen_dc), &info, DIB_RGB_COLORS, &mut bits, None, 0)
            .unwrap_or_default();
    if bitmap.is_invalid() || bits.is_null() {
        let _ = DeleteDC(memory_dc);
        ReleaseDC(None, screen_dc);
        return;
    }
    copy_nonoverlapping(frame.bgra.as_ptr(), bits.cast(), frame.bgra.len());
    let previous = SelectObject(memory_dc, HGDIOBJ(bitmap.0));
    let mut rect = RECT::default();
    let _ = GetWindowRect(hwnd, &mut rect);
    let destination = POINT {
        x: rect.left,
        y: rect.top,
    };
    let source = POINT::default();
    let size = SIZE {
        cx: frame.width,
        cy: frame.height,
    };
    let blend = BLENDFUNCTION {
        BlendOp: AC_SRC_OVER as u8,
        BlendFlags: 0,
        SourceConstantAlpha: 255,
        AlphaFormat: AC_SRC_ALPHA as u8,
    };
    let _ = UpdateLayeredWindow(
        hwnd,
        Some(screen_dc),
        Some(&destination),
        Some(&size),
        Some(memory_dc),
        Some(&source),
        COLORREF(0),
        Some(&blend),
        ULW_ALPHA,
    );
    SelectObject(memory_dc, previous);
    let _ = DeleteObject(HGDIOBJ(bitmap.0));
    let _ = DeleteDC(memory_dc);
    ReleaseDC(None, screen_dc);
}

fn state_ptr(hwnd: HWND) -> *mut AppState {
    unsafe { GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *mut AppState }
}

unsafe fn with_state(hwnd: HWND, callback: impl FnOnce(&mut AppState)) {
    let pointer = state_ptr(hwnd);
    if !pointer.is_null() {
        callback(&mut *pointer);
    }
}

unsafe extern "system" fn window_proc(
    hwnd: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match message {
        WM_NCCREATE => {
            let create = &*(lparam.0 as *const CREATESTRUCTW);
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, create.lpCreateParams as isize);
            LRESULT(1)
        }
        value if value == WM_BRIDGE_EVENT => {
            with_state(hwnd, |state| {
                state.drain_bridge_commands(hwnd);
            });
            LRESULT(0)
        }
        WM_TIMER => {
            with_state(hwnd, |state| {
                if wparam.0 == TIMER_ANIMATION {
                    state.advance(hwnd);
                }
                if wparam.0 == TIMER_AMBIENT {
                    state.play_ambient(hwnd);
                }
                if wparam.0 == TIMER_SHOWCASE {
                    state.advance_showcase(hwnd);
                }
            });
            LRESULT(0)
        }
        WM_LBUTTONDOWN => {
            let mut cursor = POINT::default();
            let _ = GetCursorPos(&mut cursor);
            let mut rect = RECT::default();
            let _ = GetWindowRect(hwnd, &mut rect);
            with_state(hwnd, |state| {
                state.dragging = true;
                state.drag_origin = cursor;
                state.window_origin = POINT {
                    x: rect.left,
                    y: rect.top,
                };
                state.last_drag_x = cursor.x;
            });
            SetCapture(hwnd);
            LRESULT(0)
        }
        WM_MOUSEMOVE => {
            with_state(hwnd, |state| {
                if !state.dragging {
                    return;
                }
                let mut cursor = POINT::default();
                let _ = GetCursorPos(&mut cursor);
                let mut rect = RECT::default();
                let _ = GetWindowRect(hwnd, &mut rect);
                let w = rect.right - rect.left;
                let h = rect.bottom - rect.top;
                let raw_x = state.window_origin.x + cursor.x - state.drag_origin.x;
                let raw_y = state.window_origin.y + cursor.y - state.drag_origin.y;
                let (x, y) = clamp_to_monitor(raw_x, raw_y, w, h);
                let _ = SetWindowPos(hwnd, Some(HWND_TOPMOST), x, y, 0, 0, SWP_NOSIZE);
                let dx = cursor.x - state.last_drag_x;
                if dx.abs() >= 2 {
                    let target = if dx > 0 {
                        "running-right"
                    } else {
                        "running-left"
                    };
                    let restart = state.current_state != target;
                    state.set_state(hwnd, target, restart);
                    state.last_drag_x = cursor.x;
                }
            });
            LRESULT(0)
        }
        WM_LBUTTONUP => {
            let _ = ReleaseCapture();
            let mut cursor = POINT::default();
            let _ = GetCursorPos(&mut cursor);
            let mut rect = RECT::default();
            let _ = GetWindowRect(hwnd, &mut rect);
            with_state(hwnd, |state| {
                let distance =
                    (cursor.x - state.drag_origin.x).abs() + (cursor.y - state.drag_origin.y).abs();
                state.dragging = false;
                save_position(&state.config.id, rect.left, rect.top);
                if distance <= state.config.click_threshold {
                    state.click_action(hwnd);
                } else {
                    state.set_state(hwnd, "idle", true);
                }
            });
            LRESULT(0)
        }
        WM_RBUTTONUP => {
            show_menu(hwnd);
            LRESULT(0)
        }
        WM_COMMAND => {
            let command = wparam.0 & 0xffff;
            with_state(hwnd, |state| match command {
                CMD_SHOWCASE_TOGGLE => state.toggle_showcase(hwnd),
                CMD_SC_SLEEPING => { state.stop_showcase(hwnd); state.set_state(hwnd, "sleeping", true); }
                CMD_SC_WAKE_UP => { state.stop_showcase(hwnd); state.set_state(hwnd, "wake-up", true); }
                CMD_SC_WALKING => { state.stop_showcase(hwnd); state.set_state(hwnd, "walking", true); }
                CMD_SC_RUNNING => { state.stop_showcase(hwnd); state.set_state(hwnd, "running", true); }
                CMD_SC_MEDITATING => { state.stop_showcase(hwnd); state.set_state(hwnd, "thinking", true); }
                CMD_SC_WORKING => { state.stop_showcase(hwnd); state.set_state(hwnd, "working", true); }
                CMD_SC_SITTING => { state.stop_showcase(hwnd); state.set_state(hwnd, "sitting", true); }
                CMD_SC_STANDING => { state.stop_showcase(hwnd); state.set_state(hwnd, "idle", true); }
                CMD_SC_LOOKING => { state.stop_showcase(hwnd); state.set_state(hwnd, "looking", true); }
                CMD_SC_WAVING => { state.stop_showcase(hwnd); state.set_state(hwnd, "waving", true); }
                CMD_SC_DANCING => { state.stop_showcase(hwnd); state.set_state(hwnd, "dancing", true); }
                CMD_IDLE => { state.stop_showcase(hwnd); state.set_state(hwnd, "idle", true); }
                CMD_LISTENING => { state.stop_showcase(hwnd); state.set_state(hwnd, "listening", true); }
                CMD_THINKING => { state.stop_showcase(hwnd); state.set_state(hwnd, "thinking", true); }
                CMD_SPEAKING => { state.stop_showcase(hwnd); state.set_state(hwnd, "speaking", true); }
                CMD_NOTIFICATION => {
                    state.stop_showcase(hwnd);
                    state.set_state(hwnd, "notification", true);
                    if let Some(toast) = &state.toast {
                        toast.show_above(
                            hwnd,
                            "VICTOR • STANDBY",
                            Some("Desktop companion is active and ready."),
                            3800,
                        );
                    }
                }
                CMD_SUCCESS => { state.stop_showcase(hwnd); state.set_state(hwnd, "success", true); }
                CMD_ERROR => { state.stop_showcase(hwnd); state.set_state(hwnd, "error", true); }
                CMD_OFFLINE => { state.stop_showcase(hwnd); state.set_state(hwnd, "offline", true); }
                CMD_PAUSE => {
                    state.paused = !state.paused;
                    if !state.paused {
                        state.schedule(hwnd);
                    }
                }
                CMD_REDUCED => {
                    state.reduced_motion = !state.reduced_motion;
                    state.schedule(hwnd);
                }
                CMD_CLICK_THROUGH => {
                    state.set_click_through(hwnd, !state.click_through);
                }
                CMD_SHOW_HIDE => {
                    let visible = IsWindowVisible(hwnd).as_bool();
                    if visible {
                        if let Some(toast) = &state.toast {
                            toast.hide();
                        }
                        let _ = ShowWindow(hwnd, SW_HIDE);
                    } else {
                        let _ = ShowWindow(hwnd, SW_SHOW);
                    }
                }
                CMD_HOME => {
                    place_bottom_right(hwnd, state.config.screen_margin);
                    let mut rect = RECT::default();
                    let _ = GetWindowRect(hwnd, &mut rect);
                    save_position(&state.config.id, rect.left, rect.top);
                }
                CMD_EXIT => {
                    let _ = DestroyWindow(hwnd);
                }
                _ => {}
            });
            LRESULT(0)
        }
        value if value == WM_TRAY => {
            let event = lparam.0 as u32;
            if event == WM_LBUTTONUP {
                let visible = IsWindowVisible(hwnd).as_bool();
                if visible {
                    with_state(hwnd, |state| {
                        if let Some(toast) = &state.toast {
                            toast.hide();
                        }
                    });
                }
                let _ = ShowWindow(hwnd, if visible { SW_HIDE } else { SW_SHOW });
            } else if event == WM_RBUTTONUP {
                show_menu(hwnd);
            }
            LRESULT(0)
        }
        WM_DESTROY => {
            with_state(hwnd, |state| {
                if let Some(handle) = state.bridge_handle.take() {
                    handle.stop();
                }
                if let Some(toast) = state.toast.take() {
                    toast.destroy();
                }
                let _ = Shell_NotifyIconW(NIM_DELETE, &state.tray);
                if !state.instance_mutex.is_invalid() {
                    let _ = CloseHandle(state.instance_mutex);
                }
            });
            let pointer = state_ptr(hwnd);
            if !pointer.is_null() {
                drop(Box::from_raw(pointer));
            }
            PostQuitMessage(0);
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, message, wparam, lparam),
    }
}

unsafe fn show_menu(hwnd: HWND) {
    let menu = CreatePopupMenu().unwrap_or_default();
    if menu.is_invalid() {
        return;
    }
    let (paused, reduced, click_through, showcase_active, visible) = {
        let ptr = state_ptr(hwnd);
        if ptr.is_null() {
            (false, false, false, false, true)
        } else {
            let s = &*ptr;
            (
                s.paused,
                s.reduced_motion,
                s.click_through,
                s.showcase_active,
                IsWindowVisible(hwnd).as_bool(),
            )
        }
    };

    let _ = AppendMenuW(
        menu,
        MF_STRING | if showcase_active { MF_CHECKED } else { MF_UNCHECKED },
        CMD_SHOWCASE_TOGGLE,
        w!("Auto Showcase (Demo Mode)"),
    );

    let showcase_menu = CreatePopupMenu().unwrap_or_default();
    if !showcase_menu.is_invalid() {
        let sc_items = [
            (CMD_SC_SLEEPING, w!("Sleeping")),
            (CMD_SC_WAKE_UP, w!("Wake Up (one-shot)")),
            (CMD_SC_WALKING, w!("Walking")),
            (CMD_SC_RUNNING, w!("Running")),
            (CMD_SC_MEDITATING, w!("Meditating")),
            (CMD_SC_WORKING, w!("Working / Tinkering")),
            (CMD_SC_SITTING, w!("Sitting")),
            (CMD_SC_STANDING, w!("Standing Idle")),
            (CMD_SC_LOOKING, w!("Looking Around")),
            (CMD_SC_WAVING, w!("Waving (one-shot)")),
            (CMD_SC_DANCING, w!("Dancing")),
        ];
        for (id, label) in sc_items {
            let _ = AppendMenuW(showcase_menu, MF_STRING, id, label);
        }
        let _ = AppendMenuW(menu, MF_POPUP, showcase_menu.0 as usize, w!("Showcase Actions"));
    }

    let ai_menu = CreatePopupMenu().unwrap_or_default();
    if !ai_menu.is_invalid() {
        let states = [
            (CMD_IDLE, w!("Idle")),
            (CMD_LISTENING, w!("Listening")),
            (CMD_THINKING, w!("Thinking")),
            (CMD_SPEAKING, w!("Speaking")),
            (CMD_NOTIFICATION, w!("Notification")),
            (CMD_SUCCESS, w!("Success (Preview)")),
            (CMD_ERROR, w!("Error")),
            (CMD_OFFLINE, w!("Offline")),
        ];
        for (id, label) in states {
            let _ = AppendMenuW(ai_menu, MF_STRING, id, label);
        }
        let _ = AppendMenuW(menu, MF_POPUP, ai_menu.0 as usize, w!("AI Communication States"));
    }
    let _ = AppendMenuW(menu, MF_SEPARATOR, 0, PCWSTR::null());
    let _ = AppendMenuW(
        menu,
        MF_STRING | if visible { MF_CHECKED } else { MF_UNCHECKED },
        CMD_SHOW_HIDE,
        w!("Visible"),
    );
    let _ = AppendMenuW(
        menu,
        MF_STRING | if paused { MF_CHECKED } else { MF_UNCHECKED },
        CMD_PAUSE,
        w!("Pause Animation"),
    );
    let _ = AppendMenuW(
        menu,
        MF_STRING | if reduced { MF_CHECKED } else { MF_UNCHECKED },
        CMD_REDUCED,
        w!("Reduced Motion"),
    );
    let _ = AppendMenuW(
        menu,
        MF_STRING | if click_through { MF_CHECKED } else { MF_UNCHECKED },
        CMD_CLICK_THROUGH,
        w!("Click-Through Mode"),
    );
    let _ = AppendMenuW(menu, MF_STRING, CMD_HOME, w!("Return to Bottom-Right"));
    let _ = AppendMenuW(menu, MF_SEPARATOR, 0, PCWSTR::null());
    let _ = AppendMenuW(menu, MF_STRING, CMD_EXIT, w!("Exit Victor Companion"));

    let mut cursor = POINT::default();
    let _ = GetCursorPos(&mut cursor);
    let _ = SetForegroundWindow(hwnd);
    let _ = TrackPopupMenu(
        menu,
        TPM_LEFTALIGN | TPM_BOTTOMALIGN,
        cursor.x,
        cursor.y,
        Some(0),
        hwnd,
        None,
    );
    let _ = DestroyMenu(menu);
}

fn state_path(_id: &str) -> PathBuf {
    companion_data_dir().join("state.json")
}

fn save_position(id: &str, x: i32, y: i32) {
    let path = state_path(id);
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let _ = fs::write(path, format!(r#"{{"x":{x},"y":{y}}}"#));
}

fn saved_position(id: &str) -> Option<POINT> {
    #[derive(Deserialize)]
    struct SavedPosition {
        x: i32,
        y: i32,
    }
    let value: SavedPosition = serde_json::from_slice(&fs::read(state_path(id)).ok()?).ok()?;
    Some(POINT {
        x: value.x,
        y: value.y,
    })
}

unsafe fn clamp_to_monitor(x: i32, y: i32, width: i32, height: i32) -> (i32, i32) {
    let monitor = MonitorFromPoint(
        POINT {
            x: x + width / 2,
            y: y + height / 2,
        },
        MONITOR_DEFAULTTONEAREST,
    );
    let mut info = MONITORINFO {
        cbSize: size_of::<MONITORINFO>() as u32,
        ..Default::default()
    };
    let _ = GetMonitorInfoW(monitor, &mut info);
    let min_x = info.rcWork.left;
    let min_y = info.rcWork.top;
    let max_x = (info.rcWork.right - width).max(min_x);
    let max_y = (info.rcWork.bottom - height).max(min_y);
    (x.clamp(min_x, max_x), y.clamp(min_y, max_y))
}

unsafe fn place_bottom_right(hwnd: HWND, margin: i32) {
    let mut rect = RECT::default();
    let _ = GetWindowRect(hwnd, &mut rect);
    let monitor = MonitorFromPoint(
        POINT {
            x: rect.left,
            y: rect.top,
        },
        MONITOR_DEFAULTTONEAREST,
    );
    let mut info = MONITORINFO {
        cbSize: size_of::<MONITORINFO>() as u32,
        ..Default::default()
    };
    let _ = GetMonitorInfoW(monitor, &mut info);
    let width = rect.right - rect.left;
    let height = rect.bottom - rect.top;
    let x = info.rcWork.right - width - margin;
    let y = info.rcWork.bottom - height - margin;
    let _ = SetWindowPos(hwnd, Some(HWND_TOPMOST), x, y, 0, 0, SWP_NOSIZE);
}

fn self_test() -> Result<(), String> {
    let mut state = AppState::load(HANDLE::default())?;
    let required = [
        "idle",
        "listening",
        "thinking",
        "speaking",
        "notification",
        "success",
        "error",
        "offline",
        "running-right",
        "running-left",
        "sleeping",
        "wake-up",
        "walking",
        "running",
        "working",
        "sitting",
        "looking",
        "waving",
        "dancing",
    ];
    for req in required {
        if !state.config.states.contains_key(req) {
            return Err(format!("missing required state: {req}"));
        }
    }
    let names: Vec<String> = state.config.states.keys().cloned().collect();
    for name in names {
        state.ensure_state(&name)?;
        let frames = &state.cache[&name];
        if frames.len() < 4 {
            return Err(format!("{name}: fewer than four frames"));
        }
        let expected_width =
            ((state.config.frame_width as f32 * state.config.scale).round() as u32).max(1);
        let expected_height =
            ((state.config.frame_height as f32 * state.config.scale).round() as u32).max(1);
        if frames.iter().any(|frame| {
            frame.width as u32 != expected_width || frame.height as u32 != expected_height
        }) {
            return Err(format!("{name}: mixed dimensions"));
        }
    }
    Ok(())
}

fn main() {
    if env::args().any(|argument| argument == "--self-test") {
        match self_test() {
            Ok(()) => return,
            Err(err) => {
                eprintln!("SELF-TEST FAILED: {err}");
                std::process::exit(2);
            }
        }
    }

    unsafe {
        let mutex = CreateMutexW(None, false, w!("Local\\VictorNoctisDesktopCompanion"))
            .unwrap_or_default();
        if GetLastError() == ERROR_ALREADY_EXISTS {
            if !mutex.is_invalid() {
                let _ = CloseHandle(mutex);
            }
            return;
        }

        let _ = SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        let mut state = match AppState::load(mutex) {
            Ok(value) => Box::new(value),
            Err(_) => {
                let _ = CloseHandle(mutex);
                return;
            }
        };
        if state.ensure_state("idle").is_err() {
            let _ = CloseHandle(mutex);
            return;
        }

        let instance: HINSTANCE = GetModuleHandleW(None).unwrap_or_default().into();
        let class_name = w!("VictorNoctisCompanionWindow");
        let class = WNDCLASSW {
            style: CS_HREDRAW | CS_VREDRAW,
            lpfnWndProc: Some(window_proc),
            hInstance: instance,
            hCursor: LoadCursorW(None, IDC_ARROW).unwrap_or_default(),
            lpszClassName: class_name,
            ..Default::default()
        };
        if RegisterClassW(&class) == 0 {
            let _ = CloseHandle(mutex);
            return;
        }

        let width = (state.config.frame_width as f32 * state.config.scale).round() as i32;
        let height = (state.config.frame_height as f32 * state.config.scale).round() as i32;
        let title: Vec<u16> = state
            .config
            .display_name
            .encode_utf16()
            .chain(Some(0))
            .collect();
        let pointer = Box::into_raw(state);

        let hwnd = CreateWindowExW(
            WINDOW_EX_STYLE(WS_EX_LAYERED.0 | WS_EX_TOPMOST.0 | WS_EX_TOOLWINDOW.0),
            class_name,
            PCWSTR(title.as_ptr()),
            WS_POPUP,
            CW_USEDEFAULT,
            CW_USEDEFAULT,
            width,
            height,
            None,
            None,
            Some(instance),
            Some(pointer.cast()),
        )
        .unwrap_or_default();
        if hwnd.0.is_null() {
            drop(Box::from_raw(pointer));
            let _ = CloseHandle(mutex);
            return;
        }
        let _ = SetWindowTextW(hwnd, PCWSTR(title.as_ptr()));

        let (tx, rx) = mpsc::channel::<BridgeCommand>();
        with_state(hwnd, |state| {
            state.bridge_rx = Some(rx);
            state.bridge_handle =
                start_bridge(hwnd.0 as isize, tx, state.shared_state_name.clone());
            state.toast = ToastWindow::create(instance);
            state.render(hwnd);
            state.schedule(hwnd);
            SetTimer(
                Some(hwnd),
                TIMER_AMBIENT,
                state.config.ambient_interval_ms,
                None,
            );

            let icon = LoadIconW(None, IDI_APPLICATION).unwrap_or_default();
            let mut tray: NOTIFYICONDATAW = zeroed();
            tray.cbSize = size_of::<NOTIFYICONDATAW>() as u32;
            tray.hWnd = hwnd;
            tray.uID = TRAY_ID;
            tray.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP;
            tray.uCallbackMessage = WM_TRAY;
            tray.hIcon = icon;
            let tip: Vec<u16> = state
                .config
                .display_name
                .encode_utf16()
                .chain(Some(0))
                .collect();
            for (target, source) in tray.szTip.iter_mut().zip(tip) {
                *target = source;
            }
            let _ = Shell_NotifyIconW(NIM_ADD, &tray);
            state.tray = tray;
        });

        if let Some(pos) = saved_position(&(*pointer).config.id) {
            let (cx, cy) = clamp_to_monitor(pos.x, pos.y, width, height);
            let _ = SetWindowPos(hwnd, Some(HWND_TOPMOST), cx, cy, 0, 0, SWP_NOSIZE);
        } else {
            place_bottom_right(hwnd, (*pointer).config.screen_margin);
        }

        let _ = ShowWindow(hwnd, SW_SHOW);
        let mut message = MSG::default();
        while GetMessageW(&mut message, None, 0, 0).as_bool() {
            let _ = TranslateMessage(&message);
            DispatchMessageW(&message);
        }
    }
}
