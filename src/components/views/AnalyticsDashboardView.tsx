import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Play, RotateCcw } from 'lucide-react';
import { SAMPLE_SCENES, useVision } from '../../context/VisionContext';

export const AnalyticsDashboardView: React.FC = () => {
  const {
    isRunning,
    sourceName,
    totalUniqueTracks,
    activeTracks,
    entries,
    exits,
    fps,
    inferenceMs,
    framesProcessed,
    classStats,
    perfHistory,
    crossingEvents,
    frameLogsCount,
    exportCurrentCSV,
    resetCounters,
    startSampleScene,
    setActiveSection,
  } = useVision();

  const categoryChartData = classStats.slice(0, 10).map((s) => ({
    name: s.className.charAt(0).toUpperCase() + s.className.slice(1),
    unique: s.uniqueCount,
    active: s.activeCount,
  }));

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Real-Time Detection & Tracking Analytics
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {isRunning
              ? `Live telemetry streaming from ${sourceName} · ${framesProcessed.toLocaleString()} frames processed`
              : 'Metrics reflect the current session buffer. Start a webcam, video upload, or sample feed to stream live telemetry.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isRunning && (
            <button
              type="button"
              onClick={async () => {
                await startSampleScene(SAMPLE_SCENES[0]);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Run Sample Feed</span>
            </button>
          )}
          <button
            type="button"
            disabled={frameLogsCount === 0}
            onClick={exportCurrentCSV}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#121824] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV ({frameLogsCount.toLocaleString()})</span>
          </button>
          <button
            type="button"
            onClick={resetCounters}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#121824] px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Stats</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#121824] p-5">
          <div className="text-xs text-slate-400">Total Unique Objects</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-100">
            {totalUniqueTracks.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {activeTracks.length} active in current frame
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#121824] p-5">
          <div className="text-xs text-slate-400">Processing Throughput</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-100">
            {fps.toFixed(1)} <span className="text-xs font-normal text-slate-500">FPS</span>
          </div>
          <div className="mt-1 font-mono text-xs tabular-nums text-slate-500">
            Inference latency: {inferenceMs.toFixed(1)} ms
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#121824] p-5">
          <div className="text-xs text-slate-400">Virtual Line Entries</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-400">
            {entries.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500">Positive crossing direction</div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#121824] p-5">
          <div className="text-xs text-slate-400">Virtual Line Exits</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-rose-400">
            {exits.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Net occupancy delta: {entries - exits >= 0 ? `+${entries - exits}` : entries - exits}
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Category-Wise Unique Counts Bar Chart */}
        <section className="rounded-xl border border-slate-800/80 bg-[#121824] p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Category-Wise Unique Tracked Objects
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Distinct tracking IDs assigned per detected COCO class.
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {classStats.length} classes
            </span>
          </div>

          <div className="mt-5 h-72 w-full">
            {categoryChartData.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 text-center text-xs text-slate-500">
                <p>No category detections recorded yet.</p>
                <button
                  type="button"
                  onClick={() => setActiveSection('monitor')}
                  className="mt-2 text-blue-400 hover:text-blue-300"
                >
                  Open Detection Monitor
                </button>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryChartData}
                  margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    axisLine={{ stroke: '#1E293B' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B0F17',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F1F5F9',
                    }}
                  />
                  <Bar
                    dataKey="unique"
                    name="Unique IDs"
                    fill="#3B82F6"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                  <Bar
                    dataKey="active"
                    name="Active Now"
                    fill="#10B981"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={42}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Real-Time FPS & Inference Latency Line Chart */}
        <section className="rounded-xl border border-slate-800/80 bg-[#121824] p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Processing FPS & Inference Latency
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Live rolling 40-second frame throughput and neural inference time (ms).
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {perfHistory.length}s window
            </span>
          </div>

          <div className="mt-5 h-72 w-full">
            {perfHistory.length < 2 ? (
              <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-800 text-xs text-slate-500">
                Performance chart populates automatically as frames are processed.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={perfHistory}
                  margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
                >
                  <defs>
                    <linearGradient id="fpsFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis
                    dataKey="timeLabel"
                    tick={{ fill: '#94A3B8', fontSize: 10 }}
                    axisLine={{ stroke: '#1E293B' }}
                    tickLine={false}
                    minTickGap={24}
                  />
                  <YAxis
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B0F17',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F1F5F9',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="fps"
                    name="FPS"
                    stroke="#3B82F6"
                    strokeWidth={2}
                    fill="url(#fpsFill)"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="inferenceMs"
                    name="Inference (ms)"
                    stroke="#F59E0B"
                    strokeWidth={1.75}
                    fill="transparent"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      {/* Bottom Split: Detailed Category Table + Crossing Timeline */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-xl border border-slate-800/80 bg-[#121824] p-5 xl:col-span-7">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Category Performance Breakdown
          </h3>
          {classStats.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              No detections logged in the current session.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="pb-2.5 font-medium">Category</th>
                    <th className="pb-2.5 text-right font-medium">Unique IDs</th>
                    <th className="pb-2.5 text-right font-medium">Active Now</th>
                    <th className="pb-2.5 text-right font-medium">Peak Simultaneous</th>
                    <th className="pb-2.5 text-right font-medium">Avg Confidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {classStats.map((row) => (
                    <tr key={row.className} className="hover:bg-slate-800/30">
                      <td className="py-2.5 font-medium capitalize text-slate-200">
                        {row.className}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-100">
                        {row.uniqueCount}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {row.activeCount}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-400">
                        {row.peakActive}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {(row.avgConfidence * 100).toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-800/80 bg-[#121824] p-5 xl:col-span-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Recent Line Crossing Events
            </h3>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {crossingEvents.length} events
            </span>
          </div>

          {crossingEvents.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              No objects have crossed the configured virtual counting line yet.
            </p>
          ) : (
            <div className="mt-4 max-h-64 divide-y divide-slate-800/60 overflow-y-auto pr-1">
              {crossingEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-slate-200">
                      #{ev.trackId}
                    </span>{' '}
                    <span className="capitalize text-slate-300">{ev.className}</span>
                    <span className="ml-2 font-mono text-slate-500">
                      {Math.round(ev.confidence * 100)}%
                    </span>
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
        </section>
      </div>
    </div>
  );
};
