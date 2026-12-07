import React from 'react';
import {
  ArrowRight,
  Camera,
  FileVideo,
  Play,
  ScanEye,
} from 'lucide-react';
import { SAMPLE_SCENES, useVision } from '../../context/VisionContext';

export const HomeDashboard: React.FC = () => {
  const {
    setActiveSection,
    startWebcam,
    startSampleScene,
    isRunning,
    sourceName,
    fps,
    activeTracks,
    totalUniqueTracks,
    entries,
    exits,
    modelState,
    computeBackend,
    settings,
    history,
  } = useVision();

  const totalHistoricalTracks = history.reduce((acc, s) => acc + s.totalUniqueTracks, 0);
  const totalHistoricalFrames = history.reduce((acc, s) => acc + s.framesProcessed, 0);

  const launchSample = async (scene: (typeof SAMPLE_SCENES)[number]) => {
    setActiveSection('monitor');
    await startSampleScene(scene);
  };

  return (
    <div className="space-y-8">
      {/* Overview Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-800/80 pb-6 md:flex-row md:items-end">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-100 sm:text-3xl">
            Real-Time Object Detection and Multi-Object Tracking
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Detect multiple objects across live webcams or uploaded video files using GPU-accelerated neural inference with Kalman-filtered SORT, Deep SORT, and ByteTrack identity persistence, trajectory plotting, and virtual line counting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={async () => {
              setActiveSection('live');
              await startWebcam();
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap"
          >
            <Camera className="h-4 w-4" />
            <span>Open Live Webcam</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('upload')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#121824] px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
          >
            <FileVideo className="h-4 w-4" />
            <span>Upload Video</span>
          </button>
        </div>
      </div>

      {/* 4-Column System Metrics Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#121824] p-5">
          <div className="text-xs font-medium text-slate-400">Active Stream FPS</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-100">
            {isRunning ? fps.toFixed(1) : '0.0'}
            <span className="ml-1.5 text-xs font-normal text-slate-500">FPS</span>
          </div>
          <div className="mt-2 text-xs text-slate-400">
            {modelState === 'ready'
              ? `TF.js ${computeBackend.toUpperCase()} backend ready`
              : modelState === 'loading'
              ? 'Loading neural weights...'
              : 'Model load attention needed'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#121824] p-5">
          <div className="text-xs font-medium text-slate-400">Tracked Objects (Session)</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-100">
            {totalUniqueTracks.toLocaleString()}
            <span className="ml-1.5 text-xs font-normal text-slate-500">
              unique ({activeTracks.length} live)
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-400">
            Active algorithm:{' '}
            <span className="text-slate-200">
              {settings.trackerAlgorithm === 'deepsort'
                ? 'Deep SORT'
                : settings.trackerAlgorithm === 'bytetrack'
                ? 'ByteTrack'
                : 'SORT'}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#121824] p-5">
          <div className="text-xs font-medium text-slate-400">Virtual Line Crossings</div>
          <div className="mt-2 flex items-baseline gap-3 font-mono text-2xl font-semibold tabular-nums">
            <span className="text-emerald-400">+{entries}</span>
            <span className="text-sm font-normal text-slate-600">/</span>
            <span className="text-rose-400">-{exits}</span>
          </div>
          <div className="mt-2 text-xs text-slate-400">
            Entries vs. Exits across {settings.tripwire.label}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#121824] p-5">
          <div className="text-xs font-medium text-slate-400">Recorded History</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-100">
            {history.length}
            <span className="ml-1.5 text-xs font-normal text-slate-500">sessions</span>
          </div>
          <div className="mt-2 font-mono text-xs tabular-nums text-slate-400">
            {totalHistoricalTracks.toLocaleString()} tracks · {totalHistoricalFrames.toLocaleString()} frames
          </div>
        </div>
      </div>

      {/* Active Feed Shortcut Banner if Running */}
      {isRunning && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-blue-500/30 bg-blue-950/20 px-5 py-4">
          <div>
            <div className="text-sm font-medium text-slate-100">
              Active processing feed: {sourceName}
            </div>
            <div className="mt-0.5 font-mono text-xs tabular-nums text-slate-400">
              {fps.toFixed(1)} FPS · {activeTracks.length} active objects · {totalUniqueTracks} unique IDs assigned
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveSection('monitor')}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500 whitespace-nowrap"
          >
            <ScanEye className="h-3.5 w-3.5" />
            <span>Open Detection Monitor</span>
          </button>
        </div>
      )}

      {/* Instant Test Camera Feeds (Real Neural Inference on Photorealistic PTZ Streams) */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-100">
              Test Camera Feeds
            </h3>
            <p className="mt-1 text-sm text-slate-400">
              Launch a live panning camera feed to evaluate real neural detection, Kalman tracking IDs, trajectories, and virtual line counting immediately without hardware setup.
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-3">
          {SAMPLE_SCENES.map((scene) => (
            <div
              key={scene.id}
              className="group flex flex-col overflow-hidden rounded-xl border border-slate-800/80 bg-[#121824] transition-colors hover:border-slate-700"
            >
              <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
                <img
                  src={scene.imageUrl}
                  alt={scene.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0F17]/80 via-transparent to-transparent" />
              </div>

              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <h4 className="font-display text-sm font-semibold text-slate-100">
                    {scene.title}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    {scene.subtitle}
                  </p>
                  <div className="mt-2.5 text-xs text-slate-500">
                    {scene.expectedClasses.join(' · ')}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => launchSample(scene)}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/70 px-3.5 py-2 text-xs font-medium text-slate-100 transition-colors hover:border-blue-500/60 hover:bg-blue-600 hover:text-white"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Run Real-Time Detection</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Pipeline & Tracking Architecture Overview + Recent History */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-xl border border-slate-800/80 bg-[#121824] p-5 xl:col-span-5">
          <h3 className="font-display text-base font-semibold text-slate-100">
            Supported Tracking Algorithms
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Switch trackers live in Settings or Live Detection without restarting your stream.
          </p>

          <div className="mt-4 divide-y divide-slate-800/80">
            <div className="py-3 first:pt-0">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-100">ByteTrack</span>
                <span className="font-mono text-xs text-slate-400">Two-Stage Kalman</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Associates high-confidence detections first, then rescues occluded tracks using low-confidence detections to minimize ID drops.
              </p>
            </div>

            <div className="py-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-100">Deep SORT</span>
                <span className="font-mono text-xs text-slate-400">Motion + Appearance</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Combines 7-state Kalman IoU prediction with spatial color appearance cosine distance and an age matching cascade for re-identification.
              </p>
            </div>

            <div className="py-3 last:pb-0">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate-100">SORT</span>
                <span className="font-mono text-xs text-slate-400">Kalman + Hungarian</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Ultra-low-latency linear Kalman filter motion prediction paired with exact Hungarian IoU bipartite matching.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-800/80 bg-[#121824] p-5 xl:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-100">
                Recent Detection Sessions
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Automatically recorded whenever you save or stop a processing session.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection('history')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
            >
              <span>View all</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {history.length === 0 ? (
            <div className="mt-6 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 py-10 text-center">
              <p className="text-sm text-slate-400">No completed sessions recorded yet.</p>
              <p className="mt-1 text-xs text-slate-500">
                Run a webcam, uploaded video, or sample feed and click Save Record or Stop.
              </p>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="pb-2.5 font-medium">Source</th>
                    <th className="pb-2.5 font-medium">Tracker</th>
                    <th className="pb-2.5 text-right font-medium">Unique IDs</th>
                    <th className="pb-2.5 text-right font-medium">In / Out</th>
                    <th className="pb-2.5 text-right font-medium">Avg FPS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {history.slice(0, 5).map((item) => (
                    <tr key={item.id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-200">{item.name}</div>
                        <div className="text-slate-500">
                          {new Date(item.startedAt).toLocaleString()}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono uppercase text-slate-300">
                        {item.trackerAlgorithm}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-200">
                        {item.totalUniqueTracks}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-300">
                        <span className="text-emerald-400">{item.entries}</span>
                        {' / '}
                        <span className="text-rose-400">{item.exits}</span>
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {item.avgFps.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
