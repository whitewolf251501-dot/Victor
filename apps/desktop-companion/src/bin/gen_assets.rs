use std::{f32::consts::PI, fs, path::Path};

use image::{ImageFormat, Rgba, RgbaImage};

const W: u32 = 256;
const H: u32 = 320;
const FRAMES: usize = 12;

fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

fn clamp01(x: f32) -> f32 {
    x.clamp(0.0, 1.0)
}

fn smoothstep(edge0: f32, edge1: f32, x: f32) -> f32 {
    let t = clamp01((x - edge0) / (edge1 - edge0));
    t * t * (3.0 - 2.0 * t)
}

fn blend_pixel(img: &mut RgbaImage, x: i32, y: i32, r: u8, g: u8, b: u8, a: f32) {
    if x < 0 || y < 0 || x >= W as i32 || y >= H as i32 || a <= 0.002 {
        return;
    }
    let alpha = clamp01(a);
    let dst = img.get_pixel_mut(x as u32, y as u32);
    let da = dst[3] as f32 / 255.0;
    let out_a = alpha + da * (1.0 - alpha);
    if out_a <= 0.001 {
        *dst = Rgba([0, 0, 0, 0]);
        return;
    }
    let mix = |sc: u8, dc: u8| -> u8 {
        let v = ((sc as f32 / 255.0) * alpha + (dc as f32 / 255.0) * da * (1.0 - alpha)) / out_a;
        (clamp01(v) * 255.0).round() as u8
    };
    *dst = Rgba([mix(r, dst[0]), mix(g, dst[1]), mix(b, dst[2]), (out_a * 255.0).round() as u8]);
}

fn dist_to_segment(px: f32, py: f32, ax: f32, ay: f32, bx: f32, by: f32) -> f32 {
    let abx = bx - ax;
    let aby = by - ay;
    let apx = px - ax;
    let apy = py - ay;
    let len_sq = (abx * abx + aby * aby).max(1e-6);
    let t = clamp01((apx * abx + apy * aby) / len_sq);
    let cx = ax + abx * t;
    let cy = ay + aby * t;
    ((px - cx).powi(2) + (py - cy).powi(2)).sqrt()
}

fn point_in_poly(px: f32, py: f32, poly: &[(f32, f32)]) -> bool {
    let mut inside = false;
    let mut j = poly.len() - 1;
    for i in 0..poly.len() {
        let (xi, yi) = poly[i];
        let (xj, yj) = poly[j];
        let intersects = ((yi > py) != (yj > py))
            && (px < (xj - xi) * (py - yi) / ((yj - yi) + 1e-6) + xi);
        if intersects {
            inside = !inside;
        }
        j = i;
    }
    inside
}

fn dist_to_poly_edge(px: f32, py: f32, poly: &[(f32, f32)]) -> f32 {
    let mut best = f32::MAX;
    for i in 0..poly.len() {
        let a = poly[i];
        let b = poly[(i + 1) % poly.len()];
        best = best.min(dist_to_segment(px, py, a.0, a.1, b.0, b.1));
    }
    best
}

fn fill_poly_aa(img: &mut RgbaImage, poly: &[(f32, f32)], color: [u8; 3], alpha: f32, edge_glow: Option<([u8; 3], f32, f32)>) {
    let mut min_x = W as f32;
    let mut max_x = 0.0f32;
    let mut min_y = H as f32;
    let mut max_y = 0.0f32;
    for &(x, y) in poly {
        min_x = min_x.min(x);
        max_x = max_x.max(x);
        min_y = min_y.min(y);
        max_y = max_y.max(y);
    }
    let pad = edge_glow.map(|(_, _, r)| r).unwrap_or(2.0).ceil() as i32 + 2;
    let x0 = (min_x.floor() as i32 - pad).max(0);
    let x1 = (max_x.ceil() as i32 + pad).min(W as i32 - 1);
    let y0 = (min_y.floor() as i32 - pad).max(0);
    let y1 = (max_y.ceil() as i32 + pad).min(H as i32 - 1);

    for y in y0..=y1 {
        for x in x0..=x1 {
            let px = x as f32 + 0.5;
            let py = y as f32 + 0.5;
            let d = dist_to_poly_edge(px, py, poly);
            let inside = point_in_poly(px, py, poly);
            let sdf = if inside { -d } else { d };
            let cov = 1.0 - smoothstep(-1.0, 1.0, sdf);
            if cov > 0.002 {
                blend_pixel(img, x, y, color[0], color[1], color[2], cov * alpha);
            }
            if let Some((gc, ga, gr)) = edge_glow {
                if sdf >= -1.2 && sdf <= gr {
                    let g = (1.0 - (sdf.abs() / gr)).powf(1.8) * ga;
                    blend_pixel(img, x, y, gc[0], gc[1], gc[2], g);
                }
            }
        }
    }
}

