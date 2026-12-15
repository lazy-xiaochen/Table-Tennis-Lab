"""Command-line interface for PingPong Lab local video telemetry analyzer."""

from __future__ import annotations

import argparse
import json
import sys
from typing import Optional, Sequence

from .calibration import interactive_select_corners
from .pipeline import PipelineConfig, TableTennisPipeline, build_demo_telemetry_bundle


def _parse_corners_arg(corners_arg: Optional[str]) -> Optional[list[list[float]]]:
    if not corners_arg:
        return None
    if corners_arg.endswith(".json"):
        with open(corners_arg, "r", encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, dict) and "imageCornersPx" in data:
            return data["imageCornersPx"]
        return data
    # Format: "x1,y1;x2,y2;x3,y3;x4,y4"
    parts = [p.strip() for p in corners_arg.split(";") if p.strip()]
    if len(parts) != 4:
        raise ValueError("Expected 4 corners formatted as 'x1,y1;x2,y2;x3,y3;x4,y4' or a .json file")
    return [[float(v) for v in p.split(",")] for p in parts]


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="pingpong-analyze",
        description="PingPong Lab (球析) local Python CV/ML video telemetry analyzer",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    # calibrate subcommand
    p_cal = sub.add_parser("calibrate", help="Interactively click 4 ITTF table corners on frame 0")
    p_cal.add_argument("--video", required=True, help="Path to local match/training video")
    p_cal.add_argument("--output", required=True, help="Output corners JSON path")

    # analyze subcommand
    p_run = sub.add_parser("analyze", help="Analyze a local video and export PingPong Lab telemetry JSON")
    p_run.add_argument("--video", required=True, help="Path to local video file (.mp4/.mov)")
    p_run.add_argument("--output", required=True, help="Output telemetry JSON path")
    p_run.add_argument(
        "--corners",
        default=None,
        help="Table corners JSON file or 'x1,y1;x2,y2;x3,y3;x4,y4' [TL,TR,BR,BL]",
    )
    p_run.add_argument("--player-hand", choices=["right", "left"], default="right")
    p_run.add_argument("--opponent-hand", choices=["right", "left"], default="right")
    p_run.add_argument(
        "--pose-backend",
        choices=["auto", "mediapipe", "yolo", "optical_flow"],
        default="auto",
        help="Pose estimation backend (default: auto)",
    )
    p_run.add_argument(
        "--export-highlights",
        default=None,
        help="Optional output MP4 path for dead-time-removed highlight reel (requires ffmpeg)",
    )

    # demo-json subcommand
    p_demo = sub.add_parser("demo-json", help="Export a schema-valid demo telemetry JSON file")
    p_demo.add_argument("--output", required=True, help="Output demo JSON path")

    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.command == "calibrate":
        corners = interactive_select_corners(args.video)
        with open(args.output, "w", encoding="utf-8") as f:
            json.dump({"imageCornersPx": corners}, f, indent=2)
        print(f"Saved 4 table corners to {args.output}")
        return 0

    if args.command == "demo-json":
        bundle = build_demo_telemetry_bundle()
        bundle.save_json(args.output)
        print(f"Exported demo telemetry JSON to {args.output}")
        return 0

    if args.command == "analyze":
        corners = _parse_corners_arg(args.corners)
        cfg = PipelineConfig(
            corners_px=corners,
            player_handedness=args.player_hand,
            opponent_handedness=args.opponent_hand,
            pose_backend=args.pose_backend,
            export_highlights_path=args.export_highlights,
        )
        pipeline = TableTennisPipeline(cfg)
        bundle = pipeline.run(args.video)
        bundle.save_json(args.output)
        print(
            f"Done! Detected {bundle.summary.rally_count} rallies "
            f"(removed {bundle.summary.dead_time_ratio * 100:.1f}% dead time), "
            f"{bundle.summary.detected_bounce_count} bounces -> {args.output}"
        )
        return 0

    return 1


if __name__ == "__main__":
    sys.exit(main())
