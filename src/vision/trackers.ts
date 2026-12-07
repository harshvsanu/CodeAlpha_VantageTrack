import {
  blendDescriptors,
  cosineDistance,
  extractAppearanceDescriptor,
} from './appearance';
import { linearSumAssignment } from './hungarian';
import { KalmanBoxFilter } from './kalman';
import {
  BoundingBox,
  RawDetection,
  TrackedObject,
  TrackerAlgorithm,
  TrajectoryPoint,
} from './types';

const TRACK_PALETTE = [
  '#38BDF8', // sky
  '#34D399', // emerald
  '#FBBF24', // amber
  '#FB7185', // rose
  '#A78BFA', // violet
  '#2DD4BF', // teal
  '#60A5FA', // blue
  '#F97316', // orange
  '#E879F9', // fuchsia
  '#84CC16', // lime
];

interface InternalTrack {
  id: number;
  kalman: KalmanBoxFilter;
  className: string;
  confidence: number;
  age: number;
  hits: number;
  timeSinceUpdate: number;
  trajectory: TrajectoryPoint[];
  appearance: Float32Array | null;
  color: string;
  firstSeen: number;
  lastSeen: number;
  prevCenter: { x: number; y: number };
  prevTime: number;
  speedPxPerSec: number;
  directionDeg: number;
}

export interface TrackerConfig {
  algorithm: TrackerAlgorithm;
  confidenceThreshold: number;
  iouThreshold: number;
  maxAge: number;
  minHits: number;
  trailLength: number;
}

export function computeIoU(a: BoundingBox, b: BoundingBox): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const interW = Math.max(0, x2 - x1);
  const interH = Math.max(0, y2 - y1);
  const interArea = interW * interH;
  if (interArea <= 0) return 0;
  const areaA = Math.max(1, a.width * a.height);
  const areaB = Math.max(1, b.width * b.height);
  return interArea / (areaA + areaB - interArea);
}

/**
 * Multi-Object Tracker supporting three genuine algorithms:
 * - SORT: Linear Kalman Filter + IoU Hungarian Assignment
 * - Deep SORT: Kalman Filter + Visual Appearance Descriptor (Cosine Distance) + Matching Cascade
 * - ByteTrack: Two-stage Kalman Association (High-confidence + Low-confidence occlusion rescue)
 */
export class MultiObjectTracker {
  private tracks: InternalTrack[] = [];
  private nextTrackId = 1;
  private uniqueIdsByClass: Map<string, Set<number>> = new Map();
  private allUniqueIds: Set<number> = new Set();
  private classConfidenceSums: Map<string, { sum: number; count: number }> = new Map();
  private classPeakActive: Map<string, number> = new Map();

  public reset(): void {
    this.tracks = [];
    this.nextTrackId = 1;
    this.uniqueIdsByClass.clear();
    this.allUniqueIds.clear();
    this.classConfidenceSums.clear();
    this.classPeakActive.clear();
  }

  public getTotalUniqueCount(): number {
    return this.allUniqueIds.size;
  }

  public getUniqueCountsByClass(): Record<string, number> {
    const out: Record<string, number> = {};
    this.uniqueIdsByClass.forEach((set, cls) => {
      out[cls] = set.size;
    });
    return out;
  }

  public getClassStats(activeTracks: TrackedObject[]) {
    const activeByClass = new Map<string, number>();
    for (const t of activeTracks) {
      activeByClass.set(t.className, (activeByClass.get(t.className) ?? 0) + 1);
    }
    activeByClass.forEach((cnt, cls) => {
      const prevPeak = this.classPeakActive.get(cls) ?? 0;
      if (cnt > prevPeak) this.classPeakActive.set(cls, cnt);
    });

    const classes = new Set<string>([
      ...this.uniqueIdsByClass.keys(),
      ...activeByClass.keys(),
    ]);

    return Array.from(classes)
      .map((className) => {
        const confStat = this.classConfidenceSums.get(className);
        return {
          className,
          uniqueCount: this.uniqueIdsByClass.get(className)?.size ?? 0,
          activeCount: activeByClass.get(className) ?? 0,
          avgConfidence:
            confStat && confStat.count > 0 ? confStat.sum / confStat.count : 0,
          peakActive: this.classPeakActive.get(className) ?? 0,
        };
      })
      .sort((a, b) => b.uniqueCount - a.uniqueCount || b.activeCount - a.activeCount);
  }