fn fill_ellipse_aa(img: &mut RgbaImage, cx: f32, cy: f32, rx: f32, ry: f32, color: [u8; 3], alpha: f32) {
    let x0 = (cx - rx - 2.0).floor().max(0.0) as i32;
    let x1 = (cx + rx + 2.0).ceil().min(W as f32 - 1.0) as i32;
    let y0 = (cy - ry - 2.0).floor().max(0.0) as i32;
    let y1 = (cy + ry + 2.0).ceil().min(H as f32 - 1.0) as i32;
    for y in y0..=y1 {
        for x in x0..=x1 {
            let nx = (x as f32 + 0.5 - cx) / rx.max(0.5);
            let ny = (y as f32 + 0.5 - cy) / ry.max(0.5);
            let d = (nx * nx + ny * ny).sqrt();
            let cov = 1.0 - smoothstep(0.88, 1.05, d);
            if cov > 0.002 {
                blend_pixel(img, x, y, color[0], color[1], color[2], cov * alpha);
            }
        }
    }
}

fn draw_glow_disc(img: &mut RgbaImage, cx: f32, cy: f32, r: f32, color: [u8; 3], alpha: f32) {
    let x0 = (cx - r).floor().max(0.0) as i32;
    let x1 = (cx + r).ceil().min(W as f32 - 1.0) as i32;
    let y0 = (cy - r).floor().max(0.0) as i32;
    let y1 = (cy + r).ceil().min(H as f32 - 1.0) as i32;
    for y in y0..=y1 {
        for x in x0..=x1 {
            let d = ((x as f32 + 0.5 - cx).powi(2) + (y as f32 + 0.5 - cy).powi(2)).sqrt();
            if d < r {
                let falloff = (1.0 - d / r).powf(2.1) * alpha;
                blend_pixel(img, x, y, color[0], color[1], color[2], falloff);
            }
        }
    }
}

fn draw_ring_aa(img: &mut RgbaImage, cx: f32, cy: f32, radius: f32, thickness: f32, color: [u8; 3], alpha: f32) {
    let x0 = (cx - radius - thickness - 3.0).floor().max(0.0) as i32;
    let x1 = (cx + radius + thickness + 3.0).ceil().min(W as f32 - 1.0) as i32;
    let y0 = (cy - radius - thickness - 3.0).floor().max(0.0) as i32;
    let y1 = (cy + radius + thickness + 3.0).ceil().min(H as f32 - 1.0) as i32;
    for y in y0..=y1 {
        for x in x0..=x1 {
            let d = ((x as f32 + 0.5 - cx).powi(2) + (y as f32 + 0.5 - cy).powi(2)).sqrt();
            let dist = (d - radius).abs();
            let cov = 1.0 - smoothstep(thickness * 0.5, thickness * 0.5 + 1.4, dist);
            if cov > 0.002 {
                blend_pixel(img, x, y, color[0], color[1], color[2], cov * alpha);
            }
        }
    }
}

fn draw_line_aa(img: &mut RgbaImage, ax: f32, ay: f32, bx: f32, by: f32, thickness: f32, color: [u8; 3], alpha: f32) {
    let x0 = ax.min(bx).floor() as i32 - thickness.ceil() as i32 - 2;
    let x1 = ax.max(bx).ceil() as i32 + thickness.ceil() as i32 + 2;
    let y0 = ay.min(by).floor() as i32 - thickness.ceil() as i32 - 2;
    let y1 = ay.max(by).ceil() as i32 + thickness.ceil() as i32 + 2;
    for y in y0..=y1 {
        for x in x0..=x1 {
            let d = dist_to_segment(x as f32 + 0.5, y as f32 + 0.5, ax, ay, bx, by);
            let cov = 1.0 - smoothstep(thickness * 0.5, thickness * 0.5 + 1.2, d);
            if cov > 0.002 {
                blend_pixel(img, x, y, color[0], color[1], color[2], cov * alpha);
            }
        }
    }
}

