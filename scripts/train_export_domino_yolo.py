#!/usr/bin/env python3
"""
Train a lightweight YOLO11n domino detector and export it as ONNX for Fichero's
pure-Rust `tract-onnx` backend (`src-tauri/models/domino_detector.onnx`).

Requirements:
    pip install ultralytics onnx onnxsim

Dataset:
    Download a domino detection dataset in YOLO format (e.g., from Roboflow Universe)
    and point `--data` to its `data.yaml`.
    - For single-stage counting: use 28 classes (double-six) or 55 classes (double-nine).
    - For two-stage arbitrary dominoes: use 1 class (`domino`) + Rust pip counter.

Usage:
    python3 scripts/train_export_domino_yolo.py --data path/to/data.yaml --epochs 50 --imgsz 320
"""
import argparse
import shutil
from pathlib import Path


def main() -> None:
    parser = argparse.ArgumentParser(description="Train & export YOLO11n domino ONNX model")
    parser.add_argument("--data", required=True, help="Path to YOLO data.yaml")
    parser.add_argument("--model", default="yolo11n.pt", help="Base checkpoint (yolo11n.pt or yolov8n.pt)")
    parser.add_argument("--epochs", type=int, default=50, help="Training epochs")
    parser.add_argument("--imgsz", type=int, default=320, help="Input resolution (320 recommended for mobile)")
    parser.add_argument("--half", action="store_true", help="Export FP16 weights (~50% smaller)")
    parser.add_argument("--int8", action="store_true", help="Export INT8 quantized ONNX (~75% smaller)")
    parser.add_argument(
        "--out",
        default="src-tauri/models/domino_detector.onnx",
        help="Destination ONNX model path",
    )
    args = parser.parse_args()

    from ultralytics import YOLO

    model = YOLO(args.model)
    model.train(data=args.data, epochs=args.epochs, imgsz=args.imgsz, batch=16)

    best_pt = Path(model.trainer.save_dir) / "weights" / "best.pt"
    best = YOLO(str(best_pt))
    onnx_path = Path(
        best.export(
            format="onnx",
            imgsz=args.imgsz,
            simplify=True,
            opset=17,
            half=args.half,
            int8=args.int8,
        )
    )

    dest = Path(args.out)
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(onnx_path, dest)
    print(f"Exported ONNX model to {dest} ({dest.stat().st_size / (1024 * 1024):.2f} MB)")
    print("Build with ONNX enabled: cargo check --features onnx (or npx tauri build --features onnx)")


if __name__ == "__main__":
    main()
