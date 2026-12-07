# VantageTrack — Real-Time Object Detection & Multi-Object Tracking System

VantageTrack is a complete AI-powered object detection, multi-object tracking, trajectory visualization, virtual line counting, and real-time analytics platform.

It ships with:
1. **Interactive Real-Time Web Dashboard (`src/`)** — Runs live neural object detection (`TensorFlow.js` + `COCO-SSD` on WebGL GPU with CPU fallback) directly in the browser on live webcams, uploaded videos (MP4/MOV/WebM/AVI), and test camera feeds, paired with native implementations of **ByteTrack**, **Deep SORT**, and **SORT**.
2. **Modular Python OpenCV / YOLO Pipeline (`python_vision/`)** — Full Python 3.10+ backend supporting **Ultralytics YOLOv8 / YOLO11**, optional **Faster R-CNN ResNet50 FPN v2**, **SORT**, **Deep SORT**, and **ByteTrack** with automatic CUDA GPU acceleration and CPU fallback.

---

## Key Features

- **Real-Time Multi-Source Video Input**: Live webcam switching, drag-and-drop video file upload (MP4, MOV, WebM, AVI) with seekable timeline & playback speed, plus instant photorealistic PTZ test feeds.
- **Selectable Tracking Algorithms**:
  - **ByteTrack**: Two-stage Kalman association using both high- and low-confidence detections to maintain IDs across temporary occlusion.
  - **Deep SORT**: 7-state Kalman Filter fused with spatial visual appearance cosine distance and an age matching cascade.
  - **SORT**: Low-latency Linear Kalman Filter + exact Hungarian IoU linear sum assignment.
- **Interactive Virtual Counting Line**: Drag endpoints `A` and `B` directly on the video canvas to count directional **Entries** and **Exits** with per-track debouncing.
- **Analytics & Exports**: Live FPS and inference latency charts, category-wise unique counts, PNG screenshot capture, processed video recording (`MediaRecorder` / `cv2.VideoWriter`), CSV detection log export, and persistent Detection History.

---

## Project Architecture

```text
├── src/
│   ├── vision/
│   │   ├── detector.ts          # TensorFlow.js COCO-SSD WebGL/CPU engine
│   │   ├── kalman.ts            # 7-state Linear Kalman Box Filter
│   │   ├── hungarian.ts         # Exact Munkres linear sum assignment
│   │   ├── appearance.ts        # 48-D spatial color appearance descriptor (Deep SORT)
│   │   ├── trackers.ts          # ByteTrack, Deep SORT, and SORT tracker engine
│   │   ├── tripwire.ts          # 2D line intersection Entry/Exit counter
│   │   ├── renderer.ts          # High-contrast canvas bounding boxes, IDs & trails
│   │   └── exportUtils.ts       # CSV export, PNG capture, MediaRecorder recording
│   ├── context/VisionContext.tsx
│   └── components/views/        # All 7 dashboard sections
├── python_vision/
│   ├── detector.py              # Ultralytics YOLOv8/YOLO11 & Faster R-CNN (CUDA/CPU)
│   ├── tracker.py               # Python SORT, Deep SORT, and ByteTrack
│   ├── counter.py               # OpenCV overlays, tripwire counter & Pandas CSV export
│   └── app.py                   # Flask MJPEG streaming & video upload processing API
├── requirements.txt             # Python 3.10+ dependencies
└── README.md
```

---

## Running the Interactive Web Dashboard

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. For a production build:

```bash
npm run build
```

---

## Running the Python OpenCV / YOLO / Deep SORT Backend

### 1. Environment Setup (Python 3.10+)

```bash
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install --upgrade pip
pip install -r requirements.txt
```

> **CUDA GPU Acceleration**: Install the PyTorch build matching your CUDA toolkit from [pytorch.org](https://pytorch.org/get-started/locally/). When `--device auto` is set, the detector automatically uses CUDA if available and falls back to CPU otherwise.

### 2. Launch the Python Vision Server

```bash
# YOLO11 Nano + ByteTrack (Recommended real-time default)
python -m python_vision.app --model yolo11n --tracker bytetrack --conf 0.42 --device auto

# YOLOv8 Small + Deep SORT
python -m python_vision.app --model yolov8s --tracker deepsort --conf 0.45 --device auto

# Optional Faster R-CNN ResNet50 FPN v2 + SORT
python -m python_vision.app --model faster_rcnn_resnet50 --tracker sort --conf 0.50 --device auto
```

### 3. API Endpoints

- `GET /api/health` — Returns active model, CUDA/CPU device, tracker, and live FPS.
- `GET /api/video_feed?camera=0` — Real-time annotated MJPEG webcam stream.
- `POST /api/process_video` — Accepts multipart video file (`file`), processes frames with OpenCV, writes annotated `processed_output.mp4`, and exports `detections.csv`.
- `GET /api/stats` — Current session unique counts, category breakdown, and line crossings.
- `GET /api/export_csv` — Downloads detection logs in CSV format via Pandas.
