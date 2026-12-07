"""
Multi-Object Tracking Module for Python supporting:
- SORT (7-state Kalman Filter + SciPy Hungarian IoU Matching)
- ByteTrack (Two-Stage High + Low Confidence Kalman Association)
- Deep SORT (deep-sort-realtime appearance + Kalman cascade)
"""

from collections import deque
from dataclasses import dataclass, field
from typing import Deque, Dict, List, Tuple
import numpy as np
from filterpy.kalman import KalmanFilter
from scipy.optimize import linear_sum_assignment

from .detector import Detection


@dataclass
class TrackState:
    track_id: int
    class_name: str
    confidence: float
    bbox: Tuple[float, float, float, float]  # x1, y1, x2, y2
    trajectory: List[Tuple[int, int]] = field(default_factory=list)


def iou_batch(bb_test: np.ndarray, bb_gt: np.ndarray) -> np.ndarray:
    if len(bb_test) == 0 or len(bb_gt) == 0:
        return np.zeros((len(bb_test), len(bb_gt)), dtype=np.float32)
    bb_gt = np.expand_dims(bb_gt, 0)
    bb_test = np.expand_dims(bb_test, 1)

    xx1 = np.maximum(bb_test[..., 0], bb_gt[..., 0])
    yy1 = np.maximum(bb_test[..., 1], bb_gt[..., 1])
    xx2 = np.minimum(bb_test[..., 2], bb_gt[..., 2])
    yy2 = np.minimum(bb_test[..., 3], bb_gt[..., 3])
    w = np.maximum(0.0, xx2 - xx1)
    h = np.maximum(0.0, yy2 - yy1)
    inter = w * h
    area_test = (bb_test[..., 2] - bb_test[..., 0]) * (bb_test[..., 3] - bb_test[..., 1])
    area_gt = (bb_gt[..., 2] - bb_gt[..., 0]) * (bb_gt[..., 3] - bb_gt[..., 1])
    return inter / np.maximum(1e-6, area_test + area_gt - inter)


def bbox_to_z(bbox: Tuple[float, float, float, float]) -> np.ndarray:
    w = max(1.0, bbox[2] - bbox[0])
    h = max(1.0, bbox[3] - bbox[1])
    x = bbox[0] + w / 2.0
    y = bbox[1] + h / 2.0
    return np.array([x, y, w * h, w / h], dtype=np.float32).reshape((4, 1))


def z_to_bbox(x: np.ndarray) -> Tuple[float, float, float, float]:
    s = max(4.0, float(x[2]))
    r = max(0.15, min(8.0, float(x[3])))
    w = np.sqrt(s * r)
    h = s / max(1.0, w)
    cx, cy = float(x[0]), float(x[1])
    return (cx - w / 2.0, cy - h / 2.0, cx + w / 2.0, cy + h / 2.0)


class KalmanTrack:
    _next_id = 1

    def __init__(self, det: Detection, trail_len: int = 36) -> None:
        self.kf = KalmanFilter(dim_x=7, dim_z=4)
        self.kf.F = np.array(
            [
                [1, 0, 0, 0, 1, 0, 0],
                [0, 1, 0, 0, 0, 1, 0],
                [0, 0, 1, 0, 0, 0, 1],
                [0, 0, 0, 1, 0, 0, 0],
                [0, 0, 0, 0, 1, 0, 0],
                [0, 0, 0, 0, 0, 1, 0],
                [0, 0, 0, 0, 0, 0, 1],
            ],
            dtype=np.float32,
        )
        self.kf.H = np.array(
            [
                [1, 0, 0, 0, 0, 0, 0],
                [0, 1, 0, 0, 0, 0, 0],
                [0, 0, 1, 0, 0, 0, 0],
                [0, 0, 0, 1, 0, 0, 0],
            ],
            dtype=np.float32,
        )
        self.kf.R[2:, 2:] *= 10.0
        self.kf.P[4:, 4:] *= 1000.0
        self.kf.P *= 10.0
        self.kf.Q[-1, -1] *= 0.01
        self.kf.Q[4:, 4:] *= 0.01
        self.kf.x[:4] = bbox_to_z(det.bbox)

        self.track_id = KalmanTrack._next_id
        KalmanTrack._next_id += 1
        self.class_name = det.class_name
        self.confidence = det.confidence
        self.hits = 1
        self.time_since_update = 0
        cx = int((det.bbox[0] + det.bbox[2]) / 2)
        cy = int((det.bbox[1] + det.bbox[3]) / 2)
        self.trajectory: Deque[Tuple[int, int]] = deque([(cx, cy)], maxlen=trail_len)

    def predict(self) -> Tuple[float, float, float, float]:
        if self.kf.x[6] + self.kf.x[2] <= 0:
            self.kf.x[6] = 0.0
        self.kf.predict()
        self.time_since_update += 1
        return z_to_bbox(self.kf.x)

    def update(self, det: Detection) -> None:
        self.kf.update(bbox_to_z(det.bbox))
        self.time_since_update = 0
        self.hits += 1
        self.confidence = det.confidence
        self.class_name = det.class_name
        x1, y1, x2, y2 = z_to_bbox(self.kf.x)
        self.trajectory.append((int((x1 + x2) / 2), int((y1 + y2) / 2)))


