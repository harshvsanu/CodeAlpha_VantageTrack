import React from 'react';
import { Camera, Play } from 'lucide-react';
import { SAMPLE_SCENES, useVision } from '../../context/VisionContext';
import { OverlayOptions } from '../../vision/types';
import { DetectionViewport } from '../DetectionViewport';

export const DetectionMonitorView: React.FC = () => {
  const {
    settings,
    updateSettings,
    updateTripwire,
    activeTracks,
    startWebcam,
    startSampleScene,
    setActiveSection,
  } = useVision();

  const toggleOverlay = (key: keyof OverlayOptions) => {
    updateSettings({
      overlay: {
        ...settings.overlay,
        [key]: !settings.overlay[key],
      },
    });
  };

  const applyLinePreset = (preset: 'horizontal' | 'vertical' | 'diagonal') => {
    if (preset === 'horizontal') {
      updateTripwire({ enabled: true, x1: 0.1, y1: 0.56, x2: 0.9, y2: 0.56 });
    } else if (preset === 'vertical') {
      updateTripwire({ enabled: true, x1: 0.5, y1: 0.12, x2: 0.5, y2: 0.88 });
    } else {
      updateTripwire({ enabled: true, x1: 0.16, y1: 0.82, x2: 0.84, y2: 0.22 });
    }
  };

  return (
    <div className="space-y-6">
      {/* Overlay & Counting Line Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800/80 bg-[#121824] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-medium text-slate-400">Overlays:</span>
          {(
            [
              ['showBoxes', 'Boxes'],
              ['showLabels', 'Labels & Conf'],
              ['showTrackIds', 'Track IDs'],
              ['showTrajectories', 'Trajectories'],
              ['showVectors', 'Direction Vectors'],
              ['showTripwire', 'Counting Line'],
            ] as [keyof OverlayOptions, string][]
          ).map(([key, label]) => {
            const active = settings.overlay[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => toggleOverlay(key)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600/20 text-blue-300 ring-1 ring-inset ring-blue-500/40'
                    : 'bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-400">Line Preset:</span>
          <button
            type="button"
            onClick={() => applyLinePreset('horizontal')}
            className="rounded-md border border-slate-700 bg-[#0B0F17] px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap"
          >
            Horizontal
          </button>
          <button
            type="button"
            onClick={() => applyLinePreset('vertical')}
            className="rounded-md border border-slate-700 bg-[#0B0F17] px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap"
          >
            Vertical
          </button>
          <button
            type="button"
            onClick={() => applyLinePreset('diagonal')}
            className="rounded-md border border-slate-700 bg-[#0B0F17] px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap"
          >
            Diagonal
          </button>
        </div>
      </div>

      {/* Full-Width High-Focus Detection Viewport */}
      <DetectionViewport
        showTimeline={true}
        emptyTitle="Detection Monitor Ready"
        emptySubtitle="Start a live camera stream, upload a recorded video, or launch a sample traffic feed to inspect bounding boxes, tracking IDs, and trajectories."
        emptyAction={
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => startWebcam()}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Start Live Webcam</span>
            </button>
            <button
              type="button"
              onClick={() => startSampleScene(SAMPLE_SCENES[0])}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/70 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Urban Intersection Sample</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('upload')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0B0F17] px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              <span>Upload Video File</span>
            </button>
          </div>
        }
      />

      {/* High-Density Active Track Telemetry Grid */}
      <section className="rounded-xl border border-slate-800/80 bg-[#121824] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-100">
              Live Track Inspection Table
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Real-time Kalman state, coordinates, velocity, heading angle, and persistence for every tracked object in the frame.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-400">
            {activeTracks.length} tracked objects
          </span>
        </div>

        {activeTracks.length === 0 ? (
          <div className="mt-5 rounded-lg border border-dashed border-slate-800 py-8 text-center text-xs text-slate-500">
            No objects currently tracked. Start a stream to populate live track telemetry.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="pb-2.5 pr-4 font-medium">Track ID</th>
                  <th className="pb-2.5 pr-4 font-medium">Class</th>
                  <th className="pb-2.5 pr-4 text-right font-medium">Confidence</th>
                  <th className="pb-2.5 pr-4 text-right font-medium">Center (X, Y)</th>
                  <th className="pb-2.5 pr-4 text-right font-medium">Size (W × H)</th>
                  <th className="pb-2.5 pr-4 text-right font-medium">Speed</th>
                  <th className="pb-2.5 pr-4 text-right font-medium">Heading</th>
                  <th className="pb-2.5 text-right font-medium">Dwell</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {activeTracks.map((tr) => {
                  const dwellSec = Math.max(0.1, (tr.lastSeen - tr.firstSeen) / 1000);
                  return (
                    <tr key={tr.trackId} className="hover:bg-slate-800/30">
                      <td className="py-2.5 pr-4 font-mono font-semibold text-slate-100">
                        <span
                          className="mr-2 inline-block h-2 w-2 rounded-xs align-middle"
                          style={{ backgroundColor: tr.color }}
                        />
                        #{tr.trackId}
                      </td>
                      <td className="py-2.5 pr-4 capitalize text-slate-200">{tr.className}</td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-200">
                        {(tr.confidence * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-300">
                        {Math.round(tr.center.x)}, {Math.round(tr.center.y)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-400">
                        {Math.round(tr.bbox.width)} × {Math.round(tr.bbox.height)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-300">
                        {tr.speedPxPerSec.toFixed(0)} px/s
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-400">
                        {Math.round(tr.directionDeg)}°
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {dwellSec.toFixed(1)}s
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
