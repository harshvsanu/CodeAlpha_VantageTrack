import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { detectorEngine } from '../vision/detector';
import {
  captureCanvasScreenshot,
  captureThumbnailDataUrl,
  exportDetectionLogsCSV,
  ProcessedVideoRecorder,
} from '../vision/exportUtils';
import { renderVisionOverlay } from '../vision/renderer';
import { drawPanningCameraFrame, SAMPLE_SCENES } from '../vision/sampleScenes';
import { MultiObjectTracker } from '../vision/trackers';
import { TripwireCounter } from '../vision/tripwire';
import {
  ClassStat,
  CrossingEvent,
  DEFAULT_SETTINGS,
  FrameLogEntry,
  NavSection,
  PerformanceSample,
  RESOLUTION_MAP,
  SampleScene,
  SessionRecord,
  TrackedObject,
  TripwireLine,
  VideoSourceType,
  VisionSettings,
} from '../vision/types';

const SETTINGS_STORAGE_KEY = 'vantagetrack_settings_v1';
const HISTORY_STORAGE_KEY = 'vantagetrack_history_v1';

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
}

export interface VisionContextValue {
  // Navigation
  activeSection: NavSection;
  setActiveSection: (section: NavSection) => void;

  // Settings
  settings: VisionSettings;
  updateSettings: (partial: Partial<VisionSettings>) => void;
  updateTripwire: (partial: Partial<TripwireLine>) => void;
  resetSettings: () => void;

  // Detector state
  modelState: 'idle' | 'loading' | 'ready' | 'error';
  modelError: string | null;
  computeBackend: string;
  reloadModel: () => Promise<void>;

  // Source & playback state
  sourceType: VideoSourceType;
  sourceName: string;
  activeSampleId: string | null;
  isRunning: boolean;
  isPaused: boolean;
  sourceError: string | null;
  clearSourceError: () => void;

  // Video file timeline state
  videoDuration: number;
  videoCurrentTime: number;
  playbackRate: number;
  setPlaybackRate: (rate: number) => void;
  seekVideo: (timeSec: number) => void;

  // Cameras
  cameras: CameraDeviceInfo[];
  selectedCameraId: string;
  setSelectedCameraId: (id: string) => void;
  refreshCameras: () => Promise<void>;

  // Controls
  startWebcam: (deviceId?: string) => Promise<void>;
  loadUploadedVideo: (file: File) => Promise<void>;
  startSampleScene: (scene: SampleScene) => Promise<void>;
  pauseProcessing: () => void;
  resumeProcessing: () => void;
  stopProcessing: (saveToHistory?: boolean) => void;
  restartProcessing: () => void;
  resetCounters: () => void;

  // Recording, screenshot, export
  isRecording: boolean;
  recordingSeconds: number;
  toggleRecording: () => Promise<void>;
  takeScreenshot: () => string | null;
  lastScreenshotUrl: string | null;
  exportCurrentCSV: () => boolean;
  saveCurrentSnapshotToHistory: () => SessionRecord | null;

  // Live metrics & telemetry
  activeTracks: TrackedObject[];
  totalUniqueTracks: number;
  entries: number;
  exits: number;
  crossingEvents: CrossingEvent[];
  classStats: ClassStat[];
  fps: number;
  inferenceMs: number;
  framesProcessed: number;
  perfHistory: PerformanceSample[];
  frameLogsCount: number;

  // Display canvas attachment & interactive tripwire handle
  attachDisplayCanvas: (canvas: HTMLCanvasElement | null) => void;
  setActiveTripwireHandle: (handle: 'start' | 'end' | null) => void;

  // History
  history: SessionRecord[];
  deleteHistoryRecord: (id: string) => void;
  clearHistory: () => void;
}

const VisionContext = createContext<VisionContextValue | null>(null);

