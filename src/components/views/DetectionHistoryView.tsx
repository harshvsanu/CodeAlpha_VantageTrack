import React, { useMemo, useState } from 'react';
import { Download, Search, Trash2, Video } from 'lucide-react';
import { useVision } from '../../context/VisionContext';
import {
  exportDetectionLogsCSV,
  exportSessionSummaryCSV,
} from '../../vision/exportUtils';
import { SessionRecord } from '../../vision/types';

export const DetectionHistoryView: React.FC = () => {
  const { history, deleteHistoryRecord, clearHistory, setActiveSection } = useVision();
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'webcam' | 'upload' | 'sample'>('all');
  const [selectedSession, setSelectedSession] = useState<SessionRecord | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return history.filter((item) => {
      if (sourceFilter !== 'all' && item.sourceType !== sourceFilter) return false;
      if (!q) return true;
      const inName = item.name.toLowerCase().includes(q);
      const inTracker = item.trackerAlgorithm.toLowerCase().includes(q);
      const inClasses = Object.keys(item.classBreakdown).some((c) =>
        c.toLowerCase().includes(q)
      );
      return inName || inTracker || inClasses;
    });
  }, [history, searchQuery, sourceFilter]);

  const activeDetail =
    selectedSession && history.some((h) => h.id === selectedSession.id)
      ? selectedSession
      : filtered[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800/80 bg-[#121824] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sessions, classes, trackers..."
              className="w-64 rounded-lg border border-slate-700 bg-[#0B0F17] py-1.5 pr-3 pl-9 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#0B0F17] p-1">
            {(['all', 'webcam', 'upload', 'sample'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setSourceFilter(tab)}
                className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  sourceFilter === tab
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab === 'all' ? 'All Sources' : tab}
              </button>
            ))}
          </div>
        </div>

        {history.length > 0 && (
          <button
            type="button"
            onClick={() => {
              clearHistory();
              setSelectedSession(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-400 hover:border-rose-500/50 hover:text-rose-300 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear History</span>
          </button>
        )}
      </div>

      {/* Empty State */}
      {history.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#121824] px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-800 bg-[#0B0F17] text-slate-400">
            <Video className="h-6 w-6" />
          </div>
          <h3 className="mt-4 font-display text-base font-semibold text-slate-200">
            No detection history recorded yet
          </h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
            Processed webcam streams, uploaded videos, and sample camera runs are automatically saved here when you stop or click Save Record.
          </p>
          <div className="mt-5 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveSection('upload')}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              Upload Video
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('live')}
              className="rounded-lg border border-slate-700 bg-[#0B0F17] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              Open Live Detection
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Sessions List Table */}
          <div className="rounded-xl border border-slate-800/80 bg-[#121824] p-5 xl:col-span-7">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Processed Sessions ({filtered.length})
              </h3>
            </div>

            {filtered.length === 0 ? (
              <p className="mt-6 text-center text-xs text-slate-500">
                No records match your current search or filter.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="pb-2.5 pr-3 font-medium">Session</th>
                      <th className="pb-2.5 pr-3 font-medium">Tracker</th>
                      <th className="pb-2.5 pr-3 text-right font-medium">Unique IDs</th>
                      <th className="pb-2.5 pr-3 text-right font-medium">In / Out</th>
                      <th className="pb-2.5 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {filtered.map((rec) => {
                      const isSelected = activeDetail?.id === rec.id;
                      return (
                        <tr
                          key={rec.id}
                          onClick={() => setSelectedSession(rec)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-blue-950/30' : 'hover:bg-slate-800/30'
                          }`}
                        >
                          <td className="py-3 pr-3">
                            <div className="font-medium text-slate-100">{rec.name}</div>
                            <div className="mt-0.5 text-slate-500">
                              <span className="capitalize">{rec.sourceType}</span>
                              <span className="mx-1.5" aria-hidden="true">
                                ·
                              </span>
                              <span>{new Date(rec.startedAt).toLocaleString()}</span>
                            </div>
                          </td>
                          <td className="py-3 pr-3 font-mono uppercase text-slate-300">
                            {rec.trackerAlgorithm}
                          </td>
                          <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-100">
                            {rec.totalUniqueTracks}
                          </td>
                          <td className="py-3 pr-3 text-right font-mono tabular-nums">
                            <span className="text-emerald-400">{rec.entries}</span>
                            <span className="text-slate-600"> / </span>
                            <span className="text-rose-400">{rec.exits}</span>
                          </td>
                          <td
                            className="py-3 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => exportSessionSummaryCSV(rec)}
                                title="Export summary CSV"
                                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteHistoryRecord(rec.id)}
                                title="Delete session record"
                                className="rounded p-1.5 text-slate-400 hover:bg-rose-950/60 hover:text-rose-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Selected Session Details Panel */}
          <div className="rounded-xl border border-slate-800/80 bg-[#121824] p-5 xl:col-span-5">
            {activeDetail ? (
              <div className="space-y-4">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-100">
                    {activeDetail.name}
                  </h3>
                  <div className="mt-1 text-xs text-slate-400">
                    <span className="capitalize">{activeDetail.sourceType}</span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono uppercase">{activeDetail.trackerAlgorithm}</span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono">{activeDetail.resolution}</span>
                  </div>
                </div>

                {activeDetail.thumbnailDataUrl && (
                  <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#070A10]">
                    <img
                      src={activeDetail.thumbnailDataUrl}
                      alt={`Captured frame from ${activeDetail.name}`}
                      referrerPolicy="no-referrer"
                      className="aspect-video w-full object-cover"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-3">
                    <div className="text-slate-400">Duration</div>
                    <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-slate-100">
                      {activeDetail.durationSec.toFixed(1)}s
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-3">
                    <div className="text-slate-400">Avg FPS</div>
                    <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-slate-100">
                      {activeDetail.avgFps.toFixed(1)} FPS
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-3">
                    <div className="text-slate-400">Frames Analyzed</div>
                    <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-slate-100">
                      {activeDetail.framesProcessed.toLocaleString()}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B0F17] p-3">
                    <div className="text-slate-400">Line Crossings</div>
                    <div className="mt-1 font-mono text-sm font-semibold tabular-nums">
                      <span className="text-emerald-400">+{activeDetail.entries}</span>
                      {' / '}
                      <span className="text-rose-400">-{activeDetail.exits}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-medium text-slate-300">Category Breakdown</h4>
                  {Object.keys(activeDetail.classBreakdown).length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">No objects detected.</p>
                  ) : (
                    <div className="mt-2 space-y-1.5">
                      {Object.entries(activeDetail.classBreakdown)
                        .sort((a, b) => b[1] - a[1])
                        .map(([cls, count]) => (
                          <div
                            key={cls}
                            className="flex items-center justify-between text-xs"
                          >
                            <span className="capitalize text-slate-300">{cls}</span>
                            <span className="font-mono tabular-nums text-slate-100">
                              {count} unique
                            </span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => exportSessionSummaryCSV(activeDetail)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Summary CSV</span>
                  </button>
                  {activeDetail.csvLogSample.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        exportDetectionLogsCSV(
                          activeDetail.csvLogSample,
                          `session_${activeDetail.id}`
                        )
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Frame Logs CSV</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Select a session to inspect details.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
