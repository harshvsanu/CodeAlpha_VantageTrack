export type NavSection =
  | 'home'
  | 'live'
  | 'upload'
  | 'monitor'
  | 'analytics'
  | 'history'
  | 'settings';

export type DetectorModelId = 'lite_mobilenet_v2' | 'mobilenet_v2';

export type PythonModelId =
  | 'yolo11n'
  | 'yolo11s'
  | 'yolo11m'
  | 'yolov8n'
  | 'yolov8s'
  | 'yolov8m'
  | 'faster_rcnn_resnet50';

export type TrackerAlgorithm = 'bytetrack' | 'deepsort' | 'sort';

export type ResolutionPreset = '640x360' | '960x540' | '1280x720';

export type VideoSourceType = 'none' | 'webcam' | 'upload' | 'sample';

export interface SampleScene {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  expectedClasses: string[];
  panPattern: 'horizontal' | 'orbit' | 'sweep';
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RawDetection {
  bbox: BoundingBox;
  className: string;
  confidence: number;
}

export interface TrajectoryPoint {
  x: number;
  y: number;
  t: number;
}

export interface TrackedObject {
  trackId: number;
  className: string;
  confidence: number;
  bbox: BoundingBox;
  center: { x: number; y: number };
  velocity: { vx: number; vy: number };
  speedPxPerSec: number;
  directionDeg: number;
  trajectory: TrajectoryPoint[];
  age: number;
  hits: number;
  timeSinceUpdate: number;
  color: string;
  firstSeen: number;
  lastSeen: number;
  confirmed: boolean;
}

export interface TripwireLine {
  enabled: boolean;
  /** Normalized coordinates [0..1] relative to video width/height */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
}

export interface CrossingEvent {
  id: string;
  trackId: number;
  className: string;
  direction: 'entry' | 'exit';
  timestamp: number;
  confidence: number;
}

export interface FrameLogEntry {
  timestamp: string;
  frameIndex: number;
  trackId: number;
  className: string;
  confidence: number;
  x: number;
  y: number;
  width: number;
  height: number;
  speedPxPerSec: number;
  directionDeg: number;
}

export interface PerformanceSample {
  timeLabel: string;
  fps: number;
  inferenceMs: number;
  activeCount: number;
}

export interface ClassStat {
  className: string;
  uniqueCount: number;
  activeCount: number;
  avgConfidence: number;
  peakActive: number;
}

export interface OverlayOptions {
  showBoxes: boolean;
  showLabels: boolean;
  showTrackIds: boolean;
  showTrajectories: boolean;
  showVectors: boolean;
  showTripwire: boolean;
}

export interface VisionSettings {
  modelId: DetectorModelId;
  pythonModelId: PythonModelId;
  pythonDevice: 'auto' | 'cuda' | 'cpu';
  trackerAlgorithm: TrackerAlgorithm;
  confidenceThreshold: number;
  iouThreshold: number;
  maxAge: number;
  minHits: number;
  trailLength: number;
  resolution: ResolutionPreset;
  selectedClasses: string[]; // Empty array means detect all 80 COCO classes
  tripwire: TripwireLine;
  overlay: OverlayOptions;
}

export interface SessionRecord {
  id: string;
  name: string;
  sourceType: Exclude<VideoSourceType, 'none'>;
  startedAt: string;
  durationSec: number;
  framesProcessed: number;
  totalUniqueTracks: number;
  entries: number;
  exits: number;
  avgFps: number;
  modelId: DetectorModelId;
  trackerAlgorithm: TrackerAlgorithm;
  resolution: ResolutionPreset;
  classBreakdown: Record<string, number>;
  thumbnailDataUrl?: string;
  csvLogSample: FrameLogEntry[];
}

export const RESOLUTION_MAP: Record<ResolutionPreset, { width: number; height: number; label: string }> = {
  '640x360': { width: 640, height: 360, label: '640 × 360 (Fast)' },
  '960x540': { width: 960, height: 540, label: '960 × 540 (Balanced)' },
  '1280x720': { width: 1280, height: 720, label: '1280 × 720 (HD)' },
};

export const COMMON_COCO_CLASSES = [
  'person',
  'bicycle',
  'car',
  'motorcycle',
  'bus',
  'truck',
  'traffic light',
  'dog',
  'cat',
  'backpack',
  'handbag',
  'bottle',
  'cup',
  'chair',
  'potted plant',
  'tv',
  'laptop',
  'mouse',
  'keyboard',
  'cell phone',
  'book',
  'clock',
];

export const DEFAULT_SETTINGS: VisionSettings = {
  modelId: 'lite_mobilenet_v2',
  pythonModelId: 'yolo11n',
  pythonDevice: 'auto',
  trackerAlgorithm: 'bytetrack',
  confidenceThreshold: 0.42,
  iouThreshold: 0.25,
  maxAge: 28,
  minHits: 2,
  trailLength: 36,
  resolution: '960x540',
  selectedClasses: [],
  tripwire: {
    enabled: true,
    x1: 0.12,
    y1: 0.56,
    x2: 0.88,
    y2: 0.56,
    label: 'Counting Line A',
  },
  overlay: {
    showBoxes: true,
    showLabels: true,
    showTrackIds: true,
    showTrajectories: true,
    showVectors: true,
    showTripwire: true,
  },
};