function loadStoredSettings(): VisionSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      tripwire: { ...DEFAULT_SETTINGS.tripwire, ...(parsed.tripwire || {}) },
      overlay: { ...DEFAULT_SETTINGS.overlay, ...(parsed.overlay || {}) },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadStoredHistory(): SessionRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const VisionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [settings, setSettings] = useState<VisionSettings>(loadStoredSettings);
  const [history, setHistory] = useState<SessionRecord[]>(loadStoredHistory);

  const [modelState, setModelState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [modelError, setModelError] = useState<string | null>(null);
  const [computeBackend, setComputeBackend] = useState<string>('initializing');

  const [sourceType, setSourceType] = useState<VideoSourceType>('none');
  const [sourceName, setSourceName] = useState<string>('');
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [sourceError, setSourceError] = useState<string | null>(null);

  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [videoCurrentTime, setVideoCurrentTime] = useState<number>(0);
  const [playbackRate, setPlaybackRateState] = useState<number>(1);

  const [cameras, setCameras] = useState<CameraDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');

  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [lastScreenshotUrl, setLastScreenshotUrl] = useState<string | null>(null);

  // Live reactive telemetry state (throttled cleanly to ~8-10 Hz for crisp UI without React overhead)
  const [activeTracks, setActiveTracks] = useState<TrackedObject[]>([]);
  const [totalUniqueTracks, setTotalUniqueTracks] = useState<number>(0);
  const [entries, setEntries] = useState<number>(0);
  const [exits, setExits] = useState<number>(0);
  const [crossingEvents, setCrossingEvents] = useState<CrossingEvent[]>([]);
  const [classStats, setClassStats] = useState<ClassStat[]>([]);
  const [fps, setFps] = useState<number>(0);
  const [inferenceMs, setInferenceMs] = useState<number>(0);
  const [framesProcessed, setFramesProcessed] = useState<number>(0);
  const [perfHistory, setPerfHistory] = useState<PerformanceSample[]>([]);
  const [frameLogsCount, setFrameLogsCount] = useState<number>(0);

  // Persistent engine refs
  const settingsRef = useRef<VisionSettings>(settings);
  settingsRef.current = settings;

  const isRunningRef = useRef<boolean>(false);
  const isPausedRef = useRef<boolean>(false);
  const sourceTypeRef = useRef<VideoSourceType>('none');
  const sourceNameRef = useRef<string>('');

  // Internal offscreen processing canvases & hidden media elements
  const frameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const outputCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const uploadedUrlRef = useRef<string | null>(null);
  const sampleImageRef = useRef<HTMLImageElement | null>(null);
  const sampleSceneRef = useRef<SampleScene | null>(null);
  const sampleElapsedRef = useRef<number>(0);
  const lastLoopTimeRef = useRef<number>(0);

  // Algorithms
  const trackerRef = useRef<MultiObjectTracker>(new MultiObjectTracker());
  const tripwireRef = useRef<TripwireCounter>(new TripwireCounter());
  const recorderRef = useRef<ProcessedVideoRecorder>(new ProcessedVideoRecorder());
  const activeHandleRef = useRef<'start' | 'end' | null>(null);

  // Session accumulators
  const frameLogsRef = useRef<FrameLogEntry[]>([]);
  const framesProcessedRef = useRef<number>(0);
  const sessionStartMsRef = useRef<number>(0);
  const fpsEmaRef = useRef<number>(0);
  const fpsSumRef = useRef<number>(0);
  const fpsSamplesCountRef = useRef<number>(0);
  const lastFpsTickRef = useRef<number>(0);
  const lastUiSyncRef = useRef<number>(0);
  const lastPerfSampleRef = useRef<number>(0);
  const inferenceBusyRef = useRef<boolean>(false);
  const latestTracksRef = useRef<TrackedObject[]>([]);
  const latestInferenceMsRef = useRef<number>(0);
  const rafIdRef = useRef<number>(0);

  // Ensure offscreen canvases & hidden video element exist once
  useEffect(() => {
    const fc = document.createElement('canvas');
    const oc = document.createElement('canvas');
    const vid = document.createElement('video');
    vid.playsInline = true;
    vid.muted = true;
    vid.crossOrigin = 'anonymous';
    frameCanvasRef.current = fc;
    outputCanvasRef.current = oc;
    videoElRef.current = vid;

    return () => {
      cancelAnimationFrame(rafIdRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (uploadedUrlRef.current) {
        URL.revokeObjectURL(uploadedUrlRef.current);
      }
    };
  }, []);

  // Persist settings
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore quota errors
    }
  }, [settings]);

  // Persist history
  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // ignore quota errors
    }
  }, [history]);

  // Load neural model on mount and whenever modelId changes
  const reloadModel = useCallback(async () => {
    setModelState('loading');
    setModelError(null);
    try {
      const { backend } = await detectorEngine.ensureLoaded(settingsRef.current.modelId);
      setComputeBackend(backend);
      setModelState('ready');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to load neural detection weights. Check network connectivity.';
      setModelError(msg);
      setModelState('error');
    }
  }, []);

  useEffect(() => {
    reloadModel();
  }, [settings.modelId, reloadModel]);

  // Recording elapsed timer
  useEffect(() => {
    if (!isRecording) {
      setRecordingSeconds(0);
      return;
    }
    const id = window.setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  // Enumerate webcams
  const refreshCameras = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Camera ${idx + 1}`,
        }));
      setCameras(videoInputs);
      if (videoInputs.length > 0 && !selectedCameraId) {
        setSelectedCameraId(videoInputs[0].deviceId);
      }
    } catch {
      // Ignore permission restriction before initial prompt
    }
  }, [selectedCameraId]);

  useEffect(() => {
    refreshCameras();
  }, [refreshCameras]);

  const updateSettings = useCallback((partial: Partial<VisionSettings>) => {
    setSettings((prev) => ({
      ...prev,
      ...partial,
      overlay: partial.overlay ? { ...prev.overlay, ...partial.overlay } : prev.overlay,
      tripwire: partial.tripwire ? { ...prev.tripwire, ...partial.tripwire } : prev.tripwire,
    }));
  }, []);

  const updateTripwire = useCallback((partial: Partial<TripwireLine>) => {
    setSettings((prev) => ({
      ...prev,
      tripwire: { ...prev.tripwire, ...partial },
    }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const resetSessionMetrics = useCallback(() => {
    trackerRef.current.reset();
    tripwireRef.current.reset();
    frameLogsRef.current = [];
    framesProcessedRef.current = 0;
    latestTracksRef.current = [];
    fpsEmaRef.current = 0;
    fpsSumRef.current = 0;
    fpsSamplesCountRef.current = 0;
    sessionStartMsRef.current = performance.now();
    lastFpsTickRef.current = performance.now();
    lastUiSyncRef.current = 0;
    lastPerfSampleRef.current = 0;

    setActiveTracks([]);
    setTotalUniqueTracks(0);
    setEntries(0);
    setExits(0);
    setCrossingEvents([]);
    setClassStats([]);
    setFps(0);
    setInferenceMs(0);
    setFramesProcessed(0);
    setPerfHistory([]);
    setFrameLogsCount(0);
  }, []);

  const saveCurrentSnapshotToHistory = useCallback((): SessionRecord | null => {
    const src = sourceTypeRef.current;
    if (src === 'none' || framesProcessedRef.current === 0) return null;

    const durationSec = Math.max(
      1,
      (performance.now() - sessionStartMsRef.current) / 1000
    );
    const avgFps =
      fpsSamplesCountRef.current > 0
        ? fpsSumRef.current / fpsSamplesCountRef.current
        : fpsEmaRef.current;

    const record: SessionRecord = {
      id: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: sourceNameRef.current || (src === 'webcam' ? 'Live Webcam Feed' : 'Video Session'),
      sourceType: src,
      startedAt: new Date(Date.now() - durationSec * 1000).toISOString(),
      durationSec,
      framesProcessed: framesProcessedRef.current,
      totalUniqueTracks: trackerRef.current.getTotalUniqueCount(),
      entries: tripwireRef.current.entryCount,
      exits: tripwireRef.current.exitCount,
      avgFps,
      modelId: settingsRef.current.modelId,
      trackerAlgorithm: settingsRef.current.trackerAlgorithm,
      resolution: settingsRef.current.resolution,
      classBreakdown: trackerRef.current.getUniqueCountsByClass(),
      thumbnailDataUrl: captureThumbnailDataUrl(outputCanvasRef.current),
      csvLogSample: frameLogsRef.current.slice(-600),
    };

    setHistory((prev) => [record, ...prev].slice(0, 40));
    return record;
  }, []);

  const cleanupActiveSource = useCallback(() => {
    cancelAnimationFrame(rafIdRef.current);
    isRunningRef.current = false;
    isPausedRef.current = false;
    inferenceBusyRef.current = false;

    if (recorderRef.current.isRecording()) {
      recorderRef.current.stopAndDownload();
      setIsRecording(false);
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }

    const vid = videoElRef.current;
    if (vid) {
      vid.pause();
      vid.srcObject = null;
      vid.removeAttribute('src');
      vid.load();
    }

    setIsRunning(false);
    setIsPaused(false);
  }, []);

  // Main real-time computer vision loop
  const runLoop = useCallback((now: number) => {
    if (!isRunningRef.current) return;
    rafIdRef.current = requestAnimationFrame(runLoop);

    const frameCanvas = frameCanvasRef.current;
    const outputCanvas = outputCanvasRef.current;
    if (!frameCanvas || !outputCanvas) return;

    const cfg = settingsRef.current;
    const res = RESOLUTION_MAP[cfg.resolution];

    if (frameCanvas.width !== res.width || frameCanvas.height !== res.height) {
      frameCanvas.width = res.width;
      frameCanvas.height = res.height;
      outputCanvas.width = res.width;
      outputCanvas.height = res.height;
    }

    const fCtx = frameCanvas.getContext('2d', { willReadFrequently: true });
    const oCtx = outputCanvas.getContext('2d');
    if (!fCtx || !oCtx) return;

    const dtSec = lastLoopTimeRef.current > 0 ? Math.min(0.1, (now - lastLoopTimeRef.current) / 1000) : 0.016;
    lastLoopTimeRef.current = now;

    // 1. Capture frame from active source when not paused
    let hasFrame = false;
    if (!isPausedRef.current) {
      const src = sourceTypeRef.current;
      if ((src === 'webcam' || src === 'upload') && videoElRef.current) {
        const vid = videoElRef.current;
        if (vid.readyState >= 2 && vid.videoWidth > 0) {
          // Maintain aspect ratio cleanly via cover/contain fit into target resolution
          drawMediaFit(fCtx, vid, res.width, res.height);
          hasFrame = true;
          if (src === 'upload') {
            setVideoCurrentTime(vid.currentTime);
          }
        }
      } else if (src === 'sample' && sampleImageRef.current && sampleSceneRef.current) {
        sampleElapsedRef.current += dtSec;
        drawPanningCameraFrame(
          fCtx,
          sampleImageRef.current,
          res.width,
          res.height,
          sampleElapsedRef.current,
          sampleSceneRef.current.panPattern
        );
        hasFrame = true;
      }
    }

    // 2. Dispatch real neural network inference asynchronously (non-blocking 60fps UI)
    if (hasFrame && !isPausedRef.current && !inferenceBusyRef.current && detectorEngine.getLoadedModelId()) {
      inferenceBusyRef.current = true;
      // ByteTrack needs lower-confidence detections for stage-2 occlusion rescue
      const detectFloor =
        cfg.trackerAlgorithm === 'bytetrack'
          ? Math.max(0.12, cfg.confidenceThreshold * 0.4)
          : cfg.confidenceThreshold;

      detectorEngine
        .detect(frameCanvas, detectFloor, cfg.selectedClasses)
        .then(({ detections, inferenceMs: infMs }) => {
          if (!isRunningRef.current) return;
          const ts = performance.now();

          const tracked = trackerRef.current.update(
            detections,
            {
              algorithm: cfg.trackerAlgorithm,
              confidenceThreshold: cfg.confidenceThreshold,
              iouThreshold: cfg.iouThreshold,
              maxAge: cfg.maxAge,
              minHits: cfg.minHits,
              trailLength: cfg.trailLength,
            },
            cfg.trackerAlgorithm === 'deepsort' ? frameCanvas : null,
            ts
          );

          tripwireRef.current.evaluate(tracked, cfg.tripwire, res.width, res.height, ts);

          latestTracksRef.current = tracked;
          latestInferenceMsRef.current = infMs;
          framesProcessedRef.current += 1;

          // Compute real processing FPS from consecutive inference frames
          const frameDeltaMs = Math.max(1, ts - lastFpsTickRef.current);
          lastFpsTickRef.current = ts;
          const instFps = Math.min(120, 1000 / frameDeltaMs);
          fpsEmaRef.current =
            fpsEmaRef.current === 0 ? instFps : fpsEmaRef.current * 0.8 + instFps * 0.2;
          fpsSumRef.current += fpsEmaRef.current;
          fpsSamplesCountRef.current += 1;

          // Record frame logs (keep rolling cap of 12,000 rows for crisp CSV exports without memory bloat)
          if (tracked.length > 0 && framesProcessedRef.current % 2 === 0) {
            const iso = new Date().toISOString();
            for (const tr of tracked) {
              frameLogsRef.current.push({
                timestamp: iso,
                frameIndex: framesProcessedRef.current,
                trackId: tr.trackId,
                className: tr.className,
                confidence: tr.confidence,
                x: tr.bbox.x,
                y: tr.bbox.y,
                width: tr.bbox.width,
                height: tr.bbox.height,
                speedPxPerSec: tr.speedPxPerSec,
                directionDeg: tr.directionDeg,
              });
            }
            if (frameLogsRef.current.length > 12000) {
              frameLogsRef.current.splice(0, frameLogsRef.current.length - 12000);
            }
          }

          // Sync React dashboard state every ~120ms
          if (ts - lastUiSyncRef.current >= 120) {
            lastUiSyncRef.current = ts;
            setActiveTracks(tracked);
            setTotalUniqueTracks(trackerRef.current.getTotalUniqueCount());
            setEntries(tripwireRef.current.entryCount);
            setExits(tripwireRef.current.exitCount);
            setCrossingEvents([...tripwireRef.current.events.slice(0, 40)]);
            setClassStats(trackerRef.current.getClassStats(tracked));
            setFps(fpsEmaRef.current);
            setInferenceMs(infMs);
            setFramesProcessed(framesProcessedRef.current);
            setFrameLogsCount(frameLogsRef.current.length);
          }

          // Append performance chart data point every 1 second
          if (ts - lastPerfSampleRef.current >= 1000) {
            lastPerfSampleRef.current = ts;
            const d = new Date();
            const label = d.toTimeString().slice(0, 8);
            setPerfHistory((prev) => [
              ...prev.slice(-39),
              {
                timeLabel: label,
                fps: Number(fpsEmaRef.current.toFixed(1)),
                inferenceMs: Number(infMs.toFixed(1)),
                activeCount: tracked.length,
              },
            ]);
          }
        })
        .catch(() => {
          // Ignore transient inference errors on source teardown
        })
        .finally(() => {
          inferenceBusyRef.current = false;
        });
    }

    // 3. Render video frame + bounding boxes, IDs, trajectories, and interactive tripwire to outputCanvas
    oCtx.drawImage(frameCanvas, 0, 0, res.width, res.height);
    renderVisionOverlay({
      ctx: oCtx,
      width: res.width,
      height: res.height,
      tracks: latestTracksRef.current,
      overlay: cfg.overlay,
      tripwire: cfg.tripwire,
      entries: tripwireRef.current.entryCount,
      exits: tripwireRef.current.exitCount,
      fps: fpsEmaRef.current,
      activeHandle: activeHandleRef.current,
    });

    // 4. Blit outputCanvas to whichever DetectionViewport canvas is currently mounted
    const disp = displayCanvasRef.current;
    if (disp) {
      if (disp.width !== res.width || disp.height !== res.height) {
        disp.width = res.width;
        disp.height = res.height;
      }
      const dCtx = disp.getContext('2d');
      if (dCtx) {
        dCtx.drawImage(outputCanvas, 0, 0);
      }
    }
  }, []);

  const startWebcam = useCallback(
    async (deviceId?: string) => {
      setSourceError(null);
      if (isRunningRef.current && framesProcessedRef.current > 15) {
        saveCurrentSnapshotToHistory();
      }
      cleanupActiveSource();
      resetSessionMetrics();

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setSourceError(
          'Webcam access is not supported in this browser context. Try uploading a video file or launching a sample camera feed.'
        );
        return;
      }

      try {
        // Ensure neural model is ready
        if (modelState !== 'ready') {
          await reloadModel();
        }

        const res = RESOLUTION_MAP[settingsRef.current.resolution];
        const targetDeviceId = deviceId ?? selectedCameraId;
        const constraints: MediaStreamConstraints = {
          video: {
            width: { ideal: res.width },
            height: { ideal: res.height },
            ...(targetDeviceId ? { deviceId: { exact: targetDeviceId } } : { facingMode: 'environment' }),
          },
          audio: false,
        };

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
        } catch {
          // Retry with relaxed constraints if exact device/resolution fails
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        mediaStreamRef.current = stream;
        await refreshCameras();

        const vid = videoElRef.current!;
        vid.srcObject = stream;
        await vid.play();

        const trackLabel = stream.getVideoTracks()[0]?.label || 'Live Webcam';
        sourceTypeRef.current = 'webcam';
        sourceNameRef.current = trackLabel;
        setSourceType('webcam');
        setSourceName(trackLabel);
        setActiveSampleId(null);
        setVideoDuration(0);
        setVideoCurrentTime(0);

        isRunningRef.current = true;
        isPausedRef.current = false;
        setIsRunning(true);
        setIsPaused(false);
        lastLoopTimeRef.current = performance.now();
        rafIdRef.current = requestAnimationFrame(runLoop);
      } catch (err) {
        const errorName = err instanceof DOMException ? err.name : '';
        if (errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError') {
          setSourceError(
            'Camera permission was denied. Allow camera access in your browser site settings, or use Video Upload / Sample Camera Feeds.'
          );
        } else if (errorName === 'NotFoundError' || errorName === 'DevicesNotFoundError') {
          setSourceError(
            'No webcam hardware was detected on this device. You can upload an MP4/MOV/WebM video or launch a sample camera feed.'
          );
        } else {
          setSourceError(
            err instanceof Error
              ? `Unable to start camera: ${err.message}`
              : 'Unable to access webcam device.'
          );
        }
      }
    },
    [
      cleanupActiveSource,
      modelState,
      refreshCameras,
      reloadModel,
      resetSessionMetrics,
      runLoop,
      saveCurrentSnapshotToHistory,
      selectedCameraId,
    ]
  );

  const loadUploadedVideo = useCallback(
    async (file: File) => {
      setSourceError(null);
      const validExts = ['.mp4', '.webm', '.mov', '.avi', '.mkv', '.m4v'];
      const lower = file.name.toLowerCase();
      const hasValidExt = validExts.some((ext) => lower.endsWith(ext));
      if (!file.type.startsWith('video/') && !hasValidExt) {
        setSourceError(
          `Unsupported file format (${file.name}). Please upload an MP4, MOV, WebM, or AVI video file.`
        );
        return;
      }

      if (isRunningRef.current && framesProcessedRef.current > 15) {
        saveCurrentSnapshotToHistory();
      }
      cleanupActiveSource();
      resetSessionMetrics();

      if (uploadedUrlRef.current) {
        URL.revokeObjectURL(uploadedUrlRef.current);
      }

      const objectUrl = URL.createObjectURL(file);
      uploadedUrlRef.current = objectUrl;

      try {
        if (modelState !== 'ready') {
          await reloadModel();
        }

        const vid = videoElRef.current!;
        vid.loop = true;
        vid.playbackRate = playbackRate;
        vid.src = objectUrl;

        await new Promise<void>((resolve, reject) => {
          const onLoaded = () => {
            vid.removeEventListener('loadeddata', onLoaded);
            vid.removeEventListener('error', onErr);
            resolve();
          };
          const onErr = () => {
            vid.removeEventListener('loadeddata', onLoaded);
            vid.removeEventListener('error', onErr);
            reject(
              new Error(
                'Browser could not decode this video codec (some legacy AVI encodings require H.264/MP4 or WebM).'
              )
            );
          };
          vid.addEventListener('loadeddata', onLoaded);
          vid.addEventListener('error', onErr);
          vid.load();
        });

        await vid.play();

        sourceTypeRef.current = 'upload';
        sourceNameRef.current = file.name;
        setSourceType('upload');
        setSourceName(file.name);
        setActiveSampleId(null);
        setVideoDuration(Number.isFinite(vid.duration) ? vid.duration : 0);
        setVideoCurrentTime(0);

        isRunningRef.current = true;
        isPausedRef.current = false;
        setIsRunning(true);
        setIsPaused(false);
        lastLoopTimeRef.current = performance.now();
        rafIdRef.current = requestAnimationFrame(runLoop);
      } catch (err) {
        setSourceError(
          err instanceof Error
            ? err.message
            : 'Unable to decode uploaded video file.'
        );
      }
    },
    [
      cleanupActiveSource,
      modelState,
      playbackRate,
      reloadModel,
      resetSessionMetrics,
      runLoop,
      saveCurrentSnapshotToHistory,
    ]
  );

  const startSampleScene = useCallback(
    async (scene: SampleScene) => {
      setSourceError(null);
      if (isRunningRef.current && framesProcessedRef.current > 15) {
        saveCurrentSnapshotToHistory();
      }
      cleanupActiveSource();
      resetSessionMetrics();

      try {
        if (modelState !== 'ready') {
          await reloadModel();
        }

        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error(`Failed to load sample feed image: ${scene.title}`));
          img.src = scene.imageUrl;
        });

        sampleImageRef.current = img;
        sampleSceneRef.current = scene;
        sampleElapsedRef.current = 0;

        sourceTypeRef.current = 'sample';
        sourceNameRef.current = scene.title;
        setSourceType('sample');
        setSourceName(scene.title);
        setActiveSampleId(scene.id);
        setVideoDuration(0);
        setVideoCurrentTime(0);

        isRunningRef.current = true;
        isPausedRef.current = false;
        setIsRunning(true);
        setIsPaused(false);
        lastLoopTimeRef.current = performance.now();
        rafIdRef.current = requestAnimationFrame(runLoop);
      } catch (err) {
        setSourceError(
          err instanceof Error ? err.message : 'Unable to start sample camera feed.'
        );
      }
    },
    [
      cleanupActiveSource,
      modelState,
      reloadModel,
      resetSessionMetrics,
      runLoop,
      saveCurrentSnapshotToHistory,
    ]
  );

  const pauseProcessing = useCallback(() => {
    if (!isRunningRef.current) return;
    isPausedRef.current = true;
    setIsPaused(true);
    if (sourceTypeRef.current === 'upload' && videoElRef.current) {
      videoElRef.current.pause();
    }
  }, []);

  const resumeProcessing = useCallback(() => {
    if (!isRunningRef.current) return;
    isPausedRef.current = false;
    setIsPaused(false);
    lastLoopTimeRef.current = performance.now();
    if (sourceTypeRef.current === 'upload' && videoElRef.current) {
      videoElRef.current.play().catch(() => {});
    }
  }, []);

  const stopProcessing = useCallback(
    (saveToHistory = true) => {
      if (saveToHistory && framesProcessedRef.current > 5) {
        saveCurrentSnapshotToHistory();
      }
      cleanupActiveSource();
      sourceTypeRef.current = 'none';
      sourceNameRef.current = '';
      setSourceType('none');
      setSourceName('');
      setActiveSampleId(null);
      setVideoDuration(0);
      setVideoCurrentTime(0);
    },
    [cleanupActiveSource, saveCurrentSnapshotToHistory]
  );

  const restartProcessing = useCallback(() => {
    if (!isRunningRef.current) return;
    resetSessionMetrics();
    if (sourceTypeRef.current === 'upload' && videoElRef.current) {
      videoElRef.current.currentTime = 0;
      setVideoCurrentTime(0);
      if (isPausedRef.current) {
        isPausedRef.current = false;
        setIsPaused(false);
      }
      videoElRef.current.play().catch(() => {});
    } else if (sourceTypeRef.current === 'sample') {
      sampleElapsedRef.current = 0;
      if (isPausedRef.current) {
        isPausedRef.current = false;
        setIsPaused(false);
      }
    } else if (sourceTypeRef.current === 'webcam') {
      if (isPausedRef.current) {
        isPausedRef.current = false;
        setIsPaused(false);
      }
    }
  }, [resetSessionMetrics]);

  const resetCounters = useCallback(() => {
    resetSessionMetrics();
  }, [resetSessionMetrics]);

  const setPlaybackRate = useCallback((rate: number) => {
    setPlaybackRateState(rate);
    if (videoElRef.current) {
      videoElRef.current.playbackRate = rate;
    }
  }, []);

  const seekVideo = useCallback((timeSec: number) => {
    if (sourceTypeRef.current === 'upload' && videoElRef.current) {
      videoElRef.current.currentTime = timeSec;
      setVideoCurrentTime(timeSec);
    }
  }, []);

  const toggleRecording = useCallback(async () => {
    if (recorderRef.current.isRecording()) {
      await recorderRef.current.stopAndDownload('vantagetrack_processed');
      setIsRecording(false);
    } else if (outputCanvasRef.current && isRunningRef.current) {
      const ok = recorderRef.current.start(outputCanvasRef.current, 30);
      if (ok) {
        setIsRecording(true);
      } else {
        setSourceError('Video recording (MediaRecorder) is not supported in this browser.');
      }
    }
  }, []);

  const takeScreenshot = useCallback(() => {
    const url = captureCanvasScreenshot(outputCanvasRef.current, 'vantagetrack_frame');
    if (url) {
      setLastScreenshotUrl(url);
    }
    return url;
  }, []);

  const exportCurrentCSV = useCallback(() => {
    return exportDetectionLogsCSV(frameLogsRef.current, 'vantagetrack_detections');
  }, []);

  const attachDisplayCanvas = useCallback((canvas: HTMLCanvasElement | null) => {
    displayCanvasRef.current = canvas;
    // Immediately blit the latest processed frame if paused so canvas is never blank on view switch
    if (canvas && outputCanvasRef.current && isRunningRef.current) {
      canvas.width = outputCanvasRef.current.width;
      canvas.height = outputCanvasRef.current.height;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(outputCanvasRef.current, 0, 0);
    }
  }, []);

  const setActiveTripwireHandle = useCallback((handle: 'start' | 'end' | null) => {
    activeHandleRef.current = handle;
  }, []);

  const deleteHistoryRecord = useCallback((id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
  }, []);

  const value = useMemo<VisionContextValue>(
    () => ({
      activeSection,
      setActiveSection,
      settings,
      updateSettings,
      updateTripwire,
      resetSettings,
      modelState,
      modelError,
      computeBackend,
      reloadModel,
      sourceType,
      sourceName,
      activeSampleId,
      isRunning,
      isPaused,
      sourceError,
      clearSourceError: () => setSourceError(null),
      videoDuration,
      videoCurrentTime,
      playbackRate,
      setPlaybackRate,
      seekVideo,
      cameras,
      selectedCameraId,
      setSelectedCameraId,
      refreshCameras,
      startWebcam,
      loadUploadedVideo,
      startSampleScene,
      pauseProcessing,
      resumeProcessing,
      stopProcessing,
      restartProcessing,
      resetCounters,
      isRecording,
      recordingSeconds,
      toggleRecording,
      takeScreenshot,
      lastScreenshotUrl,
      exportCurrentCSV,
      saveCurrentSnapshotToHistory,
      activeTracks,
      totalUniqueTracks,
      entries,
      exits,
      crossingEvents,
      classStats,
      fps,
      inferenceMs,
      framesProcessed,
      perfHistory,
      frameLogsCount,
      attachDisplayCanvas,
      setActiveTripwireHandle,
      history,
      deleteHistoryRecord,
      clearHistory,
    }),
    [
      activeSection,
      settings,
      updateSettings,
      updateTripwire,
      resetSettings,
      modelState,
      modelError,
      computeBackend,
      reloadModel,
      sourceType,
      sourceName,
      activeSampleId,
      isRunning,
      isPaused,
      sourceError,
      videoDuration,
      videoCurrentTime,
      playbackRate,
      setPlaybackRate,
      seekVideo,
      cameras,
      selectedCameraId,
      refreshCameras,
      startWebcam,
      loadUploadedVideo,
      startSampleScene,
      pauseProcessing,
      resumeProcessing,
      stopProcessing,
      restartProcessing,
      resetCounters,
      isRecording,
      recordingSeconds,
      toggleRecording,
      takeScreenshot,
      lastScreenshotUrl,
      exportCurrentCSV,
      saveCurrentSnapshotToHistory,
      activeTracks,
      totalUniqueTracks,
      entries,
      exits,
      crossingEvents,
      classStats,
      fps,
      inferenceMs,
      framesProcessed,
      perfHistory,
      frameLogsCount,
      attachDisplayCanvas,
      setActiveTripwireHandle,
      history,
      deleteHistoryRecord,
      clearHistory,
    ]
  );

  return <VisionContext.Provider value={value}>{children}</VisionContext.Provider>;
};

export function useVision(): VisionContextValue {
  const ctx = useContext(VisionContext);
  if (!ctx) {
    throw new Error('useVision must be used within a VisionProvider');
  }
  return ctx;
}

function drawMediaFit(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  targetW: number,
  targetH: number
): void {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (vw === 0 || vh === 0) return;

  const videoAspect = vw / vh;
  const targetAspect = targetW / targetH;

  ctx.fillStyle = '#070A10';
  ctx.fillRect(0, 0, targetW, targetH);

  let drawW = targetW;
  let drawH = targetH;
  let offsetX = 0;
  let offsetY = 0;

  if (videoAspect > targetAspect) {
    drawH = targetW / videoAspect;
    offsetY = (targetH - drawH) / 2;
  } else {
    drawW = targetH * videoAspect;
    offsetX = (targetW - drawW) / 2;
  }

  ctx.drawImage(video, offsetX, offsetY, drawW, drawH);
}

export { SAMPLE_SCENES };
