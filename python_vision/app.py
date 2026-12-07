"""
VantageTrack Python OpenCV + YOLO / Faster R-CNN + SORT/Deep SORT/ByteTrack Server.
Supports real-time webcam MJPEG streaming, uploaded video processing with MP4 export,
live statistics JSON API, and CSV detection log downloads.

Usage:
    python python_vision/app.py --model yolo11n --tracker bytetrack --conf 0.42 --device auto
"""

import argparse
import os
import tempfile
import time
from typing import Generator
import cv2
from flask import Flask, Response, jsonify, request, send_file
from flask_cors import CORS

from python_vision.counter import LineCounterAndLogger
from python_vision.detector import ObjectDetector
from python_vision.tracker import MultiObjectTracker

app = Flask(__name__)
CORS(app)

STATE = {
    "detector": None,
    "tracker_name": "bytetrack",
    "conf": 0.42,
    "counter": LineCounterAndLogger(),
    "fps": 0.0,
}


def generate_stream(source) -> Generator[bytes, None, None]:
    cap = cv2.VideoCapture(source)
    if not cap.isOpened():
        raise RuntimeError(f"Unable to open video source: {source}")

    detector: ObjectDetector = STATE["detector"]
    tracker = MultiObjectTracker(
        algorithm=STATE["tracker_name"],
        conf_threshold=STATE["conf"],
    )
    counter = LineCounterAndLogger()
    STATE["counter"] = counter

    frame_idx = 0
    prev_t = time.perf_counter()

    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                break

            frame_idx += 1
            now = time.perf_counter()
            fps = 1.0 / max(1e-4, now - prev_t)
            prev_t = now
            STATE["fps"] = STATE["fps"] * 0.8 + fps * 0.2 if STATE["fps"] > 0 else fps

            detect_floor = (
                max(0.12, STATE["conf"] * 0.4)
                if STATE["tracker_name"] == "bytetrack"
                else STATE["conf"]
            )
            detections = detector.detect(frame, conf_threshold=detect_floor)
            tracks = tracker.update(detections, frame)
            counter.update(tracks, frame_idx, frame.shape[1], frame.shape[0])
            annotated = counter.draw_overlays(frame, tracks, STATE["fps"])

            ok_enc, buffer = cv2.imencode(".jpg", annotated)
            if not ok_enc:
                continue

            yield (
                b"--frame\r\n"
                b"Content-Type: image/jpeg\r\n\r\n" + buffer.tobytes() + b"\r\n"
            )
    finally:
        cap.release()


@app.route("/api/health", methods=["GET"])
def health():
    det: ObjectDetector = STATE["detector"]
    return jsonify(
        {
            "status": "ok",
            "model": det.model_name if det else None,
            "device": det.device if det else None,
            "tracker": STATE["tracker_name"],
            "fps": round(STATE["fps"], 2),
        }
    )


@app.route("/api/stats", methods=["GET"])
def stats():
    counter: LineCounterAndLogger = STATE["counter"]
    return jsonify({"fps": round(STATE["fps"], 2), **counter.summary()})


@app.route("/api/video_feed", methods=["GET"])
def video_feed():
    cam_index = int(request.args.get("camera", "0"))
    return Response(
        generate_stream(cam_index),
        mimetype="multipart/x-mixed-replace; boundary=frame",
    )


@app.route("/api/process_video", methods=["POST"])
def process_uploaded_video():
    if "file" not in request.files:
        return jsonify({"error": "No video file uploaded under form key 'file'"}), 400

    uploaded = request.files["file"]
    tmp_dir = tempfile.mkdtemp(prefix="vantagetrack_")
    in_path = os.path.join(tmp_dir, uploaded.filename or "input.mp4")
    out_path = os.path.join(tmp_dir, "processed_output.mp4")
    csv_path = os.path.join(tmp_dir, "detections.csv")
    uploaded.save(in_path)

    cap = cv2.VideoCapture(in_path)
    if not cap.isOpened():
        return jsonify({"error": "Unsupported or unreadable video format"}), 400

    fps_in = cap.get(cv2.CAP_PROP_FPS) or 30.0
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    writer = cv2.VideoWriter(
        out_path, cv2.VideoWriter_fourcc(*"mp4v"), fps_in, (width, height)
    )

    detector: ObjectDetector = STATE["detector"]
    tracker = MultiObjectTracker(
        algorithm=STATE["tracker_name"],
        conf_threshold=STATE["conf"],
    )
    counter = LineCounterAndLogger()
    STATE["counter"] = counter

    frame_idx = 0
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        frame_idx += 1
        detections = detector.detect(frame, conf_threshold=STATE["conf"])
        tracks = tracker.update(detections, frame)
        counter.update(tracks, frame_idx, width, height)
        annotated = counter.draw_overlays(frame, tracks, fps_in)
        writer.write(annotated)

    cap.release()
    writer.release()
    counter.export_csv(csv_path)

    return jsonify(
        {
            "frames_processed": frame_idx,
            "output_video": out_path,
            "csv_logs": csv_path,
            **counter.summary(),
        }
    )


@app.route("/api/export_csv", methods=["GET"])
def export_csv():
    counter: LineCounterAndLogger = STATE["counter"]
    tmp_csv = os.path.join(tempfile.gettempdir(), "vantagetrack_detections.csv")
    counter.export_csv(tmp_csv)
    return send_file(tmp_csv, as_attachment=True, download_name="vantagetrack_detections.csv")


def main() -> None:
    parser = argparse.ArgumentParser(description="VantageTrack Python OpenCV/YOLO Server")
    parser.add_argument("--model", default="yolo11n", help="yolo11n/s/m, yolov8n/s/m, or faster_rcnn_resnet50")
    parser.add_argument("--tracker", default="bytetrack", choices=["bytetrack", "deepsort", "sort"])
    parser.add_argument("--conf", type=float, default=0.42, help="Confidence threshold")
    parser.add_argument("--device", default="auto", choices=["auto", "cuda", "cpu"])
    parser.add_argument("--port", type=int, default=5000)
    args = parser.parse_args()

    STATE["tracker_name"] = args.tracker
    STATE["conf"] = args.conf
    STATE["detector"] = ObjectDetector(model_name=args.model, device=args.device)

    print(
        f"VantageTrack Python CV Server running on http://0.0.0.0:{args.port} "
        f"[model={args.model}, tracker={args.tracker}, device={STATE['detector'].device}]"
    )
    app.run(host="0.0.0.0", port=args.port, threaded=True)


if __name__ == "__main__":
    main()
