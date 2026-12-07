import { OverlayOptions, TrackedObject, TripwireLine } from './types';

export interface RenderParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  tracks: TrackedObject[];
  overlay: OverlayOptions;
  tripwire: TripwireLine;
  entries: number;
  exits: number;
  fps: number;
  activeHandle: 'start' | 'end' | null;
}

/**
 * Renders crisp, high-legibility bounding boxes, class labels, confidence scores,
 * unique tracking IDs, trajectories, motion vectors, and interactive virtual counting lines.
 */
export function renderVisionOverlay({
  ctx,
  width,
  height,
  tracks,
  overlay,
  tripwire,
  entries,
  exits,
  fps,
  activeHandle,
}: RenderParams): void {
  ctx.save();

  // 1. Virtual Counting Line (Tripwire)
  if (overlay.showTripwire && tripwire.enabled) {
    drawTripwire(ctx, tripwire, width, height, entries, exits, activeHandle);
  }

  // 2. Movement Trajectories (drawn behind bounding boxes)
  if (overlay.showTrajectories) {
    for (const track of tracks) {
      if (track.trajectory.length < 2) continue;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const pts = track.trajectory;
      for (let i = 1; i < pts.length; i++) {
        const progress = i / pts.length;
        ctx.strokeStyle = track.color;
        ctx.globalAlpha = 0.18 + progress * 0.72;
        ctx.lineWidth = 1.5 + progress * 2.2;
        ctx.beginPath();
        ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
        ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 3. Bounding Boxes, Motion Vectors, and Labels
  for (const track of tracks) {
    const { x, y, width: bw, height: bh } = track.bbox;
    const isCoasting = track.timeSinceUpdate > 0;

    if (overlay.showBoxes) {
      ctx.save();
      ctx.strokeStyle = track.color;
      ctx.lineWidth = isCoasting ? 1.5 : 2;
      if (isCoasting) {
        ctx.setLineDash([5, 4]);
        ctx.globalAlpha = 0.65;
      }
      ctx.strokeRect(x, y, bw, bh);

      // Subtle crisp corner accents for tracking lock clarity
      if (!isCoasting) {
        const cornerLen = Math.min(14, Math.max(6, Math.min(bw, bh) * 0.2));
        ctx.lineWidth = 3;
        ctx.beginPath();
        // Top-left
        ctx.moveTo(x, y + cornerLen);
        ctx.lineTo(x, y);
        ctx.lineTo(x + cornerLen, y);
        // Top-right
        ctx.moveTo(x + bw - cornerLen, y);
        ctx.lineTo(x + bw, y);
        ctx.lineTo(x + bw, y + cornerLen);
        // Bottom-left
        ctx.moveTo(x, y + bh - cornerLen);
        ctx.lineTo(x, y + bh);
        ctx.lineTo(x + cornerLen, y + bh);
        // Bottom-right
        ctx.moveTo(x + bw - cornerLen, y + bh);
        ctx.lineTo(x + bw, y + bh);
        ctx.lineTo(x + bw, y + bh - cornerLen);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Center point & directional velocity vector
    if (overlay.showVectors) {
      ctx.save();
      ctx.fillStyle = track.color;
      ctx.beginPath();
      ctx.arc(track.center.x, track.center.y, 3.2, 0, Math.PI * 2);
      ctx.fill();

      const speed = Math.hypot(track.velocity.vx, track.velocity.vy);
      if (speed > 0.6) {
        const scale = Math.min(34, Math.max(12, speed * 5.5));
        const rad = (track.directionDeg * Math.PI) / 180;
        const ex = track.center.x + Math.cos(rad) * scale;
        const ey = track.center.y + Math.sin(rad) * scale;

        ctx.strokeStyle = track.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(track.center.x, track.center.y);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Arrowhead
        const headLen = 6;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(
          ex - headLen * Math.cos(rad - Math.PI / 6),
          ey - headLen * Math.sin(rad - Math.PI / 6)
        );
        ctx.lineTo(
          ex - headLen * Math.cos(rad + Math.PI / 6),
          ey - headLen * Math.sin(rad + Math.PI / 6)
        );
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Label tag (#ID + Class + Confidence %)
    if (overlay.showLabels || overlay.showTrackIds) {
      ctx.save();
      const idPart = overlay.showTrackIds ? `#${track.trackId}` : '';
      const clsPart = overlay.showLabels
        ? `${track.className} ${Math.round(track.confidence * 100)}%`
        : '';
      const text = [idPart, clsPart].filter(Boolean).join(' ');

      ctx.font = '600 12px "JetBrains Mono", monospace';
      const metrics = ctx.measureText(text);
      const padX = 7;
      const boxH = 21;
      const boxW = metrics.width + padX * 2;
      const labelX = Math.max(2, Math.min(width - boxW - 2, x));
      const labelY = y - boxH - 2 >= 2 ? y - boxH - 2 : y + 2;

      // Measured dark scrim with crisp colored indicator bar on top edge
      ctx.fillStyle = 'rgba(11, 15, 23, 0.86)';
      ctx.fillRect(labelX, labelY, boxW, boxH);

      ctx.fillStyle = track.color;
      ctx.fillRect(labelX, labelY, boxW, 2);

      ctx.fillStyle = '#F8FAFC';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, labelX + padX, labelY + boxH / 2 + 1);
      ctx.restore();
    }
  }

  // 4. Compact in-canvas recording-safe HUD corner readout (so recorded MP4/WebM & screenshots include FPS/Counts)
  ctx.save();
  const hudText = `${fps.toFixed(1)} FPS  |  Objects: ${tracks.length}  |  In: ${entries}  Out: ${exits}`;
  ctx.font = '500 12px "JetBrains Mono", monospace';
  const hudW = ctx.measureText(hudText).width + 20;
  ctx.fillStyle = 'rgba(11, 15, 23, 0.78)';
  ctx.fillRect(12, 12, hudW, 26);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(12, 12, hudW, 26);
  ctx.fillStyle = '#E2E8F0';
  ctx.textBaseline = 'middle';
  ctx.fillText(hudText, 22, 25);
  ctx.restore();

  ctx.restore();
}

function drawTripwire(
  ctx: CanvasRenderingContext2D,
  line: TripwireLine,
  width: number,
  height: number,
  entries: number,
  exits: number,
  activeHandle: 'start' | 'end' | null
): void {
  const ax = line.x1 * width;
  const ay = line.y1 * height;
  const bx = line.x2 * width;
  const by = line.y2 * height;

  ctx.save();

  // Outer contrast stroke for legibility on bright video backgrounds
  ctx.strokeStyle = 'rgba(11, 15, 23, 0.75)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();

  // Main tripwire line
  ctx.strokeStyle = '#3B82F6';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();
  ctx.setLineDash([]);

  // Midpoint normal arrows indicating Entry (+normal) and Exit (-normal)
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.max(1, Math.hypot(dx, dy));
  // Positive cross product normal = (-dy/len, dx/len)
  const nx = -dy / len;
  const ny = dx / len;

  // Entry direction indicator
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(mx, my);
  ctx.lineTo(mx + nx * 18, my + ny * 18);
  ctx.stroke();

  // Exit direction indicator
  ctx.strokeStyle = '#F43F5E';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(mx, my);
  ctx.lineTo(mx - nx * 18, my - ny * 18);
  ctx.stroke();

  // Midpoint label with real counts
  const label = `${line.label}  IN ${entries} / OUT ${exits}`;
  ctx.font = '600 11px "JetBrains Mono", monospace';
  const tw = ctx.measureText(label).width + 14;
  ctx.fillStyle = 'rgba(11, 15, 23, 0.85)';
  ctx.fillRect(mx - tw / 2, my - 26, tw, 20);
  ctx.strokeStyle = 'rgba(59, 130, 246, 0.7)';
  ctx.lineWidth = 1;
  ctx.strokeRect(mx - tw / 2, my - 26, tw, 20);
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, mx, my - 16);

  // Draggable endpoints A & B
  const drawHandle = (px: number, py: number, tag: string, isActive: boolean) => {
    ctx.beginPath();
    ctx.arc(px, py, isActive ? 9 : 7, 0, Math.PI * 2);
    ctx.fillStyle = isActive ? '#60A5FA' : '#2563EB';
    ctx.fill();
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, px, py + 0.5);
  };

  drawHandle(ax, ay, 'A', activeHandle === 'start');
  drawHandle(bx, by, 'B', activeHandle === 'end');

  ctx.restore();
}
