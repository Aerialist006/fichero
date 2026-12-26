use serde::Serialize;
use std::time::Instant;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectedPip {
    pub id: String,
    pub x: f32,
    pub y: f32,
    pub r: f32,
    pub confidence: f32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BoundingBox {
    pub x: f32,      // center x (0..1)
    pub y: f32,      // center y (0..1)
    pub width: f32,  // normalized width (0..1)
    pub height: f32, // normalized height (0..1)
    pub confidence: f32,
    pub class_id: usize,
    pub label: String,
    pub pip_count: Option<u32>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectionResponse {
    pub pips: Vec<DetectedPip>,
    pub tiles: Vec<BoundingBox>,
    pub backend: String,
    pub model_loaded: bool,
    pub polarity_used: String,
    pub width: u32,
    pub height: u32,
    pub processing_ms: u64,
    pub contrast_threshold: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectorStatus {
    pub backend: String,
    pub onnx_feature_enabled: bool,
    pub model_loaded: bool,
    pub model_path: String,
    pub recommended_input_size: u32,
}

pub fn detector_status() -> DetectorStatus {
    let model_path = "models/domino_detector.onnx".to_string();
    let onnx_feature_enabled = cfg!(feature = "onnx");
    let model_loaded = onnx_feature_enabled && std::path::Path::new("src-tauri/models/domino_detector.onnx").exists();
    DetectorStatus {
        backend: if model_loaded {
            "onnx".to_string()
        } else {
            "rust-cv".to_string()
        },
        onnx_feature_enabled,
        model_loaded,
        model_path,
        recommended_input_size: 320,
    }
}

/// Computes Intersection-over-Union (IoU) for two normalized center-format bounding boxes.
#[cfg_attr(not(feature = "onnx"), allow(dead_code))]
pub fn box_iou(a: &BoundingBox, b: &BoundingBox) -> f32 {
    let ax0 = a.x - a.width * 0.5;
    let ay0 = a.y - a.height * 0.5;
    let ax1 = a.x + a.width * 0.5;
    let ay1 = a.y + a.height * 0.5;

    let bx0 = b.x - b.width * 0.5;
    let by0 = b.y - b.height * 0.5;
    let bx1 = b.x + b.width * 0.5;
    let by1 = b.y + b.height * 0.5;

    let ix0 = ax0.max(bx0);
    let iy0 = ay0.max(by0);
    let ix1 = ax1.min(bx1);
    let iy1 = ay1.min(by1);

    let iw = (ix1 - ix0).max(0.0);
    let ih = (iy1 - iy0).max(0.0);
    let inter = iw * ih;
    let union = (a.width * a.height) + (b.width * b.height) - inter;
    if union <= 0.0 {
        0.0
    } else {
        inter / union
    }
}

/// Standard greedy Non-Maximum Suppression (NMS) for YOLO output boxes.
#[cfg_attr(not(feature = "onnx"), allow(dead_code))]
pub fn apply_nms(mut boxes: Vec<BoundingBox>, iou_threshold: f32) -> Vec<BoundingBox> {
    boxes.sort_by(|a, b| b.confidence.total_cmp(&a.confidence));
    let mut kept: Vec<BoundingBox> = Vec::new();
    for cand in boxes {
        let suppressed = kept.iter().any(|k| box_iou(k, &cand) > iou_threshold);
        if !suppressed {
            kept.push(cand);
        }
    }
    kept
}

/// Standard double-six class labels (28 classes) for single-stage YOLO models.
#[allow(dead_code)]
fn double_six_label_and_sum(class_id: usize) -> (String, Option<u32>) {
    let mut idx = 0usize;
    for a in 0..=6u32 {
        for b in a..=6u32 {
            if idx == class_id {
                return (format!("{a}-{b}"), Some(a + b));
            }
            idx += 1;
        }
    }
    (format!("domino-{class_id}"), None)
}

#[derive(Clone)]
struct CandidateBlob {
    cx: f32,
    cy: f32,
    radius: f32,
    confidence: f32,
}

struct ColorIntegrals {
    r: Vec<u8>,
    g: Vec<u8>,
    b: Vec<u8>,
    gray: Vec<u8>,
    sat: Vec<u8>,
    ii_r: Vec<u64>,
    ii_g: Vec<u64>,
    ii_b: Vec<u64>,
    ii_l: Vec<u64>,
}

fn build_color_integrals(rgba: &[u8], w: usize, h: usize) -> ColorIntegrals {
    let count = w * h;
    let mut r_ch = vec![0u8; count];
    let mut g_ch = vec![0u8; count];
    let mut b_ch = vec![0u8; count];
    let mut gray = vec![0u8; count];
    let mut sat = vec![0u8; count];
    let stride = w + 1;
    let sz = stride * (h + 1);
    let mut ii_r = vec![0u64; sz];
    let mut ii_g = vec![0u64; sz];
    let mut ii_b = vec![0u64; sz];
    let mut ii_l = vec![0u64; sz];

    for y in 0..h {
        let mut sr = 0u64;
        let mut sg = 0u64;
        let mut sb = 0u64;
        let mut sl = 0u64;
        let y_off = y * w;
        let i_off = (y + 1) * stride;
        let prev_off = y * stride;
        for x in 0..w {
            let p = (y_off + x) * 4;
            let r = rgba[p];
            let gr = rgba[p + 1];
            let b = rgba[p + 2];
            let lum = ((r as u32 * 299 + gr as u32 * 587 + b as u32 * 114) / 1000) as u8;
            let idx = y_off + x;
            r_ch[idx] = r;
            g_ch[idx] = gr;
            b_ch[idx] = b;
            gray[idx] = lum;
            sat[idx] = r.max(gr).max(b) - r.min(gr).min(b);

            sr += r as u64;
            sg += gr as u64;
            sb += b as u64;
            sl += lum as u64;
            ii_r[i_off + x + 1] = ii_r[prev_off + x + 1] + sr;
            ii_g[i_off + x + 1] = ii_g[prev_off + x + 1] + sg;
            ii_b[i_off + x + 1] = ii_b[prev_off + x + 1] + sb;
            ii_l[i_off + x + 1] = ii_l[prev_off + x + 1] + sl;
        }
    }

    ColorIntegrals {
        r: r_ch,
        g: g_ch,
        b: b_ch,
        gray,
        sat,
        ii_r,
        ii_g,
        ii_b,
        ii_l,
    }
}

#[inline]
fn local_mean(integral: &[u64], w: usize, h: usize, x: usize, y: usize, radius: usize) -> f32 {
    let x0 = x.saturating_sub(radius);
    let y0 = y.saturating_sub(radius);
    let x1 = (x + radius).min(w - 1);
    let y1 = (y + radius).min(h - 1);
    let stride = w + 1;
    let area = ((x1 - x0 + 1) * (y1 - y0 + 1)) as f32;
    let sum = integral[(y1 + 1) * stride + (x1 + 1)]
        - integral[y0 * stride + (x1 + 1)]
        - integral[(y1 + 1) * stride + x0]
        + integral[y0 * stride + x0];
    sum as f32 / area
}

/// Color-aware adaptive pip detector mirroring `src/lib/pipDetector.ts`:
/// combines grayscale luminance contrast with RGB Euclidean color distance so
/// red, blue, green, yellow, and orange pips are detected alongside black pips.
fn detect_blobs_for_polarity(
    img: &ColorIntegrals,
    w: usize,
    h: usize,
    dark_pips: bool,
    sensitivity: f32,
) -> (Vec<CandidateBlob>, u32) {
    let min_dim = w.min(h) as f32;
    let win_radius = (min_dim * 0.06).round().clamp(12.0, 32.0) as usize;
    let s = sensitivity.clamp(0.0, 1.0);
    let contrast_threshold = (48.0 - s * 24.0).round() as u32;
    let lum_thresh = contrast_threshold as f32;
    let color_dist_thresh = 68.0 - s * 32.0;

    let total = w * h;
    let mut mask = vec![0u8; total];
    for y in 0..h {
        let row = y * w;
        for x in 0..w {
            let idx = row + x;
            let ml = local_mean(&img.ii_l, w, h, x, y, win_radius);
            if dark_pips {
                if ml > 110.0 {
                    let l = img.gray[idx] as f32;
                    let is_dark = l < ml - lum_thresh && l < ml * 0.68;
                    let mut is_color = false;
                    if !is_dark && img.sat[idx] > 34 {
                        let mr = local_mean(&img.ii_r, w, h, x, y, win_radius);
                        let mg = local_mean(&img.ii_g, w, h, x, y, win_radius);
                        let mb = local_mean(&img.ii_b, w, h, x, y, win_radius);
                        let dr = img.r[idx] as f32 - mr;
                        let dg = img.g[idx] as f32 - mg;
                        let db = img.b[idx] as f32 - mb;
                        is_color = (dr * dr + dg * dg + db * db).sqrt() > color_dist_thresh;
                    }
                    if is_dark || is_color {
                        mask[idx] = 1;
                    }
                }
            } else if ml < 155.0 {
                let l = img.gray[idx] as f32;
                let is_bright = l > ml + lum_thresh;
                let mut is_color = false;
                if !is_bright && img.sat[idx] > 48 {
                    let mr = local_mean(&img.ii_r, w, h, x, y, win_radius);
                    let mg = local_mean(&img.ii_g, w, h, x, y, win_radius);
                    let mb = local_mean(&img.ii_b, w, h, x, y, win_radius);
                    let dr = img.r[idx] as f32 - mr;
                    let dg = img.g[idx] as f32 - mg;
                    let db = img.b[idx] as f32 - mb;
                    is_color = (dr * dr + dg * dg + db * db).sqrt() > color_dist_thresh;
                }
                if is_bright || is_color {
                    mask[idx] = 1;
                }
            }
        }
    }

    let min_r = (min_dim * 0.009).max(2.4);
    let max_r = min_dim * 0.065;
    let min_area = std::f32::consts::PI * min_r * min_r * 0.65;
    let max_area = std::f32::consts::PI * max_r * max_r * 1.25;

    let mut visited = vec![0u8; total];
    let mut queue = Vec::with_capacity(256);
    let mut raw: Vec<CandidateBlob> = Vec::new();

    for i in 0..total {
        if mask[i] == 0 || visited[i] != 0 {
            continue;
        }
        queue.clear();
        queue.push(i);
        visited[i] = 1;
        let mut head = 0usize;

        let mut area = 0usize;
        let mut sum_x = 0.0f32;
        let mut sum_y = 0.0f32;
        let mut sum_r = 0.0f32;
        let mut sum_g = 0.0f32;
        let mut sum_b = 0.0f32;
        let mut min_x = w;
        let mut max_x = 0usize;
        let mut min_y = h;
        let mut max_y = 0usize;
        let mut touches_edge = false;

        while head < queue.len() {
            let curr = queue[head];
            head += 1;
            let cy = curr / w;
            let cx = curr - cy * w;

            area += 1;
            sum_x += cx as f32;
            sum_y += cy as f32;
            sum_r += img.r[curr] as f32;
            sum_g += img.g[curr] as f32;
            sum_b += img.b[curr] as f32;

            min_x = min_x.min(cx);
            max_x = max_x.max(cx);
            min_y = min_y.min(cy);
            max_y = max_y.max(cy);
            if cx == 0 || cy == 0 || cx == w - 1 || cy == h - 1 {
                touches_edge = true;
            }

            if cx > 0 && mask[curr - 1] == 1 && visited[curr - 1] == 0 {
                visited[curr - 1] = 1;
                queue.push(curr - 1);
            }
            if cx + 1 < w && mask[curr + 1] == 1 && visited[curr + 1] == 0 {
                visited[curr + 1] = 1;
                queue.push(curr + 1);
            }
            if cy > 0 && mask[curr - w] == 1 && visited[curr - w] == 0 {
                visited[curr - w] = 1;
                queue.push(curr - w);
            }
            if cy + 1 < h && mask[curr + w] == 1 && visited[curr + w] == 0 {
                visited[curr + w] = 1;
                queue.push(curr + w);
            }
        }

        let area_f = area as f32;
        if touches_edge || area_f < min_area || area_f > max_area {
            continue;
        }

        let bw = (max_x - min_x + 1) as f32;
        let bh = (max_y - min_y + 1) as f32;
        let aspect = bw.max(bh) / bw.min(bh).max(1.0);
        if aspect > 1.75 {
            continue;
        }

        let fill = area_f / (bw * bh);
        if !(0.52..=0.96).contains(&fill) {
            continue;
        }

        let cx = sum_x / area_f;
        let cy = sum_y / area_f;
        let radius = (area_f / std::f32::consts::PI).sqrt();
        let br = sum_r / area_f;
        let bg = sum_g / area_f;
        let bb = sum_b / area_f;

        let ring_r = (radius * 1.9).max(radius + 3.5);
        let mut ring_lum_sum = 0.0f32;
        let mut ring_sat_sum = 0.0f32;
        let mut ring_dist_sum = 0.0f32;
        let mut ring_count = 0usize;
        let mut ring_distinct = 0usize;
        for k in 0..12 {
            let ang = (k as f32 / 12.0) * std::f32::consts::TAU;
            let rx = (cx + ang.cos() * ring_r).round() as isize;
            let ry = (cy + ang.sin() * ring_r).round() as isize;
            if rx >= 0 && rx < w as isize && ry >= 0 && ry < h as isize {
                let p = ry as usize * w + rx as usize;
                ring_count += 1;
                ring_lum_sum += img.gray[p] as f32;
                ring_sat_sum += img.sat[p] as f32;
                let dr = img.r[p] as f32 - br;
                let dg = img.g[p] as f32 - bg;
                let db = img.b[p] as f32 - bb;
                let d = (dr * dr + dg * dg + db * db).sqrt();
                ring_dist_sum += d;
                if d > color_dist_thresh * 0.8 {
                    ring_distinct += 1;
                }
            }
        }
        if ring_count < 8 || ring_distinct < (ring_count * 66 + 99) / 100 {
            continue;
        }

        let ring_mean = ring_lum_sum / ring_count as f32;
        let avg_sat = ring_sat_sum / ring_count as f32;
        let avg_color_dist = ring_dist_sum / ring_count as f32;
        if dark_pips && (ring_mean < 145.0 || avg_sat > 70.0) {
            continue;
        }
        if !dark_pips && ring_mean > 110.0 {
            continue;
        }

        let shape_score = (1.0 - (fill - 0.785).abs() * 1.6).clamp(0.0, 1.0)
            * (1.0 - (aspect - 1.0) * 0.65).clamp(0.0, 1.0);
        let contrast_score = (avg_color_dist / 190.0).clamp(0.0, 1.0);
        let confidence = (shape_score * 0.6 + contrast_score * 0.4).clamp(0.0, 1.0);

        raw.push(CandidateBlob {
            cx,
            cy,
            radius,
            confidence,
        });
    }

    // Prune size outliers using median radius
    let mut filtered = raw;
    if filtered.len() >= 4 {
        let mut radii: Vec<f32> = filtered.iter().map(|b| b.radius).collect();
        radii.sort_by(|a, b| a.total_cmp(b));
        let median_r = radii[radii.len() / 2];
        filtered.retain(|b| b.radius >= median_r * 0.55 && b.radius <= median_r * 1.65);
    }

    // Merge overlapping detections
    filtered.sort_by(|a, b| b.confidence.total_cmp(&a.confidence));
    let mut merged: Vec<CandidateBlob> = Vec::new();
    for blob in filtered {
        let overlaps = merged.iter().any(|e| {
            let d = (e.cx - blob.cx).hypot(e.cy - blob.cy);
            d < e.radius.max(blob.radius) * 1.25
        });
        if !overlaps {
            merged.push(blob);
        }
    }

    (merged, contrast_threshold)
}

fn score_set(blobs: &[CandidateBlob]) -> f32 {
    if blobs.is_empty() {
        return 0.0;
    }
    let avg_conf: f32 = blobs.iter().map(|b| b.confidence).sum::<f32>() / blobs.len() as f32;
    let mean_r: f32 = blobs.iter().map(|b| b.radius).sum::<f32>() / blobs.len() as f32;
    let var = blobs
        .iter()
        .map(|b| (b.radius - mean_r) * (b.radius - mean_r))
        .sum::<f32>()
        / blobs.len() as f32;
    let cv = if mean_r > 0.0 { var.sqrt() / mean_r } else { 1.0 };
    let consistency = (1.0 - cv * 1.5).clamp(0.0, 1.0);
    avg_conf * 0.65 + consistency * 0.35 + (blobs.len().min(24) as f32) * 0.015
}

/// Optional pure-Rust ONNX inference hook via `tract-onnx` when compiled with `--features onnx`.
#[cfg(feature = "onnx")]
fn try_run_onnx(
    rgba: &[u8],
    width: usize,
    height: usize,
    conf_threshold: f32,
) -> Option<Vec<BoundingBox>> {
    use tract_onnx::prelude::*;

    let model_path = std::path::Path::new("src-tauri/models/domino_detector.onnx");
    if !model_path.exists() {
        return None;
    }

    let input_size = 320usize;
    let model = tract_onnx::onnx()
        .model_for_path(model_path)
        .ok()?
        .with_input_fact(0, f32::fact([1, 3, input_size, input_size]).into())
        .ok()?
        .into_optimized()
        .ok()?
        .into_runnable()
        .ok()?;

    // Nearest-neighbor resize RGBA -> CHW normalized RGB [0, 1]
    let mut tensor_data = vec![0.0f32; 3 * input_size * input_size];
    let plane = input_size * input_size;
    for dy in 0..input_size {
        let sy = (dy * height) / input_size;
        for dx in 0..input_size {
            let sx = (dx * width) / input_size;
            let p = (sy * width + sx) * 4;
            let idx = dy * input_size + dx;
            tensor_data[idx] = rgba[p] as f32 / 255.0;
            tensor_data[plane + idx] = rgba[p + 1] as f32 / 255.0;
            tensor_data[plane * 2 + idx] = rgba[p + 2] as f32 / 255.0;
        }
    }

    let input = Tensor::from_shape(&[1, 3, input_size, input_size], &tensor_data).ok()?;
    let outputs = model.run(tvec!(input.into())).ok()?;
    let out = outputs.first()?.to_array_view::<f32>().ok()?;
    let shape = out.shape();
    if shape.len() != 3 {
        return None;
    }

    // Support both YOLO11/v8 `[1, 4+C, N]` and transposed `[1, N, 4+C]`
    let (channels_first, num_attrs, num_preds) = if shape[1] < shape[2] {
        (true, shape[1], shape[2])
    } else {
        (false, shape[2], shape[1])
    };
    if num_attrs < 5 {
        return None;
    }
    let num_classes = num_attrs - 4;
    let mut boxes = Vec::new();

    for i in 0..num_preds {
        let get_val = |attr: usize| -> f32 {
            if channels_first {
                out[[0, attr, i]]
            } else {
                out[[0, i, attr]]
            }
        };

        let mut best_class = 0usize;
        let mut best_conf = 0.0f32;
        for c in 0..num_classes {
            let score = get_val(4 + c);
            if score > best_conf {
                best_conf = score;
                best_class = c;
            }
        }
        if best_conf < conf_threshold {
            continue;
        }

        let cx = get_val(0) / input_size as f32;
        let cy = get_val(1) / input_size as f32;
        let bw = get_val(2) / input_size as f32;
        let bh = get_val(3) / input_size as f32;
        let (label, pip_count) = if num_classes == 1 {
            ("domino".to_string(), None)
        } else {
            double_six_label_and_sum(best_class)
        };

        boxes.push(BoundingBox {
            x: cx.clamp(0.0, 1.0),
            y: cy.clamp(0.0, 1.0),
            width: bw.clamp(0.0, 1.0),
            height: bh.clamp(0.0, 1.0),
            confidence: best_conf,
            class_id: best_class,
            label,
            pip_count,
        });
    }

    Some(apply_nms(boxes, 0.45))
}

#[cfg(not(feature = "onnx"))]
fn try_run_onnx(
    _rgba: &[u8],
    _width: usize,
    _height: usize,
    _conf_threshold: f32,
) -> Option<Vec<BoundingBox>> {
    None
}

/// Runs domino detection on raw RGBA bytes received via Tauri binary IPC (zero Base64).
/// Uses pure-Rust `tract-onnx` YOLO inference when compiled with `--features onnx` and
/// a model file is present; otherwise runs the native Rust Stage-2 adaptive pip detector.
pub fn detect_from_rgba(
    rgba: &[u8],
    width: u32,
    height: u32,
    polarity: &str,
    sensitivity: f32,
) -> Result<DetectionResponse, String> {
    let start = Instant::now();
    let w = width as usize;
    let h = height as usize;
    let expected = w
        .checked_mul(h)
        .and_then(|n| n.checked_mul(4))
        .ok_or_else(|| "Image dimensions overflow".to_string())?;
    if rgba.len() < expected || w == 0 || h == 0 {
        return Err(format!(
            "Invalid RGBA buffer: expected {expected} bytes for {width}x{height}, got {}",
            rgba.len()
        ));
    }

    // Attempt Stage-1 ONNX YOLO detection if feature + model are present
    if let Some(tiles) = try_run_onnx(rgba, w, h, (1.0 - sensitivity).clamp(0.25, 0.7)) {
        return Ok(DetectionResponse {
            pips: Vec::new(),
            tiles,
            backend: "onnx".to_string(),
            model_loaded: true,
            polarity_used: polarity.to_string(),
            width,
            height,
            processing_ms: start.elapsed().as_millis() as u64,
            contrast_threshold: 0,
        });
    }

    // Native Rust color-aware adaptive-threshold + ring-contrast pip detector
    let integrals = build_color_integrals(rgba, w, h);
    let mut use_dark = polarity != "light-pips";
    let (mut best_blobs, mut best_thresh) =
        detect_blobs_for_polarity(&integrals, w, h, use_dark, sensitivity);

    if polarity == "auto" {
        let (light_blobs, light_thresh) =
            detect_blobs_for_polarity(&integrals, w, h, false, sensitivity);
        if score_set(&light_blobs) > score_set(&best_blobs) + 0.05
            || (best_blobs.is_empty() && !light_blobs.is_empty())
        {
            use_dark = false;
            best_blobs = light_blobs;
            best_thresh = light_thresh;
        }
    }

    let min_dim = w.min(h) as f32;
    let pips = best_blobs
        .into_iter()
        .enumerate()
        .map(|(idx, b)| DetectedPip {
            id: format!("pip-{idx}-{}-{}", b.cx.round() as u32, b.cy.round() as u32),
            x: b.cx / w as f32,
            y: b.cy / h as f32,
            r: b.radius / min_dim,
            confidence: (b.confidence * 100.0).round() / 100.0,
        })
        .collect();

    Ok(DetectionResponse {
        pips,
        tiles: Vec::new(),
        backend: "rust-cv".to_string(),
        model_loaded: false,
        polarity_used: if use_dark {
            "dark-pips".to_string()
        } else {
            "light-pips".to_string()
        },
        width,
        height,
        processing_ms: start.elapsed().as_millis() as u64,
        contrast_threshold: best_thresh,
    })
}
