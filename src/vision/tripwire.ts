import { CrossingEvent, TrackedObject, TripwireLine } from './types';

/**
 * Virtual Counting Line (Tripwire) Evaluator
 * Tracks each unique Track ID's side of the directed line segment (A -> B).
 * Uses exact 2D segment intersection + cross-product sign to classify crossings as Entry or Exit.
 */
export class TripwireCounter {
  private lastSideByTrack = new Map<number, number>();
  private lastCrossTimeByTrack = new Map<number, number>();
  public entryCount = 0;
  public exitCount = 0;
  public events: CrossingEvent[] = [];

  public reset(): void {
    this.lastSideByTrack.clear();
    this.lastCrossTimeByTrack.clear();
    this.entryCount = 0;
    this.exitCount = 0;
    this.events = [];
  }

  public evaluate(
    tracks: TrackedObject[],
    line: TripwireLine,
    frameWidth: number,
    frameHeight: number,
    nowMs: number
  ): CrossingEvent[] {
    if (!line.enabled || frameWidth <= 0 || frameHeight <= 0) {
      return [];
    }

    const ax = line.x1 * frameWidth;
    const ay = line.y1 * frameHeight;
    const bx = line.x2 * frameWidth;
    const by = line.y2 * frameHeight;

    const newEvents: CrossingEvent[] = [];
    const activeIds = new Set<number>();

    for (const track of tracks) {
      activeIds.add(track.trackId);
      if (track.trajectory.length < 2) {
        const s = signedArea(ax, ay, bx, by, track.center.x, track.center.y);
        if (Math.abs(s) > 1e-3) {
          this.lastSideByTrack.set(track.trackId, s > 0 ? 1 : -1);
        }
        continue;
      }

      const prevPt = track.trajectory[track.trajectory.length - 2];
      const currPt = track.trajectory[track.trajectory.length - 1];

      const prevSide = this.lastSideByTrack.get(track.trackId);
      const currCross = signedArea(ax, ay, bx, by, currPt.x, currPt.y);
      const currSide = Math.abs(currCross) < 1e-3 ? prevSide ?? 0 : currCross > 0 ? 1 : -1;

      if (
        prevSide !== undefined &&
        prevSide !== 0 &&
        currSide !== 0 &&
        prevSide !== currSide &&
        segmentsIntersect(prevPt.x, prevPt.y, currPt.x, currPt.y, ax, ay, bx, by)
      ) {
        const lastCross = this.lastCrossTimeByTrack.get(track.trackId) ?? 0;
        // 1.2s per-track debounce to avoid jitter double counts right on the line
        if (nowMs - lastCross > 1200) {
          const direction: 'entry' | 'exit' = prevSide < 0 && currSide > 0 ? 'entry' : 'exit';
          if (direction === 'entry') {
            this.entryCount += 1;
          } else {
            this.exitCount += 1;
          }

          const ev: CrossingEvent = {
            id: `${track.trackId}-${nowMs}`,
            trackId: track.trackId,
            className: track.className,
            direction,
            timestamp: nowMs,
            confidence: track.confidence,
          };
          this.events.unshift(ev);
          if (this.events.length > 200) {
            this.events.pop();
          }
          newEvents.push(ev);
          this.lastCrossTimeByTrack.set(track.trackId, nowMs);
        }
      }

      if (currSide !== 0) {
        this.lastSideByTrack.set(track.trackId, currSide);
      }
    }

    // Prune stale track states no longer active
    for (const key of this.lastSideByTrack.keys()) {
      if (!activeIds.has(key) && this.lastSideByTrack.size > 500) {
        this.lastSideByTrack.delete(key);
      }
    }

    return newEvents;
  }
}

function signedArea(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  px: number,
  py: number
): number {
  return (bx - ax) * (py - ay) - (by - ay) * (px - ax);
}

function segmentsIntersect(
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  q1x: number,
  q1y: number,
  q2x: number,
  q2y: number
): boolean {
  const o1 = signedArea(p1x, p1y, p2x, p2y, q1x, q1y);
  const o2 = signedArea(p1x, p1y, p2x, p2y, q2x, q2y);
  const o3 = signedArea(q1x, q1y, q2x, q2y, p1x, p1y);
  const o4 = signedArea(q1x, q1y, q2x, q2y, p2x, p2y);

  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) {
    return true;
  }

  return false;
}
