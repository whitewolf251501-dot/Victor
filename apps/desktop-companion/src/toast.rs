use std::{mem::size_of, ptr::copy_nonoverlapping};

use windows::{
    core::w,
    Win32::{
        Foundation::{COLORREF, HINSTANCE, HWND, LPARAM, LRESULT, POINT, RECT, SIZE, WPARAM},
        Graphics::Gdi::{
            CreateCompatibleDC, CreateDIBSection, CreateFontW, DeleteDC, DeleteObject, DrawTextW,
            GetDC, GetMonitorInfoW, MonitorFromPoint, ReleaseDC, SelectObject, SetBkMode,
            SetTextColor, AC_SRC_ALPHA, AC_SRC_OVER, BITMAPINFO, BITMAPINFOHEADER, BI_RGB,
            BLENDFUNCTION, CLEARTYPE_QUALITY, DIB_RGB_COLORS, DT_LEFT, DT_NOPREFIX, DT_WORDBREAK,
            FONT_CHARSET, FONT_CLIP_PRECISION, FONT_OUTPUT_PRECISION, FW_NORMAL, FW_SEMIBOLD, HBITMAP, HGDIOBJ, MONITORINFO, MONITOR_DEFAULTTONEAREST,
            TRANSPARENT,
        },
        UI::WindowsAndMessaging::{
            CreateWindowExW, DefWindowProcW, DestroyWindow, GetWindowRect, RegisterClassW,
            SetTimer, ShowWindow, UpdateLayeredWindow, KillTimer, SW_HIDE, SW_SHOWNOACTIVATE,
            ULW_ALPHA, WINDOW_EX_STYLE, WM_TIMER, WNDCLASSW, WS_EX_LAYERED, WS_EX_NOACTIVATE,
            WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_EX_TRANSPARENT, WS_POPUP,
        },
    },
};

const TIMER_TOAST_HIDE: usize = 9001;
const TOAST_WIDTH: i32 = 250;
const TOAST_HEIGHT: i32 = 76;

pub struct ToastWindow {
    hwnd: HWND,
}

unsafe extern "system" fn toast_wnd_proc(
    hwnd: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    if message == WM_TIMER && wparam.0 == TIMER_TOAST_HIDE {
        let _ = KillTimer(Some(hwnd), TIMER_TOAST_HIDE);
        let _ = ShowWindow(hwnd, SW_HIDE);
        return LRESULT(0);
    }
    DefWindowProcW(hwnd, message, wparam, lparam)
}

impl ToastWindow {
    pub unsafe fn create(instance: HINSTANCE) -> Option<Self> {
        let class_name = w!("VictorCompanionToastWindow");
        let class = WNDCLASSW {
            lpfnWndProc: Some(toast_wnd_proc),
            hInstance: instance,
            lpszClassName: class_name,
            ..Default::default()
        };
        let _ = RegisterClassW(&class);

        let hwnd = CreateWindowExW(
            WINDOW_EX_STYLE(
                WS_EX_LAYERED.0
                    | WS_EX_TOPMOST.0
                    | WS_EX_TOOLWINDOW.0
                    | WS_EX_NOACTIVATE.0
                    | WS_EX_TRANSPARENT.0,
            ),
            class_name,
            w!("Victor Notification"),
            WS_POPUP,
            0,
            0,
            TOAST_WIDTH,
            TOAST_HEIGHT,
            None,
            None,
            Some(instance),
            None,
        )
        .ok()?;
        Some(Self { hwnd })
    }

