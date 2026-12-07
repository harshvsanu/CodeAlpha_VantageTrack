import React, { useRef, useState } from 'react';
import { FileVideo, Play, Upload } from 'lucide-react';
import { SAMPLE_SCENES, useVision } from '../../context/VisionContext';
import { DetectionViewport } from '../DetectionViewport';

export const VideoUploadView: React.FC = () => {
  const {
    loadUploadedVideo,
    startSampleScene,
    isRunning,
    sourceType,
    sourceName,
    classStats,
    crossingEvents,
    activeSampleId,
  } = useVision();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    await loadUploadedVideo(files[0]);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    await handleFiles(e.dataTransfer.files);
  };

  return (
    <div className="space-y-6">
      {/* Drag-and-Drop Video Uploader */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-center justify-between gap-4 rounded-xl border border-dashed p-5 transition-colors sm:flex-row ${
          isDragging
            ? 'border-blue-500 bg-blue-950/20'
            : 'border-slate-700 bg-[#121824]'
        }`}
      >
        <div className="flex items-center gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#0B0F17] text-blue-400">
            <Upload className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Upload Video for Multi-Object Detection & Tracking
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Drag and drop an MP4, MOV, WebM, or AVI file here, or select a local recording. All frame inference runs locally in your browser.
            </p>
            {isRunning && sourceType === 'upload' && (
              <p className="mt-1 font-mono text-xs text-blue-400">
                Loaded: {sourceName}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/x-msvideo,.mp4,.mov,.avi,.webm,.mkv"
            onChange={(e) => handleFiles(e.target.files)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap"
          >
            <FileVideo className="h-3.5 w-3.5" />
            <span>Select Video File</span>
          </button>
        </div>
      </div>

      {/* Main Split: Detection Viewport + Category & Crossing Logs */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <DetectionViewport
            showTimeline={true}
            emptyTitle="Upload a video or select a sample feed"
            emptySubtitle="Supports continuous frame-by-frame object detection, persistent tracking IDs, seekable playback, annotated video recording, and CSV export."
            emptyAction={
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Browse Video File</span>
                </button>
                <button
                  type="button"
                  onClick={() => startSampleScene(SAMPLE_SCENES[0])}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/70 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Load Sample Traffic Feed</span>
                </button>
              </div>
            }
          />
        </div>

        {/* Right Panel: Quick Sample Feeds + Class Tally + Crossing Log */}
        <div className="flex flex-col gap-6 xl:col-span-4">
          {/* Quick Sample Switcher */}
          <div className="rounded-xl border border-slate-800/80 bg-[#121824] p-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Sample Camera Feeds
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Real neural inference on panning photorealistic scenes.
            </p>
            <div className="mt-3 space-y-2">
              {SAMPLE_SCENES.map((scene) => {
                const isSelected = activeSampleId === scene.id && isRunning;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => startSampleScene(scene)}
                    className={`flex w-full items-center gap-3 rounded-lg border p-2 text-left transition-colors ${
                      isSelected
                        ? 'border-blue-500/70 bg-blue-950/30'
                        : 'border-slate-800 bg-[#0B0F17] hover:border-slate-700'
                    }`}
                  >
                    <img
                      src={scene.imageUrl}
                      alt={scene.title}
                      referrerPolicy="no-referrer"
                      className="h-11 w-16 shrink-0 rounded object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-slate-100">
                        {scene.title}
                      </div>
                      <div className="truncate text-xs text-slate-500">
                        {scene.expectedClasses.slice(0, 4).join(' · ')}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Per-Class Unique Object Tally */}
          <div className="rounded-xl border border-slate-800/80 bg-[#121824] p-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Object Counts by Category
            </h3>
            {classStats.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                Play a video to inspect live per-category unique object counts.
              </p>
            ) : (
              <div className="mt-3 max-h-44 space-y-2 overflow-y-auto pr-1">
                {classStats.map((s) => (
                  <div
                    key={s.className}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="capitalize text-slate-200">{s.className}</span>
                    <span className="font-mono tabular-nums text-slate-300">
                      {s.uniqueCount} unique ({Math.round(s.avgConfidence * 100)}% avg)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Line Crossing Events Log */}
          <div className="flex-1 rounded-xl border border-slate-800/80 bg-[#121824] p-4">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Line Crossing Log
            </h3>
            {crossingEvents.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                Crossings across the virtual counting line will log here in real time.
              </p>
            ) : (
              <div className="mt-3 max-h-52 divide-y divide-slate-800/60 overflow-y-auto pr-1">
                {crossingEvents.slice(0, 20).map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between py-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-slate-200">
                        #{ev.trackId}
                      </span>{' '}
                      <span className="capitalize text-slate-300">{ev.className}</span>
                    </div>
                    <span
                      className={`font-mono font-medium uppercase ${
                        ev.direction === 'entry' ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {ev.direction}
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