  public update(
    detections: RawDetection[],
    config: TrackerConfig,
    sourceCanvas: HTMLCanvasElement | null,
    nowMs: number
  ): TrackedObject[] {
    // Step 1: Predict new locations for all existing Kalman tracks
    const predictedBoxes: BoundingBox[] = this.tracks.map((track) => {
      track.age += 1;
      track.timeSinceUpdate += 1;
      return track.kalman.predict();
    });

    if (config.algorithm === 'bytetrack') {
      this.associateByteTrack(detections, predictedBoxes, config, nowMs);
    } else if (config.algorithm === 'deepsort') {
      this.associateDeepSort(detections, predictedBoxes, config, sourceCanvas, nowMs);
    } else {
      this.associateSort(detections, predictedBoxes, config, nowMs);
    }

    // Remove dead tracks that exceeded maxAge occlusion window
    this.tracks = this.tracks.filter((t) => t.timeSinceUpdate <= config.maxAge);

    // Build public output for confirmed (or freshly active) tracks
    const confirmedTracks: TrackedObject[] = [];
    for (const track of this.tracks) {
      const isConfirmed = track.hits >= config.minHits || config.minHits <= 1;
      // Show active tracks or briefly occluded tracks (coasting smoothly up to 6 frames)
      if (!isConfirmed) continue;
      if (track.timeSinceUpdate > Math.min(6, config.maxAge)) continue;

      // Record unique confirmed IDs for analytics
      if (!this.allUniqueIds.has(track.id)) {
        this.allUniqueIds.add(track.id);
      }
      if (!this.uniqueIdsByClass.has(track.className)) {
        this.uniqueIdsByClass.set(track.className, new Set());
      }
      this.uniqueIdsByClass.get(track.className)!.add(track.id);

      const bbox = track.kalman.getBbox();
      const center = {
        x: bbox.x + bbox.width / 2,
        y: bbox.y + bbox.height / 2,
      };
      const vel = track.kalman.getVelocity();

      confirmedTracks.push({
        trackId: track.id,
        className: track.className,
        confidence: track.confidence,
        bbox,
        center,
        velocity: vel,
        speedPxPerSec: track.speedPxPerSec,
        directionDeg: track.directionDeg,
        trajectory: track.trajectory,
        age: track.age,
        hits: track.hits,
        timeSinceUpdate: track.timeSinceUpdate,
        color: track.color,
        firstSeen: track.firstSeen,
        lastSeen: track.lastSeen,
        confirmed: isConfirmed,
      });
    }

    return confirmedTracks;
  }

  /**
   * Standard SORT: High-confidence detections matched with IoU + Hungarian algorithm
   */
  private associateSort(
    detections: RawDetection[],
    predictedBoxes: BoundingBox[],
    config: TrackerConfig,
    nowMs: number
  ): void {
    const validDets = detections.filter((d) => d.confidence >= config.confidenceThreshold);
    const matchedTrackIdx = new Set<number>();
    const matchedDetIdx = new Set<number>();

    if (this.tracks.length > 0 && validDets.length > 0) {
      const costMatrix: number[][] = this.tracks.map((track, ti) =>
        validDets.map((det) => {
          const iou = computeIoU(predictedBoxes[ti], det.bbox);
          const classPenalty = track.className === det.className ? 0 : 0.35;
          return 1 - iou + classPenalty;
        })
      );

      const pairs = linearSumAssignment(costMatrix);
      for (const [ti, di] of pairs) {
        const iou = computeIoU(predictedBoxes[ti], validDets[di].bbox);
        if (iou >= config.iouThreshold) {
          this.updateTrackWithDetection(
            this.tracks[ti],
            validDets[di],
            null,
            config.trailLength,
            nowMs
          );
          matchedTrackIdx.add(ti);
          matchedDetIdx.add(di);
        }
      }
    }

    for (let di = 0; di < validDets.length; di++) {
      if (!matchedDetIdx.has(di)) {
        this.createTrack(validDets[di], null, nowMs);
      }
    }
  }