fn transform_poly(poly: &[(f32, f32)], cx: f32, cy: f32, dx: f32, dy: f32, tilt: f32, scale_y: f32) -> Vec<(f32, f32)> {
    let (s, c) = tilt.sin_cos();
    poly.iter()
        .map(|&(x, y)| {
            let rx = x - cx;
            let ry = (y - cy) * scale_y;
            let nx = rx * c - ry * s + cx + dx;
            let ny = rx * s + ry * c + cy + dy;
            (nx, ny)
        })
        .collect()
}

fn zero_transparent_rgb(img: &mut RgbaImage) {
    for p in img.pixels_mut() {
        if p[3] == 0 {
            *p = Rgba([0, 0, 0, 0]);
        }
    }
}

fn render_wolf_frame(state: &str, frame: usize) -> RgbaImage {
    let mut img = RgbaImage::new(W, H);
    let t = frame as f32 / FRAMES as f32;
    let phase = t * 2.0 * PI;

    // Color theme per state (preserving Victor Noctis dark-obsidian + luminous accent identity)
    let (accent, glow_strength, eye_open, head_dx, head_dy, body_dy, tilt, ear_perk, jaw_open, lean_x): ([u8; 3], f32, f32, f32, f32, f32, f32, f32, f32, f32) = match state {
        "idle" => {
            let blink = match frame {
                4 => 0.45,
                5 => 0.08,
                6 => 0.55,
                _ => 1.0,
            };
            ([0, 229, 255], 0.52 + 0.14 * phase.sin(), blink, 0.0, -3.5 * phase.sin(), -2.2 * phase.sin(), 0.02 * (phase * 0.5).sin(), 0.0, 0.0, 0.0)
        }
        "listening" => {
            ([0, 240, 255], 0.80 + 0.18 * (phase * 2.0).sin(), 1.15, 0.0, -5.0 - 2.0 * phase.sin(), -2.0 * phase.sin(), -0.05 * phase.cos(), 8.0, 0.0, 0.0)
        }
        "thinking" => {
            ([168, 85, 247], 0.72 + 0.16 * phase.sin(), 0.88, 2.0 * phase.sin(), -3.0 * phase.cos(), -1.5 * phase.sin(), 0.11 + 0.03 * phase.sin(), 2.0, 0.0, 0.0)
        }
        "speaking" => {
            let talk = (phase * 3.0).sin().abs();
            ([16, 225, 165], 0.78 + 0.18 * talk, 1.0, 0.0, -3.0 - 3.5 * talk, -1.5 * phase.sin(), 0.03 * (phase * 2.0).sin(), 3.0, 5.5 * talk, 0.0)
        }
        "notification" => {
            // Anticipation -> jump -> apex -> settle
            let bounce = if frame < 2 {
                lerp(0.0, 8.0, frame as f32 / 2.0)
            } else if frame < 6 {
                lerp(8.0, -24.0, (frame - 2) as f32 / 4.0)
            } else if frame < 9 {
                lerp(-24.0, 4.0, (frame - 6) as f32 / 3.0)
            } else {
                lerp(4.0, 0.0, (frame - 9) as f32 / 3.0)
            };
            ([251, 191, 36], 0.85, 1.1, 0.0, bounce * 1.1, bounce * 0.9, 0.04 * (phase * 2.0).sin(), 7.0, 1.5, 0.0)
        }
        "success" => {
            let nod = (phase * 2.0).sin() * 6.0 * (1.0 - t * 0.4);
            ([16, 215, 130], 0.88, 1.05, 0.0, nod.min(8.0) - 4.0, -3.0 * (1.0 - (t - 0.5).abs() * 2.0).max(0.0), 0.03 * phase.sin(), 5.0, 0.0, 0.0)
        }
        "error" => {
            let shake = (phase * 4.0).sin() * 7.5 * (1.0 - t * 0.45);
            ([244, 63, 94], 0.86, 0.72, shake, 2.0, 1.0, shake * 0.012, -5.0, 0.0, 0.0)
        }
        "offline" => {
            ([100, 116, 139], 0.22 + 0.06 * phase.sin(), 0.08, 0.0, 14.0 + 1.5 * phase.sin(), 12.0 + 1.0 * phase.sin(), 0.08, -10.0, 0.0, 0.0)
        }
        "running-right" => {
            let stride = (phase * 2.0).sin().abs();
            ([0, 229, 255], 0.76, 1.0, 8.0, -10.0 * stride, -8.0 * stride, 0.14 + 0.04 * (phase * 2.0).cos(), -3.0, 2.0 * stride, 10.0)
        }
        _ => ([0, 229, 255], 0.5, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0),
    };

    // Ground contact shadow (baseline anchored around y=296)
    let shadow_scale = clamp01(1.0 - (-body_dy) * 0.018);
    fill_ellipse_aa(&mut img, 128.0 + lean_x * 0.25, 294.0, 56.0 * shadow_scale, 10.0 * shadow_scale, [2, 8, 18], 0.52 * shadow_scale);

    // Ambient backing glow behind Victor's head/chest
    draw_glow_disc(&mut img, 128.0 + head_dx * 0.5 + lean_x * 0.4, 148.0 + body_dy, 88.0, accent, 0.16 * glow_strength);

    // State-specific background VFX
    if state == "listening" {
        for i in 0..2 {
            let p = (t + i as f32 * 0.5) % 1.0;
            let r = 62.0 + p * 54.0;
            draw_ring_aa(&mut img, 128.0, 128.0 + head_dy, r, 2.4, accent, (1.0 - p) * 0.65);
        }
    } else if state == "notification" {
        let r = 74.0 + t * 38.0;
        draw_ring_aa(&mut img, 128.0, 134.0 + body_dy, r, 3.0, accent, (1.0 - t) * 0.72);
    } else if state == "success" {
        let r = 64.0 + t * 44.0;
        draw_ring_aa(&mut img, 128.0, 152.0 + body_dy, r, 3.2, accent, (1.0 - t) * 0.78);
    } else if state == "running-right" {
        for i in 0..4 {
            let y = 135.0 + i as f32 * 34.0 + (phase + i as f32).sin() * 4.0;
            let len = 28.0 + (i % 2) as f32 * 16.0;
            let x_start = 24.0 + ((t * 48.0 + i as f32 * 19.0) % 28.0);
            draw_line_aa(&mut img, x_start, y, x_start + len, y, 2.2, accent, 0.42);
        }
    }

    // Obsidian cyber-wolf torso / cloak base
    let torso_base = [
        (82.0, 290.0),
        (74.0, 238.0),
        (90.0, 194.0),
        (128.0, 182.0),
        (166.0, 194.0),
        (182.0, 238.0),
        (174.0, 290.0),
        (146.0, 278.0),
        (128.0, 292.0),
        (110.0, 278.0),
    ];
    let torso = transform_poly(&torso_base, 128.0, 240.0, lean_x * 0.6, body_dy, tilt * 0.45, 1.0);
    fill_poly_aa(&mut img, &torso, [15, 22, 36], 0.98, Some((accent, 0.48 * glow_strength, 4.0)));

    // Inner armor chest chevron
    let chest_base = [
        (106.0, 206.0),
        (128.0, 194.0),
        (150.0, 206.0),
        (140.0, 252.0),
        (128.0, 266.0),
        (116.0, 252.0),
    ];
    let chest = transform_poly(&chest_base, 128.0, 236.0, lean_x * 0.7, body_dy, tilt * 0.45, 1.0);
    fill_poly_aa(&mut img, &chest, [22, 34, 54], 0.96, None);

    // Victor Core Arc Crest on chest
    let core_x = 128.0 + lean_x * 0.7;
    let core_y = 226.0 + body_dy;
    draw_glow_disc(&mut img, core_x, core_y, 20.0, accent, 0.45 * glow_strength);
    let crest = [
        (core_x, core_y - 11.0),
        (core_x + 9.0, core_y),
        (core_x, core_y + 11.0),
        (core_x - 9.0, core_y),
    ];
    fill_poly_aa(&mut img, &crest, accent, 0.94, None);
    fill_ellipse_aa(&mut img, core_x, core_y, 3.2, 3.2, [240, 252, 255], 0.95);

    // Head coordinates
    let hdx = head_dx + lean_x;
    let hdy = head_dy;

    // Ears (perk up/down by state)
    let left_ear_base = [
        (78.0, 124.0),
        (70.0 - ear_perk * 0.25, 58.0 - ear_perk),
        (106.0, 96.0),
    ];
    let right_ear_base = [
        (178.0, 124.0),
        (186.0 + ear_perk * 0.25, 58.0 - ear_perk),
        (150.0, 96.0),
    ];
    let left_ear = transform_poly(&left_ear_base, 128.0, 138.0, hdx, hdy, tilt, 1.0);
    let right_ear = transform_poly(&right_ear_base, 128.0, 138.0, hdx, hdy, tilt, 1.0);
    fill_poly_aa(&mut img, &left_ear, [18, 26, 44], 0.99, Some((accent, 0.55 * glow_strength, 4.0)));
    fill_poly_aa(&mut img, &right_ear, [18, 26, 44], 0.99, Some((accent, 0.55 * glow_strength, 4.0)));

    // Inner glowing ear trims
    let left_ear_in = transform_poly(
        &[(86.0, 114.0), (79.0 - ear_perk * 0.15, 75.0 - ear_perk * 0.7), (101.0, 100.0)],
        128.0, 138.0, hdx, hdy, tilt, 1.0,
    );
    let right_ear_in = transform_poly(
        &[(170.0, 114.0), (177.0 + ear_perk * 0.15, 75.0 - ear_perk * 0.7), (155.0, 100.0)],
        128.0, 138.0, hdx, hdy, tilt, 1.0,
    );
    fill_poly_aa(&mut img, &left_ear_in, accent, 0.45 * glow_strength + 0.12, None);
    fill_poly_aa(&mut img, &right_ear_in, accent, 0.45 * glow_strength + 0.12, None);

    // Main sculpted wolf head
    let head_base = [
        (128.0, 88.0),
        (160.0, 98.0),
        (182.0, 130.0),
        (170.0, 162.0),
        (150.0, 182.0),
        (128.0, 194.0 + jaw_open * 0.3),
        (106.0, 182.0),
        (86.0, 162.0),
        (74.0, 130.0),
        (96.0, 98.0),
    ];
    let head = transform_poly(&head_base, 128.0, 138.0, hdx, hdy, tilt, 1.0);
    fill_poly_aa(&mut img, &head, [20, 30, 48], 0.99, Some((accent, 0.65 * glow_strength, 4.5)));

    // Cheek fur angular planes (subtle contrast for depth)
    let cheek_l = transform_poly(&[(76.0, 132.0), (102.0, 144.0), (96.0, 168.0), (84.0, 158.0)], 128.0, 138.0, hdx, hdy, tilt, 1.0);
    let cheek_r = transform_poly(&[(180.0, 132.0), (154.0, 144.0), (160.0, 168.0), (172.0, 158.0)], 128.0, 138.0, hdx, hdy, tilt, 1.0);
    fill_poly_aa(&mut img, &cheek_l, [32, 46, 70], 0.92, None);
    fill_poly_aa(&mut img, &cheek_r, [32, 46, 70], 0.92, None);

    // Forehead geometric crown mark
    let brow = transform_poly(&[(128.0, 102.0), (138.0, 122.0), (128.0, 132.0), (118.0, 122.0)], 128.0, 138.0, hdx, hdy, tilt, 1.0);
    fill_poly_aa(&mut img, &brow, accent, 0.35 + 0.45 * glow_strength, None);

    // Snout / Muzzle
    let muzzle = transform_poly(
        &[(112.0, 146.0), (128.0, 140.0), (144.0, 146.0), (140.0, 174.0 + jaw_open * 0.55), (128.0, 184.0 + jaw_open * 0.65), (116.0, 174.0 + jaw_open * 0.55)],
        128.0, 138.0, hdx, hdy, tilt, 1.0,
    );
    fill_poly_aa(&mut img, &muzzle, [34, 48, 72], 0.98, None);

    // Wolf nose
    let nose = transform_poly(&[(121.0, 162.0), (135.0, 162.0), (128.0, 171.0)], 128.0, 138.0, hdx, hdy, tilt, 1.0);
    fill_poly_aa(&mut img, &nose, [9, 13, 22], 1.0, Some((accent, 0.28, 2.0)));

    // Speaking jaw accent strip
    if jaw_open > 0.3 {
        let mouth_y = 178.0 + hdy + jaw_open * 0.35;
        let mouth_x = 128.0 + hdx;
        fill_ellipse_aa(&mut img, mouth_x, mouth_y, 7.0, 1.8 + jaw_open * 0.55, accent, 0.9);
    }

    // Glowing wolf eyes (expressive slanted polygons)
    let ey = (eye_open * 5.2).max(0.9);
    let left_eye = transform_poly(
        &[(97.0, 130.0 - ey * 0.4), (116.0, 134.0 - ey * 0.2), (113.0, 136.0 + ey * 0.7), (99.0, 134.0 + ey * 0.4)],
        128.0, 138.0, hdx, hdy, tilt, 1.0,
    );
    let right_eye = transform_poly(
        &[(159.0, 130.0 - ey * 0.4), (140.0, 134.0 - ey * 0.2), (143.0, 136.0 + ey * 0.7), (157.0, 134.0 + ey * 0.4)],
        128.0, 138.0, hdx, hdy, tilt, 1.0,
    );
    if eye_open > 0.2 {
        draw_glow_disc(&mut img, 106.0 + hdx, 134.0 + hdy, 16.0, accent, 0.42 * glow_strength);
        draw_glow_disc(&mut img, 150.0 + hdx, 134.0 + hdy, 16.0, accent, 0.42 * glow_strength);
    }
    fill_poly_aa(&mut img, &left_eye, accent, 0.98, None);
    fill_poly_aa(&mut img, &right_eye, accent, 0.98, None);
    if eye_open > 0.45 {
        fill_ellipse_aa(&mut img, 107.0 + hdx, 134.0 + hdy, 2.5, 2.2 * eye_open.min(1.0), [245, 255, 255], 0.95);
        fill_ellipse_aa(&mut img, 149.0 + hdx, 134.0 + hdy, 2.5, 2.2 * eye_open.min(1.0), [245, 255, 255], 0.95);
    }

    // Foreground state HUD details
    if state == "thinking" {
        for i in 0..3 {
            let angle = phase + i as f32 * (2.0 * PI / 3.0);
            let ox = 128.0 + angle.cos() * 64.0;
            let oy = 74.0 + angle.sin() * 14.0 + hdy * 0.4;
            let node_col = if i == 0 { [0, 229, 255] } else { [168, 85, 247] };
            draw_glow_disc(&mut img, ox, oy, 11.0, node_col, 0.55);
            fill_ellipse_aa(&mut img, ox, oy, 4.2, 4.2, [245, 240, 255], 0.95);
        }
    } else if state == "speaking" {
        // 5-bar waveform directly below muzzle
        for i in 0..5 {
            let bx = 108.0 + i as f32 * 10.0;
            let bh = 5.0 + 11.0 * ((phase * 3.0 + i as f32 * 0.9).sin().abs());
            draw_line_aa(&mut img, bx, 200.0 - bh * 0.5, bx, 200.0 + bh * 0.5, 3.2, accent, 0.92);
        }
    } else if state == "notification" {
        let bx = 178.0;
        let by = 64.0 + hdy * 0.5;
        draw_glow_disc(&mut img, bx, by, 18.0, accent, 0.65);
        fill_ellipse_aa(&mut img, bx, by, 9.5, 9.5, accent, 0.98);
        fill_ellipse_aa(&mut img, bx, by, 4.0, 4.0, [255, 252, 235], 0.95);
    }

    zero_transparent_rgb(&mut img);
    img
}

fn main() {
    let states = [
        "idle",
        "listening",
        "thinking",
        "speaking",
        "notification",
        "success",
        "error",
        "offline",
        "running-right",
    ];
    let root = Path::new("pet_bundle/animations");
    for state in states {
        let dir = root.join(state);
        fs::create_dir_all(&dir).expect("create animation state dir");
        for i in 0..FRAMES {
            let img = render_wolf_frame(state, i);
            let out = dir.join(format!("{:03}.webp", i + 1));
            img.save_with_format(&out, ImageFormat::WebP)
                .expect("save webp frame");
        }
        println!("Generated {FRAMES} WebP frames for state '{state}'");
    }
}
