"""Dead-time removal and active rally segmentation using visual + optional audio signals."""

from __future__ import annotations

from dataclasses import dataclass
import os
import shutil
import subprocess
import tempfile
from typing import Optional, Sequence
import cv2
import numpy as np
from scipy.io import wavfile
from scipy.ndimage import uniform_filter1d
from scipy.signal import butter, find_peaks, sosfiltfilt


@dataclass
class RallyWindow:
    start_sec: float
    end_sec: float
    confidence: float
    estimated_hit_count: int

    @property
    def duration_sec(self) -> float:
        return max(0.0, self.end_sec - self.start_sec)


@dataclass
class SegmentationConfig:
    sample_fps: float = 10.0
    smooth_window_sec: float = 0.6
    high_threshold_quantile: float = 0.68
    low_threshold_quantile: float = 0.48
    min_rally_sec: float = 1.2
    merge_gap_sec: float = 1.4
    pad_sec: float = 0.35
    use_audio_if_available: bool = True


def extract_visual_motion_signal(
    video_path: str,
    roi_polygon: Optional[np.ndarray] = None,
    sample_fps: float = 10.0,
) -> tuple[np.ndarray, np.ndarray, float]:
    """Compute normalized frame-to-frame motion energy inside the table/play ROI.

    Returns (timestamps_sec, energy_0_to_1, total_duration_sec).
    """
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise FileNotFoundError(f"Unable to open video: {video_path}")

    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    duration_sec = frame_count / fps if fps > 0 else 0.0
    step = max(1, int(round(fps / max(1.0, sample_fps))))

    mask: Optional[np.ndarray] = None
    prev_gray: Optional[np.ndarray] = None
    timestamps: list[float] = []
    energies: list[float] = []

    frame_idx = 0
    while True:
        ok, frame = cap.read()
        if not ok or frame is None:
            break

        if frame_idx % step == 0:
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            # Downscale for fast CPU motion profiling
            h, w = gray.shape
            scale = min(1.0, 320.0 / max(1, w))
            small = cv2.resize(
                gray, (max(1, int(w * scale)), max(1, int(h * scale))), interpolation=cv2.INTER_AREA
            )
            small = cv2.GaussianBlur(small, (5, 5), 0)

            if mask is None and roi_polygon is not None:
                mask = np.zeros_like(small, dtype=np.uint8)
                scaled_poly = np.round(roi_polygon.astype(np.float64) * scale).astype(np.int32)
                cv2.fillPoly(mask, [scaled_poly], 255)
                # Dilate ROI upward/sideways so player swings near table count as play motion
                kernel = np.ones((21, 21), np.uint8)
                mask = cv2.dilate(mask, kernel, iterations=2)

            if prev_gray is not None:
                diff = cv2.absdiff(small, prev_gray)
                if mask is not None and int(np.count_nonzero(mask)) > 0:
                    val = float(np.mean(diff[mask > 0]))
                else:
                    val = float(np.mean(diff))
                timestamps.append(frame_idx / fps)
                energies.append(val)

            prev_gray = small

        frame_idx += 1

    cap.release()

    if not timestamps:
        return np.zeros(0, dtype=np.float64), np.zeros(0, dtype=np.float64), duration_sec

    ts_arr = np.asarray(timestamps, dtype=np.float64)
    en_arr = np.asarray(energies, dtype=np.float64)
    p95 = float(np.percentile(en_arr, 95))
    norm = np.clip(en_arr / max(p95, 1e-6), 0.0, 1.5)
    return ts_arr, norm, max(duration_sec, float(ts_arr[-1]))


