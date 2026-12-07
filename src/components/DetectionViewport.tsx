import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Circle,
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Save,
  Square,
  Video,
} from 'lucide-react';
import { useVision } from '../context/VisionContext';
import { RESOLUTION_MAP } from '../vision/types';

interface DetectionViewportProps {
  emptyTitle?: string;
  emptySubtitle?: string;
  emptyAction?: React.ReactNode;
  showTimeline?: boolean;
}

export const DetectionViewport: React.FC<DetectionViewportProps> = ({
  emptyTitle = 'No video feed active',
  emptySubtitle = 'Start your webcam, upload a video file, or launch a sample camera feed to begin real-time detection and tracking.',
  emptyAction,
  showTimeline = true,
}) => {
  const {
    settings,
    updateTripwire,
    modelState,
    modelError,
    reloadModel,
    sourceType,
    sourceName,
    isRunning,
    isPaused,
    sourceError,
    clearSourceError,
    videoDuration,
    videoCurrentTime,
    playbackRate,
    setPlaybackRate,
    seekVideo,
    pauseProcessing,
    resumeProcessing,
    stopProcessing,
    restartProcessing,
    isRecording,
    recordingSeconds,
    toggleRecording,
    takeScreenshot,
    exportCurrentCSV,
    saveCurrentSnapshotToHistory,
    fps,
    inferenceMs,
    activeTracks,
    totalUniqueTracks,
    entries,
    exits,
    frameLogsCount,
    attachDisplayCanvas,
    setActiveTripwireHandle,
  } = useVision();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingHandleRef = useRef<'start' | 'end' | null>(null);
  const [cursorStyle, setCursorStyle] = useState<'default' | 'grab' | 'grabbing'>('default');
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  useEffect(() => {
    attachDisplayCanvas(canvasRef.current);
    return () => attachDisplayCanvas(null);
  }, [attachDisplayCanvas, isRunning]);

  const showNotice = (msg: string) => {
    setFeedbackNotice(msg);
    window.setTimeout(() => setFeedbackNotice(null), 2600);
  };

  // Interactive Virtual Counting Line Endpoint Dragging (A & B)
  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0.02, Math.min(0.98, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0.02, Math.min(0.98, (e.clientY - rect.top) / rect.height));
    return { nx, ny };
  };

  const hitTestHandle = (nx: number, ny: number): 'start' | 'end' | null => {
    if (!settings.tripwire.enabled || !settings.overlay.showTripwire) return null;
    const dStart = Math.hypot(nx - settings.tripwire.x1, ny - settings.tripwire.y1);
    const dEnd = Math.hypot(nx - settings.tripwire.x2, ny - settings.tripwire.y2);
    const hitRadius = 0.045;
    if (dStart < hitRadius && dStart <= dEnd) return 'start';
    if (dEnd < hitRadius) return 'end';
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getNormalizedPoint(e);
    if (!pt) return;
    const hit = hitTestHandle(pt.nx, pt.ny);
    if (hit) {
      draggingHandleRef.current = hit;
      setActiveTripwireHandle(hit);
      setCursorStyle('grabbing');
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getNormalizedPoint(e);
    if (!pt) return;

    if (draggingHandleRef.current === 'start') {
      updateTripwire({ x1: pt.nx, y1: pt.ny });
      return;
    }
    if (draggingHandleRef.current === 'end') {
      updateTripwire({ x2: pt.nx, y2: pt.ny });
      return;
    }

    const hit = hitTestHandle(pt.nx, pt.ny);
    setCursorStyle(hit ? 'grab' : 'default');
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (draggingHandleRef.current) {
      draggingHandleRef.current = null;
      setActiveTripwireHandle(null);
      setCursorStyle('default');
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
    }
  };

  const handleScreenshot = () => {
    const url = takeScreenshot();
    if (url) {
      showNotice('PNG screenshot captured and downloaded.');
    }
  };

  const handleExportCsv = () => {
    const ok = exportCurrentCSV();
    if (ok) {
      showNotice(`Exported ${frameLogsCount.toLocaleString()} detection log rows to CSV.`);
    } else {
      showNotice('No tracked detections logged yet for CSV export.');
    }
  };

  const handleSaveSnapshot = () => {
    const rec = saveCurrentSnapshotToHistory();
    if (rec) {
      showNotice('Session snapshot saved to Detection History.');
    }
  };

  const res = RESOLUTION_MAP[settings.resolution];

  const formatTime = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-slate-800/80 bg-[#121824]">
      {/* Viewport Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2 text-xs text-slate-400">
          {isRunning && !isPaused && (
            <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
          )}
          <span className="truncate font-medium text-slate-200">
            {isRunning ? sourceName : 'Monitor Standby'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono uppercase">
            {settings.trackerAlgorithm === 'deepsort'
              ? 'Deep SORT'
              : settings.trackerAlgorithm === 'bytetrack'
              ? 'ByteTrack'
              : 'SORT'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {res.width}×{res.height}
          </span>
        </div>

        <div className="flex items-center gap-4 font-mono text-xs tabular-nums text-slate-300">
          <span>{fps.toFixed(1)} FPS</span>
          <span className="text-slate-600" aria-hidden="true">
            /
          </span>
          <span>{inferenceMs.toFixed(0)} ms</span>
          <span className="text-slate-600" aria-hidden="true">
            /
          </span>
          <span>{activeTracks.length} active</span>
          <span className="text-slate-600" aria-hidden="true">
            /
          </span>
          <span>{totalUniqueTracks} unique</span>
        </div>
      </div>

      {/* Error Alerts */}
      {(sourceError || modelError) && (
        <div className="flex items-start justify-between gap-3 border-b border-rose-500/30 bg-rose-950/35 px-4 py-3 text-xs text-rose-200">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{sourceError || modelError}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {modelError && (
              <button
                type="button"
                onClick={() => reloadModel()}
                className="rounded px-2.5 py-1 font-medium text-rose-100 underline hover:text-white"
              >
                Retry Model
              </button>
            )}
            {sourceError && (
              <button
                type="button"
                onClick={clearSourceError}
                className="rounded px-2 py-1 font-medium text-rose-200 hover:bg-rose-900/50"
              >
                Dismiss
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main 16:9 Canvas Stage */}
      <div className="relative aspect-video w-full bg-[#070A10]">
        <canvas
          ref={canvasRef}
          width={res.width}
          height={res.height}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ cursor: isRunning ? cursorStyle : 'default' }}
          className={`h-full w-full object-contain touch-none ${isRunning ? 'block' : 'hidden'}`}
        />

        {/* Loading Model Overlay */}
        {modelState === 'loading' && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#070A10]/85 px-6 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-blue-400" />
            <p className="mt-3 text-sm font-medium text-slate-200">
              Loading TensorFlow.js neural detection weights
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Initializing WebGL hardware acceleration and pre-trained COCO detector
            </p>
          </div>
        )}

        {/* Idle Empty State */}
        {!isRunning && modelState !== 'loading' && (
          <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-800 bg-[#121824] text-slate-400">
              <Video className="h-6 w-6" />
            </div>
            <h3 className="mt-4 font-display text-base font-semibold text-slate-200">
              {emptyTitle}
            </h3>
            <p className="mt-1.5 max-w-md text-sm text-slate-400">{emptySubtitle}</p>
            {emptyAction && <div className="mt-5">{emptyAction}</div>}
          </div>
        )}

        {/* Active Recording Banner */}
        {isRecording && (
          <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-2 rounded-md bg-rose-600/90 px-2.5 py-1 font-mono text-xs font-medium text-white tabular-nums">
            <Circle className="h-2.5 w-2.5 fill-current" />
            <span>REC {formatTime(recordingSeconds)}</span>
          </div>
        )}

        {/* Transient Action Feedback */}
        {feedbackNotice && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-md border border-slate-700 bg-[#0B0F17]/95 px-3.5 py-1.5 text-xs text-slate-100">
            {feedbackNotice}
          </div>
        )}
      </div>

      {/* Uploaded Video Seek Bar */}
      {showTimeline && isRunning && sourceType === 'upload' && videoDuration > 0 && (
        <div className="flex items-center gap-3 border-t border-slate-800/80 bg-[#0E1420] px-4 py-2.5">
          <span className="font-mono text-xs tabular-nums text-slate-400">
            {formatTime(videoCurrentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={videoDuration}
            step={0.1}
            value={Math.min(videoCurrentTime, videoDuration)}
            onChange={(e) => seekVideo(Number(e.target.value))}
            aria-label="Video playback timeline"
            className="h-1.5 flex-1 cursor-pointer accent-blue-500"
          />
          <span className="font-mono text-xs tabular-nums text-slate-400">
            {formatTime(videoDuration)}
          </span>
          <select
            value={playbackRate}
            onChange={(e) => setPlaybackRate(Number(e.target.value))}
            aria-label="Playback speed"
            className="rounded border border-slate-700 bg-[#121824] px-2 py-1 font-mono text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
          >
            <option value={0.5}>0.5x</option>
            <option value={1}>1.0x</option>
            <option value={1.5}>1.5x</option>
            <option value={2}>2.0x</option>
          </select>
        </div>
      )}

      {/* Action Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!isRunning}
            onClick={isPaused ? resumeProcessing : pauseProcessing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/90 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            <span>{isPaused ? 'Resume' : 'Pause'}</span>
          </button>

          <button
            type="button"
            disabled={!isRunning}
            onClick={restartProcessing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/90 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Restart</span>
          </button>

          <button
            type="button"
            disabled={!isRunning}
            onClick={() => stopProcessing(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/90 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-rose-500/50 hover:text-rose-300 disabled:opacity-40 whitespace-nowrap"
          >
            <Square className="h-3.5 w-3.5" />
            <span>Stop</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!isRunning}
            onClick={handleScreenshot}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/90 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>Screenshot</span>
          </button>

          <button
            type="button"
            disabled={!isRunning}
            onClick={toggleRecording}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 whitespace-nowrap ${
              isRecording
                ? 'border-rose-500 bg-rose-600 text-white hover:bg-rose-500'
                : 'border-slate-700/90 bg-slate-800/60 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Circle className={`h-3 w-3 ${isRecording ? 'fill-current' : 'text-rose-400 fill-rose-400'}`} />
            <span>{isRecording ? 'Stop Recording' : 'Record Video'}</span>
          </button>

          <button
            type="button"
            disabled={frameLogsCount === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/90 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            disabled={!isRunning}
            onClick={handleSaveSnapshot}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/90 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Record</span>
          </button>
        </div>
      </div>

      {/* Subtle footer hint for tripwire interaction */}
      {isRunning && settings.tripwire.enabled && settings.overlay.showTripwire && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/60 bg-[#0D121C] px-4 py-2 text-xs text-slate-400">
          <span>
            Drag endpoints A or B directly on the video canvas to reposition the virtual counting line.
          </span>
          <span className="font-mono tabular-nums text-slate-300">
            Entries: <strong className="text-emerald-400">{entries}</strong> · Exits:{' '}
            <strong className="text-rose-400">{exits}</strong>
          </span>
        </div>
      )}
    </div>
  );
};
