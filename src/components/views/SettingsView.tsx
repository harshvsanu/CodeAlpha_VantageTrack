import React, { useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
import { useVision } from '../../context/VisionContext';
import {
  COMMON_COCO_CLASSES,
  DetectorModelId,
  PythonModelId,
  ResolutionPreset,
  TrackerAlgorithm,
} from '../../vision/types';

export const SettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    updateTripwire,
    resetSettings,
    computeBackend,
    modelState,
  } = useVision();

  const [copiedCmd, setCopiedCmd] = useState(false);

  const toggleClassFilter = (cls: string) => {
    const exists = settings.selectedClasses.includes(cls);
    const next = exists
      ? settings.selectedClasses.filter((c) => c !== cls)
      : [...settings.selectedClasses, cls];
    updateSettings({ selectedClasses: next });
  };

  const pythonRunCommand = `pip install -r requirements.txt && python python_vision/app.py --model ${settings.pythonModelId} --tracker ${settings.trackerAlgorithm} --conf ${settings.confidenceThreshold.toFixed(2)} --device ${settings.pythonDevice}`;

  const handleCopyCmd = () => {
    navigator.clipboard?.writeText(pythonRunCommand);
    setCopiedCmd(true);
    window.setTimeout(() => setCopiedCmd(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Detection, Tracking & Pipeline Settings
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Changes apply immediately to active streams and persist locally across sessions.
          </p>
        </div>

        <button
          type="button"
          onClick={resetSettings}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#121824] px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset Defaults</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Section 1: Neural Detection Engine */}
        <section className="rounded-xl border border-slate-800/80 bg-[#121824] p-5 space-y-5">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Real-Time Detection Engine
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Active browser runtime: TensorFlow.js ({computeBackend.toUpperCase()}) · Status:{' '}
              <span className="capitalize text-slate-200">{modelState}</span>
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="settings-model" className="block text-xs font-medium text-slate-300">
                In-Browser Neural Model
              </label>
              <select
                id="settings-model"
                value={settings.modelId}
                onChange={(e) =>
                  updateSettings({ modelId: e.target.value as DetectorModelId })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="lite_mobilenet_v2">
                  SSD Lite MobileNetV2 — Fastest Real-Time FPS
                </option>
                <option value="mobilenet_v2">
                  SSD MobileNetV2 — Higher Localization Accuracy
                </option>
              </select>
            </div>

            <div>
              <label htmlFor="settings-res" className="block text-xs font-medium text-slate-300">
                Processing Resolution
              </label>
              <select
                id="settings-res"
                value={settings.resolution}
                onChange={(e) =>
                  updateSettings({ resolution: e.target.value as ResolutionPreset })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="640x360">640 × 360 (Low Latency / CPU Friendly)</option>
                <option value="960x540">960 × 540 (Balanced Real-Time)</option>
                <option value="1280x720">1280 × 720 (HD Detail)</option>
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="settings-conf" className="font-medium text-slate-300">
                  Detection Confidence Threshold
                </label>
                <span className="font-mono tabular-nums text-slate-200">
                  {Math.round(settings.confidenceThreshold * 100)}%
                </span>
              </div>
              <input
                id="settings-conf"
                type="range"
                min={0.15}
                max={0.9}
                step={0.01}
                value={settings.confidenceThreshold}
                onChange={(e) =>
                  updateSettings({ confidenceThreshold: Number(e.target.value) })
                }
                className="mt-2 h-1.5 w-full cursor-pointer accent-blue-500"
              />
              <p className="mt-1 text-xs text-slate-500">
                Higher values filter uncertain predictions; lower values improve recall on distant objects.
              </p>
            </div>
          </div>
        </section>

        {/* Section 2: Multi-Object Tracking Parameters */}
        <section className="rounded-xl border border-slate-800/80 bg-[#121824] p-5 space-y-5">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Tracking Algorithm & Occlusion Handling
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Tune Kalman filter persistence, IoU matching gates, and trajectory trail length.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="settings-tracker" className="block text-xs font-medium text-slate-300">
                Active Tracking Algorithm
              </label>
              <select
                id="settings-tracker"
                value={settings.trackerAlgorithm}
                onChange={(e) =>
                  updateSettings({ trackerAlgorithm: e.target.value as TrackerAlgorithm })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="bytetrack">ByteTrack (Two-Stage High + Low Score Association)</option>
                <option value="deepsort">Deep SORT (Kalman Motion + Visual Appearance Cascade)</option>
                <option value="sort">SORT (Kalman Filter + Hungarian IoU Matching)</option>
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="settings-iou" className="font-medium text-slate-300">
                    Min IoU Gate
                  </label>
                  <span className="font-mono tabular-nums text-slate-200">
                    {settings.iouThreshold.toFixed(2)}
                  </span>
                </div>
                <input
                  id="settings-iou"
                  type="range"
                  min={0.05}
                  max={0.65}
                  step={0.05}
                  value={settings.iouThreshold}
                  onChange={(e) => updateSettings({ iouThreshold: Number(e.target.value) })}
                  className="mt-2 h-1.5 w-full cursor-pointer accent-blue-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="settings-maxage" className="font-medium text-slate-300">
                    Occlusion Memory (Frames)
                  </label>
                  <span className="font-mono tabular-nums text-slate-200">
                    {settings.maxAge}
                  </span>
                </div>
                <input
                  id="settings-maxage"
                  type="range"
                  min={5}
                  max={90}
                  step={1}
                  value={settings.maxAge}
                  onChange={(e) => updateSettings({ maxAge: Number(e.target.value) })}
                  className="mt-2 h-1.5 w-full cursor-pointer accent-blue-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="settings-minhits" className="font-medium text-slate-300">
                    Min Confirmation Hits
                  </label>
                  <span className="font-mono tabular-nums text-slate-200">
                    {settings.minHits}
                  </span>
                </div>
                <input
                  id="settings-minhits"
                  type="range"
                  min={1}
                  max={6}
                  step={1}
                  value={settings.minHits}
                  onChange={(e) => updateSettings({ minHits: Number(e.target.value) })}
                  className="mt-2 h-1.5 w-full cursor-pointer accent-blue-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="settings-trail" className="font-medium text-slate-300">
                    Trajectory Trail Length
                  </label>
                  <span className="font-mono tabular-nums text-slate-200">
                    {settings.trailLength} pts
                  </span>
                </div>
                <input
                  id="settings-trail"
                  type="range"
                  min={8}
                  max={90}
                  step={2}
                  value={settings.trailLength}
                  onChange={(e) => updateSettings({ trailLength: Number(e.target.value) })}
                  className="mt-2 h-1.5 w-full cursor-pointer accent-blue-500"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Virtual Counting Line & Class Filter */}
        <section className="rounded-xl border border-slate-800/80 bg-[#121824] p-5 space-y-5">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Virtual Counting Line & Class Filters
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Filter specific object categories or leave all unchecked to detect all 80 COCO classes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={settings.tripwire.enabled}
                onChange={(e) => updateTripwire({ enabled: e.target.checked })}
                className="h-4 w-4 rounded border-slate-700 bg-[#0B0F17] accent-blue-600"
              />
              <span>Enable Virtual Counting Line</span>
            </label>

            <input
              type="text"
              value={settings.tripwire.label}
              onChange={(e) => updateTripwire({ label: e.target.value })}
              aria-label="Virtual line label"
              className="flex-1 min-w-[160px] rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-1.5 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">
                Target Classes ({settings.selectedClasses.length === 0 ? 'All 80 COCO' : `${settings.selectedClasses.length} selected`})
              </span>
              {settings.selectedClasses.length > 0 && (
                <button
                  type="button"
                  onClick={() => updateSettings({ selectedClasses: [] })}
                  className="text-xs text-blue-400 hover:text-blue-300"
                >
                  Detect All Classes
                </button>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {COMMON_COCO_CLASSES.map((cls) => {
                const selected = settings.selectedClasses.includes(cls);
                return (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => toggleClassFilter(cls)}
                    className={`rounded-md px-2.5 py-1 text-xs capitalize transition-colors ${
                      selected
                        ? 'bg-blue-600 text-white'
                        : 'bg-[#0B0F17] text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {cls}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 4: Python OpenCV / YOLO11 / Deep SORT Deployment Config */}
        <section className="rounded-xl border border-slate-800/80 bg-[#121824] p-5 space-y-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Python OpenCV / YOLO Server Configuration
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Configure CLI launch parameters for the bundled Python OpenCV + Ultralytics YOLOv8/YOLO11 + Faster R-CNN server in <code className="font-mono text-slate-300">python_vision/</code>.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="py-model" className="block text-xs font-medium text-slate-300">
                PyTorch / Ultralytics Model
              </label>
              <select
                id="py-model"
                value={settings.pythonModelId}
                onChange={(e) =>
                  updateSettings({ pythonModelId: e.target.value as PythonModelId })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="yolo11n">YOLO11n (Nano — Real-Time Edge)</option>
                <option value="yolo11s">YOLO11s (Small — Balanced)</option>
                <option value="yolo11m">YOLO11m (Medium — High Accuracy)</option>
                <option value="yolov8n">YOLOv8n (Nano)</option>
                <option value="yolov8s">YOLOv8s (Small)</option>
                <option value="yolov8m">YOLOv8m (Medium)</option>
                <option value="faster_rcnn_resnet50">Faster R-CNN ResNet50 FPN v2</option>
              </select>
            </div>

            <div>
              <label htmlFor="py-device" className="block text-xs font-medium text-slate-300">
                Acceleration Device
              </label>
              <select
                id="py-device"
                value={settings.pythonDevice}
                onChange={(e) =>
                  updateSettings({
                    pythonDevice: e.target.value as 'auto' | 'cuda' | 'cpu',
                  })
                }
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="auto">Auto (CUDA GPU with CPU Fallback)</option>
                <option value="cuda">CUDA GPU Forced</option>
                <option value="cpu">CPU Only</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Generated Python Launch Command</span>
              <button
                type="button"
                onClick={handleCopyCmd}
                className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300"
              >
                {copiedCmd ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedCmd ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="mt-1.5 overflow-x-auto rounded-lg border border-slate-800 bg-[#0B0F17] p-3 font-mono text-xs text-slate-300">
              {pythonRunCommand}
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
};