def detect_audio_impact_peaks(
    audio_samples: np.ndarray,
    sample_rate: int,
    min_distance_sec: float = 0.16,
) -> np.ndarray:
    """Detect crisp table tennis ball impact timestamps (2-7.5 kHz bandpass peaks)."""
    if audio_samples.size == 0 or sample_rate <= 0:
        return np.zeros(0, dtype=np.float64)

    mono = (
        np.mean(audio_samples.astype(np.float64), axis=1)
        if audio_samples.ndim > 1
        else audio_samples.astype(np.float64)
    )
    nyq = sample_rate * 0.5
    low = min(2000.0 / nyq, 0.9)
    high = min(7500.0 / nyq, 0.98)
    if low < high and low > 0.01:
        sos = butter(4, [low, high], btype="bandpass", output="sos")
        filtered = sosfiltfilt(sos, mono)
    else:
        filtered = mono

    envelope = np.abs(filtered)
    win = max(1, int(sample_rate * 0.015))
    smooth_env = uniform_filter1d(envelope, size=win)
    baseline = float(np.median(smooth_env))
    mad = float(np.median(np.abs(smooth_env - baseline))) + 1e-9
    threshold = baseline + max(5.5 * mad, 0.15 * float(np.max(smooth_env)))

    peaks, _ = find_peaks(
        smooth_env,
        height=threshold,
        distance=max(1, int(min_distance_sec * sample_rate)),
    )
    return peaks.astype(np.float64) / float(sample_rate)


def extract_audio_peaks_from_video(video_path: str) -> np.ndarray:
    """Use ffmpeg (if installed) to extract mono WAV into a temp file and detect ball hits."""
    if shutil.which("ffmpeg") is None:
        return np.zeros(0, dtype=np.float64)

    with tempfile.TemporaryDirectory() as tmpdir:
        wav_path = os.path.join(tmpdir, "audio.wav")
        cmd = [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            video_path,
            "-ac",
            "1",
            "-ar",
            "16000",
            "-vn",
            wav_path,
        ]
        res = subprocess.run(cmd, capture_output=True, check=False)
        if res.returncode != 0 or not os.path.exists(wav_path):
            return np.zeros(0, dtype=np.float64)
        sr, data = wavfile.read(wav_path)
        return detect_audio_impact_peaks(data, int(sr))


def segment_rallies_from_signals(
    timestamps_sec: np.ndarray,
    visual_energy: np.ndarray,
    total_duration_sec: float,
    audio_peak_times_sec: Optional[np.ndarray] = None,
    config: Optional[SegmentationConfig] = None,
) -> list[RallyWindow]:
    """Segment active rallies and strip dead time using hysteresis thresholding."""
    cfg = config or SegmentationConfig()
    if timestamps_sec.size < 3 or total_duration_sec <= 0:
        return []

    dt = float(np.median(np.diff(timestamps_sec))) if timestamps_sec.size > 1 else 0.1
    smooth_pts = max(1, int(round(cfg.smooth_window_sec / max(dt, 1e-3))))
    combined = uniform_filter1d(visual_energy.astype(np.float64), size=smooth_pts)

    audio_peaks = (
        np.asarray(audio_peak_times_sec, dtype=np.float64)
        if audio_peak_times_sec is not None and len(audio_peak_times_sec) > 0
        else np.zeros(0, dtype=np.float64)
    )

    if audio_peaks.size > 0:
        # Fuse percussive impact density into the activity curve
        audio_curve = np.zeros_like(combined)
        for pk in audio_peaks:
            audio_curve += np.exp(-0.5 * ((timestamps_sec - pk) / 0.35) ** 2)
        a_max = float(np.max(audio_curve))
        if a_max > 1e-6:
            combined = 0.65 * combined + 0.35 * (audio_curve / a_max)

    # Guard completely static videos
    signal_span = float(np.max(combined) - np.min(combined))
    if signal_span < 0.08:
        return []

    high_th = max(
        float(np.quantile(combined, cfg.high_threshold_quantile)),
        float(np.min(combined)) + 0.32 * signal_span,
    )
    low_th = max(
        float(np.quantile(combined, cfg.low_threshold_quantile)),
        float(np.min(combined)) + 0.18 * signal_span,
    )
    low_th = min(low_th, high_th * 0.85)

    # Hysteresis state machine
    raw_segments: list[tuple[float, float]] = []
    in_rally = False
    start_t = 0.0
    for t, val in zip(timestamps_sec, combined):
        if not in_rally and val >= high_th:
            in_rally = True
            start_t = float(t)
        elif in_rally and val < low_th:
            in_rally = False
            raw_segments.append((start_t, float(t)))
    if in_rally:
        raw_segments.append((start_t, float(timestamps_sec[-1])))

    if not raw_segments:
        return []

    # Merge nearby segments across short lulls (e.g., high lob or pause before smash)
    merged: list[list[float]] = [[raw_segments[0][0], raw_segments[0][1]]]
    for s, e in raw_segments[1:]:
        if s - merged[-1][1] <= cfg.merge_gap_sec:
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])

    # Filter short noise bursts, pad boundaries, and estimate confidence & hit counts
    rallies: list[RallyWindow] = []
    for s, e in merged:
        if (e - s) < cfg.min_rally_sec:
            continue
        padded_s = max(0.0, s - cfg.pad_sec)
        padded_e = min(total_duration_sec, e + cfg.pad_sec)
        seg_mask = (timestamps_sec >= s) & (timestamps_sec <= e)
        seg_mean = float(np.mean(combined[seg_mask])) if np.any(seg_mask) else high_th
        seg_peak = float(np.max(combined[seg_mask])) if np.any(seg_mask) else high_th

        in_audio = audio_peaks[(audio_peaks >= padded_s) & (audio_peaks <= padded_e)]
        if in_audio.size >= 2:
            est_hits = int(in_audio.size)
            audio_bonus = 0.12
        else:
            # Roughly ~1.5 hits per second in amateur/intermediate rallies
            est_hits = max(2, int(round((e - s) * 1.45)))
            audio_bonus = 0.0

        energy_score = min(1.0, seg_mean / max(high_th, 1e-6)) * 0.55 + min(
            1.0, seg_peak / max(high_th * 1.3, 1e-6)
        ) * 0.30
        confidence = float(np.clip(energy_score + audio_bonus, 0.35, 0.96))

        rallies.append(
            RallyWindow(
                start_sec=padded_s,
                end_sec=padded_e,
                confidence=confidence,
                estimated_hit_count=est_hits,
            )
        )

    return rallies


