import unittest
import numpy as np
from pingpong_analyzer.rally_segmenter import (
    SegmentationConfig,
    detect_audio_impact_peaks,
    segment_rallies_from_signals,
)


class TestRallySegmenter(unittest.TestCase):
    def test_segments_two_rallies_and_removes_dead_time(self) -> None:
        # 30s timeline at 10 Hz with two active rallies: [4..9s] and [18..24s]
        ts = np.arange(0.0, 30.0, 0.1)
        energy = np.full_like(ts, 0.05)
        energy[(ts >= 4.0) & (ts <= 9.0)] = 0.85
        energy[(ts >= 18.0) & (ts <= 24.0)] = 0.90

        audio_peaks = np.array([4.4, 5.1, 5.9, 6.8, 7.6, 18.5, 19.3, 20.1, 21.0, 22.0, 23.1])
        rallies = segment_rallies_from_signals(
            ts,
            energy,
            total_duration_sec=30.0,
            audio_peak_times_sec=audio_peaks,
            config=SegmentationConfig(pad_sec=0.2),
        )

        self.assertEqual(len(rallies), 2)
        self.assertAlmostEqual(rallies[0].start_sec, 3.8, delta=0.8)
        self.assertAlmostEqual(rallies[0].end_sec, 9.2, delta=0.8)
        self.assertGreaterEqual(rallies[0].estimated_hit_count, 5)
        self.assertAlmostEqual(rallies[1].start_sec, 17.8, delta=0.8)
        self.assertAlmostEqual(rallies[1].end_sec, 24.2, delta=0.8)

        active = sum(r.duration_sec for r in rallies)
        self.assertLess(active, 15.0)  # Over 50% dead time removed

    def test_returns_empty_for_static_scene(self) -> None:
        ts = np.arange(0.0, 10.0, 0.1)
        energy = np.full_like(ts, 0.02)
        rallies = segment_rallies_from_signals(ts, energy, total_duration_sec=10.0)
        self.assertEqual(rallies, [])

    def test_audio_impact_detector_finds_crisp_clicks(self) -> None:
        sr = 16000
        duration = 3.0
        t = np.linspace(0, duration, int(sr * duration), endpoint=False)
        audio = np.random.default_rng(42).normal(0, 0.005, size=t.shape)
        # Inject 3 synthetic 4 kHz ping-pong click impulses at 0.5s, 1.2s, 2.0s
        for hit_t in (0.5, 1.2, 2.0):
            burst = np.exp(-((t - hit_t) / 0.004) ** 2) * np.sin(2 * np.pi * 4000 * t)
            audio += 0.8 * burst

        peaks = detect_audio_impact_peaks(audio, sr)
        self.assertEqual(len(peaks), 3)
        for detected, expected in zip(peaks, (0.5, 1.2, 2.0)):
            self.assertAlmostEqual(detected, expected, delta=0.05)


if __name__ == "__main__":
    unittest.main()