  /**
   * Deep SORT: Combines Kalman IoU motion cost + appearance cosine distance + age cascade
   */
  private associateDeepSort(
    detections: RawDetection[],
    predictedBoxes: BoundingBox[],
    config: TrackerConfig,
    sourceCanvas: HTMLCanvasElement | null,
    nowMs: number
  ): void {
    const validDets = detections.filter((d) => d.confidence >= config.confidenceThreshold);
    const detEmbeddings = validDets.map((d) =>
      extractAppearanceDescriptor(sourceCanvas, d.bbox)
    );

    const matchedTrackIdx = new Set<number>();
    const matchedDetIdx = new Set<number>();

    // Cascade matching: prioritize tracks seen most recently (age 1, then older occluded tracks)
    const activeTrackIndices: number[] = [];
    const occludedTrackIndices: number[] = [];
    for (let ti = 0; ti < this.tracks.length; ti++) {
      if (this.tracks[ti].timeSinceUpdate <= 2) {
        activeTrackIndices.push(ti);
      } else {
        occludedTrackIndices.push(ti);
      }
    }

    const runCascadeStage = (trackIndices: number[], allowLowIoUWithAppearance: boolean) => {
      const remainingDets = validDets
        .map((_, idx) => idx)
        .filter((idx) => !matchedDetIdx.has(idx));
      if (trackIndices.length === 0 || remainingDets.length === 0) return;

      const costMatrix: number[][] = trackIndices.map((ti) => {
        const track = this.tracks[ti];
        return remainingDets.map((di) => {
          const det = validDets[di];
          const iou = computeIoU(predictedBoxes[ti], det.bbox);
          const motionCost = 1 - iou;
          const appDist = track.appearance
            ? cosineDistance(track.appearance, detEmbeddings[di])
            : motionCost;
          const classPenalty = track.className === det.className ? 0 : 0.45;
          // Deep SORT weighted fusion of motion and visual appearance
          return 0.48 * motionCost + 0.52 * appDist + classPenalty;
        });
      });

      const pairs = linearSumAssignment(costMatrix);
      for (const [row, col] of pairs) {
        const ti = trackIndices[row];
        const di = remainingDets[col];
        const iou = computeIoU(predictedBoxes[ti], validDets[di].bbox);
        const appDist = this.tracks[ti].appearance
          ? cosineDistance(this.tracks[ti].appearance!, detEmbeddings[di])
          : 1;

        const spatialMatch = iou >= config.iouThreshold;
        const reIdMatch =
          allowLowIoUWithAppearance &&
          iou >= Math.max(0.05, config.iouThreshold * 0.35) &&
          appDist <= 0.28 &&
          this.tracks[ti].className === validDets[di].className;

        if (spatialMatch || reIdMatch) {
          this.updateTrackWithDetection(
            this.tracks[ti],
            validDets[di],
            detEmbeddings[di],
            config.trailLength,
            nowMs
          );
          matchedTrackIdx.add(ti);
          matchedDetIdx.add(di);
        }
      }
    };

    runCascadeStage(activeTrackIndices, false);
    runCascadeStage(occludedTrackIndices, true);

    for (let di = 0; di < validDets.length; di++) {
      if (!matchedDetIdx.has(di)) {
        this.createTrack(validDets[di], detEmbeddings[di], nowMs);
      }
    }
  }

