import React from 'react';
import { Camera, RefreshCw, RotateCcw } from 'lucide-react';
import { SAMPLE_SCENES, useVision } from '../../context/VisionContext';
import { ResolutionPreset, TrackerAlgorithm } from '../../vision/types';
import { DetectionViewport } from '../DetectionViewport';

export const LiveDetectionView: React.FC = () => {
  const {
    settings,
    updateSettings,
    cameras,
    selectedCameraId,
    setSelectedCameraId,
    refreshCameras,
    startWebcam,
    startSampleScene,
    isRunning,
    sourceType,
    activeTracks,
    classStats,
    entries,
    exits,
    resetCounters,
  } = useVision();

  const handleCameraChange = async (deviceId: string) => {
    setSelectedCameraId(deviceId);
    if (isRunning && sourceType === 'webcam') {
      await startWebcam(deviceId);
    }
  };

  return (
    <div className="space-y-6">
      {/* Control Strip */}
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-800/80 bg-[#121824] p-4">
        <div className="flex flex-wrap items-end gap-4">
          {/* Camera Selector */}
          <div>
            <label
              htmlFor="camera-select"
              className="block text-xs font-medium text-slate-400"
            >
              Camera Device
            </label>
            <div className="mt-1.5 flex items-center gap-1.5">
              <select
                id="camera-select"
                value={selectedCameraId}
                onChange={(e) => handleCameraChange(e.target.value)}
                className="w-52 rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {cameras.length === 0 ? (
                  <option value="">Default System Camera</option>
                ) : (
                  cameras.map((cam) => (
                    <option key={cam.deviceId} value={cam.deviceId}>
                      {cam.label}
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                onClick={refreshCameras}
                title="Refresh connected cameras"
                className="rounded-lg border border-slate-700 bg-[#0B0F17] p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Tracker Selector */}
          <div>
            <label
              htmlFor="live-tracker-select"
              className="block text-xs font-medium text-slate-400"
            >
              Tracking Algorithm
            </label>
            <select
              id="live-tracker-select"
              value={settings.trackerAlgorithm}
              onChange={(e) =>
                updateSettings({ trackerAlgorithm: e.target.value as TrackerAlgorithm })
              }
              className="mt-1.5 rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              <option value="bytetrack">ByteTrack (Occlusion Rescue)</option>
              <option value="deepsort">Deep SORT (Appearance + Kalman)</option>
              <option value="sort">SORT (Kalman + IoU)</option>
            </select>
          </div>

          {/* Resolution */}
          <div>
            <label
              htmlFor="live-res-select"
              className="block text-xs font-medium text-slate-400"
            >
              Resolution
            </label>
            <select
              id="live-res-select"
              value={settings.resolution}
              onChange={(e) =>
                updateSettings({ resolution: e.target.value as ResolutionPreset })
              }
              className="mt-1.5 rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              <option value="640x360">640 × 360 (Fast)</option>
              <option value="960x540">960 × 540 (Balanced)</option>
              <option value="1280x720">1280 × 720 (HD)</option>
            </select>
          </div>

          {/* Confidence Slider */}
          <div className="w-44">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="live-conf-range" className="font-medium text-slate-400">
                Confidence
              </label>
              <span className="font-mono tabular-nums text-slate-200">
                {Math.round(settings.confidenceThreshold * 100)}%
              </span>
            </div>
            <input
              id="live-conf-range"
              type="range"
              min={0.15}
              max={0.9}
              step={0.01}
              value={settings.confidenceThreshold}
              onChange={(e) =>
                updateSettings({ confidenceThreshold: Number(e.target.value) })
              }
              className="mt-2.5 h-1.5 w-full cursor-pointer accent-blue-500"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => startWebcam(selectedCameraId)}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap"
        >
          <Camera className="h-3.5 w-3.5" />
          <span>{isRunning && sourceType === 'webcam' ? 'Reconnect Camera' : 'Start Webcam'}</span>
        </button>
      </div>

      {/* Main Split: Live Video Viewport + Active Track Sidebar */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <DetectionViewport
            showTimeline={false}
            emptyTitle="Webcam feed is idle"
            emptySubtitle="Click Start Webcam to stream live camera frames through the neural detector and tracker, or test immediately with the urban traffic sample feed."
            emptyAction={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => startWebcam(selectedCameraId)}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Start Webcam</span>
                </button>
                <button
                  type="button"
                  onClick={() => startSampleScene(SAMPLE_SCENES[0])}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/70 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  <span>Use Sample Traffic Feed</span>
                </button>
              </div>
            }
          />
        </div>

        {/* Live Detections & Counters Panel */}
        <div className="flex flex-col gap-6 xl:col-span-4">
          {/* Line Crossing Summary */}
          <div className="rounded-xl border border-slate-800/80 bg-[#121824] p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Virtual Line Counters
              </h3>
              <button
                type="button"
                onClick={resetCounters}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-3">
                <div className="text-xs text-slate-400">Entries (In)</div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-400">
                  {entries}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-3">
                <div className="text-xs text-slate-400">Exits (Out)</div>
                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-rose-400">
                  {exits}
                </div>
              </div>
            </div>
          </div>

          {/* Live Category Counts */}
          <div className="rounded-xl border border-slate-800/80 bg-[#121824] p-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Detected Categories
            </h3>
            {classStats.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                Category counts appear here once objects are detected in the feed.
              </p>
            ) : (
              <div className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1">
                {classStats.map((stat) => (
                  <div
                    key={stat.className}
                    className="flex items-center justify-between border-b border-slate-800/60 pb-2 text-xs last:border-0 last:pb-0"
                  >
                    <span className="capitalize text-slate-200">{stat.className}</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      <strong className="text-slate-100">{stat.activeCount}</strong> live ·{' '}
                      {stat.uniqueCount} total
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Active Tracked IDs */}
          <div className="flex-1 rounded-xl border border-slate-800/80 bg-[#121824] p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Active Tracking IDs
              </h3>
              <span className="font-mono text-xs tabular-nums text-slate-400">
                {activeTracks.length} in frame
              </span>
            </div>

            {activeTracks.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                No active tracks in current frame.
              </p>
            ) : (
              <div className="mt-3 max-h-64 divide-y divide-slate-800/60 overflow-y-auto pr-1">
                {activeTracks.map((tr) => (
                  <div
                    key={tr.trackId}
                    className="flex items-center justify-between py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="inline-block h-2.5 w-2.5 shrink-0 rounded-xs"
                        style={{ backgroundColor: tr.color }}
                      />
                      <span className="font-mono font-semibold text-slate-200">
                        #{tr.trackId}
                      </span>
                      <span className="truncate capitalize text-slate-300">
                        {tr.className}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-slate-400">
                      {Math.round(tr.confidence * 100)}% · {Math.round(tr.speedPxPerSec)} px/s
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
