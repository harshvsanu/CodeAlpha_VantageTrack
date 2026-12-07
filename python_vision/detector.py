"""
Modular Object Detection Engine supporting Ultralytics YOLOv8 / YOLO11
and optional Torchvision Faster R-CNN with automatic CUDA GPU acceleration
and graceful CPU fallback.
"""

from dataclasses import dataclass
from typing import List, Optional, Tuple
import numpy as np
import torch


COCO_INSTANCE_NAMES = [
    "__background__", "person", "bicycle", "car", "motorcycle", "airplane", "bus",
    "train", "truck", "boat", "traffic light", "fire hydrant", "N/A", "stop sign",
    "parking meter", "bench", "bird", "cat", "dog", "horse", "sheep", "cow",
    "elephant", "bear", "zebra", "giraffe", "N/A", "backpack", "umbrella", "N/A", "N/A",
    "handbag", "tie", "suitcase", "frisbee", "skis", "snowboard", "sports ball",
    "kite", "baseball bat", "baseball glove", "skateboard", "surfboard", "tennis racket",
    "bottle", "N/A", "wine glass", "cup", "fork", "knife", "spoon", "bowl", "banana",
    "apple", "sandwich", "orange", "broccoli", "carrot", "hot dog", "pizza", "donut",
    "cake", "chair", "couch", "potted plant", "bed", "N/A", "dining table", "N/A", "N/A",
    "toilet", "N/A", "tv", "laptop", "mouse", "remote", "keyboard", "cell phone",
    "microwave", "oven", "toaster", "sink", "refrigerator", "N/A", "book", "clock",
    "vase", "scissors", "teddy bear", "hair drier", "toothbrush",
]


@dataclass
class Detection:
    bbox: Tuple[float, float, float, float]  # x1, y1, x2, y2
    confidence: float
    class_id: int
    class_name: str


class ObjectDetector:
    """Unified wrapper for YOLOv8/YOLO11 (Ultralytics) and Faster R-CNN (Torchvision)."""

    def __init__(
        self,
        model_name: str = "yolo11n",
        device: str = "auto",
        allowed_classes: Optional[List[str]] = None,
    ) -> None:
        self.model_name = model_name
        self.allowed_classes = set(allowed_classes) if allowed_classes else None
        self.device = self._resolve_device(device)
        self.backend = "faster_rcnn" if model_name.startswith("faster_rcnn") else "yolo"
        self.model = self._load_model()

    @staticmethod
    def _resolve_device(device: str) -> str:
        if device == "cuda" and torch.cuda.is_available():
            return "cuda"
        if device == "auto":
            return "cuda" if torch.cuda.is_available() else "cpu"
        return "cpu"

    def _load_model(self):
        if self.backend == "yolo":
            from ultralytics import YOLO

            weights = self.model_name if self.model_name.endswith(".pt") else f"{self.model_name}.pt"
            model = YOLO(weights)
            model.to(self.device)
            return model

        import torchvision
        from torchvision.models.detection import (
            FasterRCNN_ResNet50_FPN_V2_Weights,
            fasterrcnn_resnet50_fpn_v2,
        )

        weights = FasterRCNN_ResNet50_FPN_V2_Weights.DEFAULT
        model = fasterrcnn_resnet50_fpn_v2(weights=weights)
        model.eval().to(self.device)
        return model

    def detect(self, frame_bgr: np.ndarray, conf_threshold: float = 0.35) -> List[Detection]:
        detections: List[Detection] = []

        if self.backend == "yolo":
            results = self.model.predict(
                source=frame_bgr,
                conf=conf_threshold,
                device=self.device,
                verbose=False,
            )
            if not results:
                return detections
            res = results[0]
            names = res.names
            for box in res.boxes:
                x1, y1, x2, y2 = box.xyxy[0].tolist()
                conf = float(box.conf[0].item())
                cls_id = int(box.cls[0].item())
                cls_name = str(names.get(cls_id, cls_id))
                if self.allowed_classes and cls_name not in self.allowed_classes:
                    continue
                detections.append(
                    Detection(
                        bbox=(x1, y1, x2, y2),
                        confidence=conf,
                        class_id=cls_id,
                        class_name=cls_name,
                    )
                )
            return detections

        # Torchvision Faster R-CNN inference path
        frame_rgb = frame_bgr[:, :, ::-1].copy()
        tensor = torch.from_numpy(frame_rgb).permute(2, 0, 1).float().div(255.0).to(self.device)
        with torch.no_grad():
            outputs = self.model([tensor])[0]

        boxes = outputs["boxes"].cpu().numpy()
        scores = outputs["scores"].cpu().numpy()
        labels = outputs["labels"].cpu().numpy()

        for (x1, y1, x2, y2), score, cls_id in zip(boxes, scores, labels):
            if float(score) < conf_threshold:
                continue
            cls_name = (
                COCO_INSTANCE_NAMES[int(cls_id)]
                if int(cls_id) < len(COCO_INSTANCE_NAMES)
                else str(cls_id)
            )
            if self.allowed_classes and cls_name not in self.allowed_classes:
                continue
            detections.append(
                Detection(
                    bbox=(float(x1), float(y1), float(x2), float(y2)),
                    confidence=float(score),
                    class_id=int(cls_id),
                    class_name=cls_name,
                )
            )

        return detections
