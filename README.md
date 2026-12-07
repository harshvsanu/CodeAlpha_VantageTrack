# VantageTrack — Real-Time Object Detection & Multi-Object Tracking System

# VantageTrack
### AI-Powered Real-Time Object Detection & Tracking

VantageTrack is an intelligent computer vision platform designed to transform visual data into actionable insights through real-time object detection, identification, tracking, and analysis.

The platform focuses on processing visual inputs to recognize multiple objects, monitor their movement, and present meaningful information through an intuitive visual interface.

<img width="1672" height="941" alt="VantageTrack_ Neon Vision Dashboard" src="https://github.com/user-attachments/assets/dbfc4d41-7f21-49db-8a1b-ab24e6b9ac8c" />


## Key Features

### 1. Real-Time Object Detection
- Detect and identify objects from visual inputs.
- Visualize detected objects using bounding boxes.
- Display object categories and confidence information where supported.
- Process video-based detection workflows.

### 2. Multi-Object Tracking
- Track multiple detected objects.
- Maintain object identities across video frames where supported.
- Visualize object movement and trajectories.
- Monitor object movement patterns.

### 3. Live Video Processing
- Support video-based computer vision workflows.
- Visualize detection results.
- Monitor processed video frames.
- Enable real-time monitoring where supported by the implementation.

### 4. Analytics and Visualization
- Present detection-related information.
- Display object distribution and detection summaries.
- Visualize trends using charts and graphical elements.
- Provide an organized monitoring interface.

### 5. Intelligent Monitoring
- Support visual monitoring workflows.
- Help analyze traffic and pedestrian movement.
- Provide a foundation for smart surveillance and intelligent city applications.

## Potential Applications

- Smart Traffic Monitoring
- Vehicle Detection and Analysis
- Pedestrian Monitoring
- Smart City Infrastructure
- Public-Space Monitoring
- Crowd Movement Analysis
- Computer Vision Research

<img width="1130" height="444" alt="Screenshot 2026-12-07 at 12 55 55 PM" src="https://github.com/user-attachments/assets/f5d63c91-000a-4a35-b62e-3781e5869e98" />


## Project Vision

VantageTrack aims to make intelligent visual monitoring more accessible by combining computer vision, object recognition, tracking technologies, and meaningful data visualization into a unified platform.

**VantageTrack — See More. Track Smarter. Think Beyond.**



## Project Architecture

<img width="458" height="157" alt="Screenshot 2026-12-07 at 12 56 29 PM" src="https://github.com/user-attachments/assets/d8c84ad5-fcd1-49d2-938e-1f127f3b1a77" />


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
<img width="359" height="146" alt="Screenshot 2026-12-07 at 1 05 58 PM" src="https://github.com/user-attachments/assets/071f95d0-b573-4f1c-a8cd-389fad825f31" />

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
