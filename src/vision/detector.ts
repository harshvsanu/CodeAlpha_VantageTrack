import * as tf from '@tensorflow/tfjs';
import * as cocoSsd from '@tensorflow-models/coco-ssd';
import { DetectorModelId, RawDetection } from './types';

export interface DetectorLoadStatus {
  state: 'idle' | 'loading' | 'ready' | 'error';
  activeModelId: DetectorModelId | null;
  backend: string;
  errorMessage: string | null;
}

/**
 * Real-time Neural Object Detector powered by TensorFlow.js + COCO-SSD.
 * Automatically leverages WebGL GPU acceleration with graceful CPU fallback.
 */
class VisionDetectorEngine {
  private model: cocoSsd.ObjectDetection | null = null;
  private loadedModelId: DetectorModelId | null = null;
  private loadingPromise: Promise<void> | null = null;
  private backendName = 'initializing';

  public getBackend(): string {
    return this.backendName;
  }

  public getLoadedModelId(): DetectorModelId | null {
    return this.loadedModelId;
  }

  public async ensureLoaded(modelId: DetectorModelId): Promise<{ backend: string }> {
    if (this.model && this.loadedModelId === modelId) {
      return { backend: this.backendName };
    }

    if (this.loadingPromise) {
      await this.loadingPromise;
      if (this.model && this.loadedModelId === modelId) {
        return { backend: this.backendName };
      }
    }

    this.loadingPromise = (async () => {
      try {
        // Attempt WebGL GPU acceleration first; fall back seamlessly to CPU if unavailable
        try {
          await tf.setBackend('webgl');
          await tf.ready();
          this.backendName = tf.getBackend() || 'webgl';
        } catch {
          await tf.setBackend('cpu');
          await tf.ready();
          this.backendName = tf.getBackend() || 'cpu';
        }

        // Dispose prior model cleanly if switching backbones
        if (this.model) {
          this.model.dispose();
          this.model = null;
        }

        this.model = await cocoSsd.load({
          base: modelId,
        });
        this.loadedModelId = modelId;
      } finally {
        this.loadingPromise = null;
      }
    })();

    await this.loadingPromise;
    return { backend: this.backendName };
  }

  /**
   * Executes real neural inference on an HTMLCanvasElement or HTMLVideoElement.
   */
  public async detect(
    input: HTMLCanvasElement | HTMLVideoElement,
    minScore: number,
    allowedClasses: string[]
  ): Promise<{ detections: RawDetection[]; inferenceMs: number }> {
    if (!this.model) {
      return { detections: [], inferenceMs: 0 };
    }

    const t0 = performance.now();
    // Run real COCO-SSD neural inference (max 40 detections per frame)
    const predictions = await this.model.detect(input, 40, Math.max(0.1, minScore));
    const inferenceMs = performance.now() - t0;

    const filterSet = allowedClasses.length > 0 ? new Set(allowedClasses) : null;

    const detections: RawDetection[] = [];
    for (const pred of predictions) {
      if (filterSet && !filterSet.has(pred.class)) {
        continue;
      }
      const [x, y, width, height] = pred.bbox;
      if (width < 4 || height < 4) continue;
      detections.push({
        bbox: { x, y, width, height },
        className: pred.class,
        confidence: pred.score,
      });
    }

    return { detections, inferenceMs };
  }
}

export const detectorEngine = new VisionDetectorEngine();