  /**
   * ByteTrack: Two-stage Kalman association using BOTH high-confidence and low-confidence detections
   * to keep tracks alive seamlessly through partial occlusion or motion blur.
   */
  private associateByteTrack(
    detections: RawDetection[],
    predictedBoxes: BoundingBox[],
    config: TrackerConfig,
    nowMs: number
  ): void {
    const lowFloor = Math.max(0.12, config.confidenceThreshold * 0.42);
    const highDets: RawDetection[] = [];
    const lowDets: RawDetection[] = [];

    for (const det of detections) {
      if (det.confidence >= config.confidenceThreshold) {
        highDets.push(det);
      } else if (det.confidence >= lowFloor) {
        lowDets.push(det);
      }
    }

    const matchedTrackIdx = new Set<number>();
    const matchedHighIdx = new Set<number>();

    // Stage 1: Match all existing tracks with High-Confidence detections
    if (this.tracks.length > 0 && highDets.length > 0) {
      const costMatrix: number[][] = this.tracks.map((track, ti) =>
        highDets.map((det) => {
          const iou = computeIoU(predictedBoxes[ti], det.bbox);
          const classPenalty = track.className === det.className ? 0 : 0.35;
          return 1 - iou + classPenalty;
        })
      );

      const pairs = linearSumAssignment(costMatrix);
      for (const [ti, di] of pairs) {
        const iou = computeIoU(predictedBoxes[ti], highDets[di].bbox);
        if (iou >= config.iouThreshold) {
          this.updateTrackWithDetection(
            this.tracks[ti],
            highDets[di],
            null,
            config.trailLength,
            nowMs
          );
          matchedTrackIdx.add(ti);
          matchedHighIdx.add(di);
        }
      }
    }

    // Stage 2 (ByteTrack signature): Rescue unmatched tracks with Low-Confidence detections
    const unmatchedTracks = this.tracks
      .map((_, ti) => ti)
      .filter((ti) => !matchedTrackIdx.has(ti) && this.tracks[ti].hits >= 2);

    if (unmatchedTracks.length > 0 && lowDets.length > 0) {
      const costMatrix: number[][] = unmatchedTracks.map((ti) =>
        lowDets.map((det) => {
          const iou = computeIoU(predictedBoxes[ti], det.bbox);
          const classPenalty = this.tracks[ti].className === det.className ? 0 : 0.4;
          return 1 - iou + classPenalty;
        })
      );

      const pairs = linearSumAssignment(costMatrix);
      for (const [row, di] of pairs) {
        const ti = unmatchedTracks[row];
        const iou = computeIoU(predictedBoxes[ti], lowDets[di].bbox);
        // Slightly stricter spatial overlap for low-confidence rescue
        if (iou >= Math.max(0.28, config.iouThreshold)) {
          this.updateTrackWithDetection(
            this.tracks[ti],
            lowDets[di],
            null,
            config.trailLength,
            nowMs
          );
          matchedTrackIdx.add(ti);
        }
      }
    }

    // Only spawn brand-new tracks from unmatched HIGH-confidence detections
    for (let di = 0; di < highDets.length; di++) {
      if (!matchedHighIdx.has(di)) {
        this.createTrack(highDets[di], null, nowMs);
      }
    }
  }

  private updateTrackWithDetection(
    track: InternalTrack,
    det: RawDetection,
    embedding: Float32Array | null,
    trailLength: number,
    nowMs: number
  ): void {
    track.kalman.update(det.bbox);
    track.hits += 1;
    track.timeSinceUpdate = 0;
    track.confidence = det.confidence;
    track.className = det.className;
    track.lastSeen = nowMs;

    if (embedding) {
      track.appearance = track.appearance
        ? blendDescriptors(track.appearance, embedding, 0.22)
        : embedding;
    }

    const updatedBox = track.kalman.getBbox();
    const cx = updatedBox.x + updatedBox.width / 2;
    const cy = updatedBox.y + updatedBox.height / 2;

    const dtSec = Math.max(0.016, (nowMs - track.prevTime) / 1000);
    const dx = cx - track.prevCenter.x;
    const dy = cy - track.prevCenter.y;
    const instSpeed = Math.hypot(dx, dy) / dtSec;
    // Smooth velocity estimation
    track.speedPxPerSec = track.speedPxPerSec * 0.7 + instSpeed * 0.3;
    if (Math.hypot(dx, dy) > 1.2) {
      track.directionDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    }

    track.prevCenter = { x: cx, y: cy };
    track.prevTime = nowMs;

    track.trajectory.push({ x: cx, y: cy, t: nowMs });
    if (track.trajectory.length > trailLength) {
      track.trajectory.splice(0, track.trajectory.length - trailLength);
    }

    // Accumulate confidence stats
    const cur = this.classConfidenceSums.get(det.className) ?? { sum: 0, count: 0 };
    cur.sum += det.confidence;
    cur.count += 1;
    this.classConfidenceSums.set(det.className, cur);
  }

  private createTrack(
    det: RawDetection,
    embedding: Float32Array | null,
    nowMs: number
  ): void {
    const id = this.nextTrackId++;
    const cx = det.bbox.x + det.bbox.width / 2;
    const cy = det.bbox.y + det.bbox.height / 2;

    this.tracks.push({
      id,
      kalman: new KalmanBoxFilter(det.bbox),
      className: det.className,
      confidence: det.confidence,
      age: 1,
      hits: 1,
      timeSinceUpdate: 0,
      trajectory: [{ x: cx, y: cy, t: nowMs }],
      appearance: embedding,
      color: TRACK_PALETTE[(id - 1) % TRACK_PALETTE.length],
      firstSeen: nowMs,
      lastSeen: nowMs,
      prevCenter: { x: cx, y: cy },
      prevTime: nowMs,
      speedPxPerSec: 0,
      directionDeg: 0,
    });
  }
}