    pub unsafe fn show_above(&self, anchor: HWND, title: &str, body: Option<&str>, ttl_ms: u32) {
        let mut anchor_rect = RECT::default();
        let _ = GetWindowRect(anchor, &mut anchor_rect);

        let monitor = MonitorFromPoint(
            POINT {
                x: (anchor_rect.left + anchor_rect.right) / 2,
                y: (anchor_rect.top + anchor_rect.bottom) / 2,
            },
            MONITOR_DEFAULTTONEAREST,
        );
        let mut info = MONITORINFO {
            cbSize: size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        let _ = GetMonitorInfoW(monitor, &mut info);

        let mut x = (anchor_rect.left + anchor_rect.right - TOAST_WIDTH) / 2;
        let mut y = anchor_rect.top - TOAST_HEIGHT - 8;
        if y < info.rcWork.top {
            y = anchor_rect.bottom + 8;
        }
        x = x.clamp(info.rcWork.left + 8, info.rcWork.right - TOAST_WIDTH - 8);
        y = y.clamp(info.rcWork.top + 8, info.rcWork.bottom - TOAST_HEIGHT - 8);

        self.render_card(x, y, title, body);
        let _ = ShowWindow(self.hwnd, SW_SHOWNOACTIVATE);
        let _ = SetTimer(Some(self.hwnd), TIMER_TOAST_HIDE, ttl_ms.clamp(1200, 15000), None);
    }

    unsafe fn render_card(&self, x: i32, y: i32, title: &str, body: Option<&str>) {
        let screen_dc = GetDC(None);
        let memory_dc = CreateCompatibleDC(Some(screen_dc));
        let info = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: TOAST_WIDTH,
                biHeight: -TOAST_HEIGHT,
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

        // Draw rounded dark glassmorphic card in BGRA premultiplied buffer.
        let mut buf = vec![0u8; (TOAST_WIDTH * TOAST_HEIGHT * 4) as usize];
        let w = TOAST_WIDTH as f32;
        let h = TOAST_HEIGHT as f32;
        let radius = 12.0f32;
        for py in 0..TOAST_HEIGHT {
            for px in 0..TOAST_WIDTH {
                let fx = px as f32 + 0.5;
                let fy = py as f32 + 0.5;
                let dx = (fx - w * 0.5).abs() - (w * 0.5 - radius);
                let dy = (fy - h * 0.5).abs() - (h * 0.5 - radius);
                let dist = (dx.max(0.0).powi(2) + dy.max(0.0).powi(2)).sqrt() + dx.max(dy).min(0.0) - radius;
                let idx = ((py * TOAST_WIDTH + px) * 4) as usize;
                if dist <= 0.0 {
                    // Subtle cyan border within 1.5px of edge
                    if dist >= -1.5 {
                        let a = 215u16;
                        buf[idx] = ((255 * a) / 255) as u8;     // B
                        buf[idx + 1] = ((229 * a) / 255) as u8; // G
                        buf[idx + 2] = ((0 * a) / 255) as u8;   // R
                        buf[idx + 3] = a as u8;
                    } else {
                        let a = 232u16;
                        buf[idx] = ((25 * a) / 255) as u8;      // B (deep slate)
                        buf[idx + 1] = ((15 * a) / 255) as u8;  // G
                        buf[idx + 2] = ((11 * a) / 255) as u8;  // R
                        buf[idx + 3] = a as u8;
                    }
                }
            }
        }
        copy_nonoverlapping(buf.as_ptr(), bits.cast(), buf.len());

        let old_bmp = SelectObject(memory_dc, HGDIOBJ(bitmap.0));
        let _ = SetBkMode(memory_dc, TRANSPARENT);

        let title_font = CreateFontW(
            -13,
            0,
            0,
            0,
            FW_SEMIBOLD.0 as i32,
            0,
            0,
            0,
            FONT_CHARSET(1),
            FONT_OUTPUT_PRECISION(0),
            FONT_CLIP_PRECISION(0),
            CLEARTYPE_QUALITY,
            0,
            w!("Segoe UI"),
        );
        let old_font = SelectObject(memory_dc, HGDIOBJ(title_font.0));
        SetTextColor(memory_dc, COLORREF(0x00FFE500)); // BGR cyan #00E5FF
        let mut title_wide: Vec<u16> = title.encode_utf16().collect();
        let mut title_rect = RECT {
            left: 14,
            top: 10,
            right: TOAST_WIDTH - 14,
            bottom: 30,
        };
        DrawTextW(memory_dc, &mut title_wide, &mut title_rect, DT_LEFT | DT_NOPREFIX);

        if let Some(body_text) = body {
            let body_font = CreateFontW(
                -12,
                0,
                0,
                0,
                FW_NORMAL.0 as i32,
                0,
                0,
                0,
                FONT_CHARSET(1),
                FONT_OUTPUT_PRECISION(0),
                FONT_CLIP_PRECISION(0),
                CLEARTYPE_QUALITY,
                0,
                w!("Segoe UI"),
            );
            SelectObject(memory_dc, HGDIOBJ(body_font.0));
            SetTextColor(memory_dc, COLORREF(0x00F5F1EC)); // light slate
            let mut body_wide: Vec<u16> = body_text.encode_utf16().collect();
            let mut body_rect = RECT {
                left: 14,
                top: 30,
                right: TOAST_WIDTH - 14,
                bottom: TOAST_HEIGHT - 10,
            };
            DrawTextW(
                memory_dc,
                &mut body_wide,
                &mut body_rect,
                DT_LEFT | DT_WORDBREAK | DT_NOPREFIX,
            );
            SelectObject(memory_dc, HGDIOBJ(title_font.0));
            let _ = DeleteObject(HGDIOBJ(body_font.0));
        }

        // GDI DrawText leaves alpha=0 on painted pixels; restore opaque alpha where RGB > 0 inside card.
        let ptr: *mut u8 = bits.cast();
        for py in 8..TOAST_HEIGHT - 8 {
            for px in 10..TOAST_WIDTH - 10 {
                let idx = ((py * TOAST_WIDTH + px) * 4) as isize;
                let a = *ptr.offset(idx + 3);
                if a == 0 {
                    *ptr.offset(idx + 3) = 255;
                }
            }
        }

        SelectObject(memory_dc, old_font);
        let _ = DeleteObject(HGDIOBJ(title_font.0));

        let destination = POINT { x, y };
        let source = POINT::default();
        let size = SIZE {
            cx: TOAST_WIDTH,
            cy: TOAST_HEIGHT,
        };
        let blend = BLENDFUNCTION {
            BlendOp: AC_SRC_OVER as u8,
            BlendFlags: 0,
            SourceConstantAlpha: 255,
            AlphaFormat: AC_SRC_ALPHA as u8,
        };
        let _ = UpdateLayeredWindow(
            self.hwnd,
            Some(screen_dc),
            Some(&destination),
            Some(&size),
            Some(memory_dc),
            Some(&source),
            COLORREF(0),
            Some(&blend),
            ULW_ALPHA,
        );

        SelectObject(memory_dc, old_bmp);
        let _ = DeleteObject(HGDIOBJ(bitmap.0));
        let _ = DeleteDC(memory_dc);
        ReleaseDC(None, screen_dc);
    }

    pub unsafe fn hide(&self) {
        let _ = KillTimer(Some(self.hwnd), TIMER_TOAST_HIDE);
        let _ = ShowWindow(self.hwnd, SW_HIDE);
    }

    pub unsafe fn destroy(&self) {
        let _ = DestroyWindow(self.hwnd);
    }
}
