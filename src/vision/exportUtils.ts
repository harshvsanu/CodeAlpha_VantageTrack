import { FrameLogEntry, SessionRecord } from './types';

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Exports frame-level object detection & tracking logs to CSV.
 */
export function exportDetectionLogsCSV(
  logs: FrameLogEntry[],
  prefix = 'vantagetrack_detections'
): boolean {
  if (logs.length === 0) return false;
  const headers = [
    'timestamp',
    'frame_index',
    'track_id',
    'class_name',
    'confidence',
    'bbox_x',
    'bbox_y',
    'bbox_width',
    'bbox_height',
    'speed_px_per_sec',
    'direction_deg',
  ];

  const rows = logs.map((row) =>
    [
      row.timestamp,
      row.frameIndex,
      row.trackId,
      row.className,
      row.confidence.toFixed(4),
      Math.round(row.x),
      Math.round(row.y),
      Math.round(row.width),
      Math.round(row.height),
      row.speedPxPerSec.toFixed(2),
      row.directionDeg.toFixed(1),
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const csvContent = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  triggerDownload(blob, `${prefix}_${stamp}.csv`);
  return true;
}

/**
 * Exports a summary CSV of session statistics and category breakdown.
 */
export function exportSessionSummaryCSV(session: SessionRecord): void {
  const rows: string[] = [
    'metric,value',
    `session_name,${escapeCsvCell(session.name)}`,
    `source_type,${escapeCsvCell(session.sourceType)}`,
    `started_at,${escapeCsvCell(session.startedAt)}`,
    `duration_sec,${session.durationSec.toFixed(1)}`,
    `frames_processed,${session.framesProcessed}`,
    `total_unique_tracks,${session.totalUniqueTracks}`,
    `line_entries,${session.entries}`,
    `line_exits,${session.exits}`,
    `average_fps,${session.avgFps.toFixed(2)}`,
    `model,${escapeCsvCell(session.modelId)}`,
    `tracker,${escapeCsvCell(session.trackerAlgorithm)}`,
    `resolution,${escapeCsvCell(session.resolution)}`,
    '',
    'class_name,unique_objects_tracked',
  ];

  Object.entries(session.classBreakdown)
    .sort((a, b) => b[1] - a[1])
    .forEach(([cls, count]) => {
      rows.push(`${escapeCsvCell(cls)},${count}`);
    });

  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const safeName = session.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  triggerDownload(blob, `session_summary_${safeName}.csv`);
}

/**
 * Captures the current processed canvas frame as a PNG screenshot and triggers download.
 */
export function captureCanvasScreenshot(
  canvas: HTMLCanvasElement | null,
  prefix = 'vantagetrack_capture'
): string | null {
  if (!canvas) return null;
  try {
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    a.href = dataUrl;
    a.download = `${prefix}_${stamp}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return dataUrl;
  } catch {
    return null;
  }
}

/**
 * Captures a lightweight JPEG thumbnail for Detection History cards.
 */
export function captureThumbnailDataUrl(canvas: HTMLCanvasElement | null): string | undefined {
  if (!canvas || canvas.width === 0 || canvas.height === 0) return undefined;
  try {
    const thumb = document.createElement('canvas');
    thumb.width = 320;
    thumb.height = 180;
    const ctx = thumb.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(canvas, 0, 0, thumb.width, thumb.height);
    return thumb.toDataURL('image/jpeg', 0.72);
  } catch {
    return undefined;
  }
}

/**
 * Real processed video recorder using HTMLCanvasElement.captureStream() + MediaRecorder.
 */
export class ProcessedVideoRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private activeMimeType = 'video/webm';

  public start(canvas: HTMLCanvasElement, fps = 30): boolean {
    if (!('MediaRecorder' in window) || !canvas.captureStream) {
      return false;
    }

    const candidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
      'video/mp4',
    ];
    const supported = candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    this.activeMimeType = supported || 'video/webm';
    this.chunks = [];

    const stream = canvas.captureStream(fps);
    this.mediaRecorder = supported
      ? new MediaRecorder(stream, { mimeType: supported, videoBitsPerSecond: 4_500_000 })
      : new MediaRecorder(stream);

    this.mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.chunks.push(ev.data);
      }
    };

    this.mediaRecorder.start(250);
    return true;
  }

  public stopAndDownload(prefix = 'vantagetrack_processed'): Promise<boolean> {
    return new Promise((resolve) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        resolve(false);
        return;
      }

      this.mediaRecorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: this.activeMimeType });
        const ext = this.activeMimeType.includes('mp4') ? 'mp4' : 'webm';
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        triggerDownload(blob, `${prefix}_${stamp}.${ext}`);
        this.chunks = [];
        this.mediaRecorder = null;
        resolve(true);
      };

      this.mediaRecorder.stop();
    });
  }

  public isRecording(): boolean {
    return this.mediaRecorder !== null && this.mediaRecorder.state === 'recording';
  }
}
