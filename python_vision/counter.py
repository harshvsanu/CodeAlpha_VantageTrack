"""
Virtual Tripwire Entry/Exit Line Counter, OpenCV Annotation Renderer,
and Pandas CSV Export Utilities.
"""

from datetime import datetime, timezone
from typing import Dict, List, Set, Tuple
import cv2
import numpy as np
import pandas as pd

from .tracker import TrackState


PALETTE_BGR = [
    (248, 189, 56),
    (153, 211, 52),
    (36, 191, 251),
    (133, 113, 251),
    (250, 139, 167),
    (191, 212, 45),
    (250, 165, 96),
]


def _signed_area(ax: float, ay: float, bx: float, by: float, px: float, py: float) -> float:
    return (bx - ax) * (py - ay) - (by - ay) * (px - ax)


class LineCounterAndLogger:
    def __init__(
        self,
        line_start_norm: Tuple[float, float] = (0.12, 0.56),
        line_end_norm: Tuple[float, float] = (0.88, 0.56),
    ) -> None:
        self.line_start_norm = line_start_norm
        self.line_end_norm = line_end_norm
        self.last_side: Dict[int, int] = {}
        self.unique_by_class: Dict[str, Set[int]] = {}
        self.entries = 0
        self.exits = 0
        self.logs: List[Dict] = []

    def update(
        self,
        tracks: List[TrackState],
        frame_index: int,
        frame_width: int,
        frame_height: int,
    ) -> None:
        ax, ay = self.line_start_norm[0] * frame_width, self.line_start_norm[1] * frame_height
        bx, by = self.line_end_norm[0] * frame_width, self.line_end_norm[1] * frame_height
        now_iso = datetime.now(timezone.utc).isoformat()

        for tr in tracks:
            self.unique_by_class.setdefault(tr.class_name, set()).add(tr.track_id)
            x1, y1, x2, y2 = tr.bbox
            cx, cy = (x1 + x2) / 2.0, (y1 + y2) / 2.0

            side_val = _signed_area(ax, ay, bx, by, cx, cy)
            curr_side = 1 if side_val > 0 else (-1 if side_val < 0 else 0)
            prev_side = self.last_side.get(tr.track_id)

            if prev_side and curr_side and prev_side != curr_side:
                if prev_side < 0 < curr_side:
                    self.entries += 1
                else:
                    self.exits += 1

            if curr_side != 0:
                self.last_side[tr.track_id] = curr_side

            self.logs.append(
                {
                    "timestamp": now_iso,
                    "frame_index": frame_index,
                    "track_id": tr.track_id,
                    "class_name": tr.class_name,
                    "confidence": round(tr.confidence, 4),
                    "x1": round(x1, 1),
                    "y1": round(y1, 1),
                    "x2": round(x2, 1),
                    "y2": round(y2, 1),
                }
            )

    def draw_overlays(
        self,
        frame_bgr: np.ndarray,
        tracks: List[TrackState],
        fps: float,
    ) -> np.ndarray:
        h, w = frame_bgr.shape[:2]
        ax, ay = int(self.line_start_norm[0] * w), int(self.line_start_norm[1] * h)
        bx, by = int(self.line_end_norm[0] * w), int(self.line_end_norm[1] * h)

        # Virtual counting line
        cv2.line(frame_bgr, (ax, ay), (bx, by), (246, 130, 59), 2, cv2.LINE_AA)

        for tr in tracks:
            color = PALETTE_BGR[(tr.track_id - 1) % len(PALETTE_BGR)]
            x1, y1, x2, y2 = map(int, tr.bbox)

            # Trajectory curve
            if len(tr.trajectory) >= 2:
                pts = np.array(tr.trajectory, dtype=np.int32).reshape((-1, 1, 2))
                cv2.polylines(frame_bgr, [pts], False, color, 2, cv2.LINE_AA)

            # Bounding box & label
            cv2.rectangle(frame_bgr, (x1, y1), (x2, y2), color, 2)
            label = f"#{tr.track_id} {tr.class_name} {int(tr.confidence * 100)}%"
            (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 1)
            cv2.rectangle(frame_bgr, (x1, max(0, y1 - th - 8)), (x1 + tw + 8, y1), (20, 15, 11), -1)
            cv2.putText(
                frame_bgr,
                label,
                (x1 + 4, max(12, y1 - 4)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.5,
                (248, 250, 252),
                1,
                cv2.LINE_AA,
            )

        hud = f"{fps:.1f} FPS | Active: {len(tracks)} | In: {self.entries} | Out: {self.exits}"
        cv2.rectangle(frame_bgr, (12, 12), (430, 40), (20, 15, 11), -1)
        cv2.putText(
            frame_bgr, hud, (20, 31), cv2.FONT_HERSHEY_SIMPLEX, 0.52, (240, 245, 250), 1, cv2.LINE_AA
        )
        return frame_bgr

    def export_csv(self, output_path: str) -> str:
        df = pd.DataFrame(self.logs)
        df.to_csv(output_path, index=False)
        return output_path

    def summary(self) -> Dict:
        return {
            "entries": self.entries,
            "exits": self.exits,
            "total_unique": sum(len(s) for s in self.unique_by_class.values()),
            "class_counts": {k: len(v) for k, v in self.unique_by_class.items()},
        }