class MultiObjectTracker:
    """Unified interface for SORT, ByteTrack, and Deep SORT."""

    def __init__(
        self,
        algorithm: str = "bytetrack",
        conf_threshold: float = 0.42,
        iou_threshold: float = 0.25,
        max_age: int = 30,
        min_hits: int = 2,
        trail_len: int = 36,
    ) -> None:
        self.algorithm = algorithm.lower()
        self.conf_threshold = conf_threshold
        self.iou_threshold = iou_threshold
        self.max_age = max_age
        self.min_hits = min_hits
        self.trail_len = trail_len

        self.kalman_tracks: List[KalmanTrack] = []
        self.deepsort = None
        self.deepsort_trails: Dict[int, Deque[Tuple[int, int]]] = {}

        if self.algorithm == "deepsort":
            from deep_sort_realtime.deepsort_tracker import DeepSort

            self.deepsort = DeepSort(max_age=max_age, n_init=min_hits)

    def update(self, detections: List[Detection], frame_bgr: np.ndarray) -> List[TrackState]:
        if self.algorithm == "deepsort" and self.deepsort is not None:
            return self._update_deepsort(detections, frame_bgr)
        return self._update_kalman(detections)

    def _update_deepsort(self, detections: List[Detection], frame_bgr: np.ndarray) -> List[TrackState]:
        formatted = []
        for det in detections:
            if det.confidence < self.conf_threshold:
                continue
            x1, y1, x2, y2 = det.bbox
            formatted.append(([x1, y1, x2 - x1, y2 - y1], det.confidence, det.class_name))

        tracks = self.deepsort.update_tracks(formatted, frame=frame_bgr)
        output: List[TrackState] = []
        for tr in tracks:
            if not tr.is_confirmed() or tr.time_since_update > 1:
                continue
            tid = int(tr.track_id)
            l, t, r, b = tr.to_ltrb()
            cx, cy = int((l + r) / 2), int((t + b) / 2)
            if tid not in self.deepsort_trails:
                self.deepsort_trails[tid] = deque(maxlen=self.trail_len)
            self.deepsort_trails[tid].append((cx, cy))
            output.append(
                TrackState(
                    track_id=tid,
                    class_name=str(tr.det_class or "object"),
                    confidence=float(tr.det_conf or 0.0),
                    bbox=(float(l), float(t), float(r), float(b)),
                    trajectory=list(self.deepsort_trails[tid]),
                )
            )
        return output

    def _update_kalman(self, detections: List[Detection]) -> List[TrackState]:
        predicted = np.array([t.predict() for t in self.kalman_tracks], dtype=np.float32)

        high_dets = [d for d in detections if d.confidence >= self.conf_threshold]
        low_dets = [
            d
            for d in detections
            if max(0.12, self.conf_threshold * 0.42) <= d.confidence < self.conf_threshold
        ]

        matched_tracks = set()
        matched_high = set()

        # Stage 1: High-confidence association
        if len(self.kalman_tracks) > 0 and len(high_dets) > 0:
            det_boxes = np.array([d.bbox for d in high_dets], dtype=np.float32)
            iou_mat = iou_batch(predicted, det_boxes)
            row_ind, col_ind = linear_sum_assignment(1.0 - iou_mat)
            for r, c in zip(row_ind, col_ind):
                if iou_mat[r, c] >= self.iou_threshold:
                    self.kalman_tracks[r].update(high_dets[c])
                    matched_tracks.add(r)
                    matched_high.add(c)

        # Stage 2 (ByteTrack): Rescue occluded tracks with low-confidence detections
        if self.algorithm == "bytetrack" and len(low_dets) > 0:
            unmatched_tr_idx = [
                i
                for i in range(len(self.kalman_tracks))
                if i not in matched_tracks and self.kalman_tracks[i].hits >= 2
            ]
            if unmatched_tr_idx:
                rem_pred = predicted[unmatched_tr_idx]
                low_boxes = np.array([d.bbox for d in low_dets], dtype=np.float32)
                iou_mat = iou_batch(rem_pred, low_boxes)
                row_ind, col_ind = linear_sum_assignment(1.0 - iou_mat)
                for r, c in zip(row_ind, col_ind):
                    if iou_mat[r, c] >= max(0.28, self.iou_threshold):
                        tr_i = unmatched_tr_idx[r]
                        self.kalman_tracks[tr_i].update(low_dets[c])
                        matched_tracks.add(tr_i)

        # Spawn new tracks from unmatched high-confidence detections
        for idx, det in enumerate(high_dets):
            if idx not in matched_high:
                self.kalman_tracks.append(KalmanTrack(det, trail_len=self.trail_len))

        # Prune expired tracks
        self.kalman_tracks = [
            t for t in self.kalman_tracks if t.time_since_update <= self.max_age
        ]

        return [
            TrackState(
                track_id=t.track_id,
                class_name=t.class_name,
                confidence=t.confidence,
                bbox=z_to_bbox(t.kf.x),
                trajectory=list(t.trajectory),
            )
            for t in self.kalman_tracks
            if t.hits >= self.min_hits and t.time_since_update <= 5
        ]