def segment_video_rallies(
    video_path: str,
    roi_polygon: Optional[np.ndarray] = None,
    config: Optional[SegmentationConfig] = None,
) -> tuple[list[RallyWindow], float]:
    """Convenience entrypoint: analyze a video file and return (rallies, total_duration_sec)."""
    cfg = config or SegmentationConfig()
    ts, energy, total_dur = extract_visual_motion_signal(
        video_path, roi_polygon=roi_polygon, sample_fps=cfg.sample_fps
    )
    audio_peaks = (
        extract_audio_peaks_from_video(video_path) if cfg.use_audio_if_available else None
    )
    rallies = segment_rallies_from_signals(
        ts, energy, total_dur, audio_peak_times_sec=audio_peaks, config=cfg
    )
    return rallies, total_dur


def export_highlight_video(
    video_path: str,
    rallies: Sequence[RallyWindow],
    output_path: str,
) -> bool:
    """Export a dead-time-free highlight MP4 by concatenating active rallies via ffmpeg."""
    if not rallies or shutil.which("ffmpeg") is None:
        return False

    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    with tempfile.TemporaryDirectory() as tmpdir:
        concat_list = os.path.join(tmpdir, "clips.txt")
        clip_paths: list[str] = []
        for idx, r in enumerate(rallies):
            clip_file = os.path.join(tmpdir, f"rally_{idx:03d}.mp4")
            cmd = [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-ss",
                f"{r.start_sec:.3f}",
                "-to",
                f"{r.end_sec:.3f}",
                "-i",
                video_path,
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-c:a",
                "aac",
                clip_file,
            ]
            res = subprocess.run(cmd, capture_output=True, check=False)
            if res.returncode == 0 and os.path.exists(clip_file):
                clip_paths.append(clip_file)

        if not clip_paths:
            return False

        with open(concat_list, "w", encoding="utf-8") as f:
            for p in clip_paths:
                escaped = p.replace("'", "'\\''")
                f.write(f"file '{escaped}'\n")

        merge_cmd = [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            concat_list,
            "-c",
            "copy",
            output_path,
        ]
        res = subprocess.run(merge_cmd, capture_output=True, check=False)
        return res.returncode == 0 and os.path.exists(output_path)
