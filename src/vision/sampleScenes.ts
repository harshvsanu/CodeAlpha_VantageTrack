import { SampleScene } from './types';

export const SAMPLE_SCENES: SampleScene[] = [
  {
    id: 'urban-traffic',
    title: 'Urban Intersection Camera',
    subtitle: 'Multi-lane city traffic, buses, trucks, cyclist, and pedestrian crosswalk',
    imageUrl: '/src/assets/images/sample_urban_traffic_1795947282841.jpg',
    expectedClasses: ['car', 'bus', 'truck', 'person', 'bicycle', 'traffic light'],
    panPattern: 'horizontal',
  },
  {
    id: 'pedestrian-plaza',
    title: 'Pedestrian Promenade Feed',
    subtitle: 'Walkway foot traffic with backpacks, handbags, bicycles, dog, and cafe seating',
    imageUrl: '/src/assets/images/sample_pedestrian_plaza_1795947284372.jpg',
    expectedClasses: ['person', 'bicycle', 'backpack', 'handbag', 'dog', 'chair'],
    panPattern: 'sweep',
  },
  {
    id: 'studio-workspace',
    title: 'Engineering Desk Feed',
    subtitle: 'Indoor workbench with laptop, monitor, keyboard, cup, bottle, phone, and chair',
    imageUrl: '/src/assets/images/sample_studio_desk_1795947282799.jpg',
    expectedClasses: ['laptop', 'tv', 'keyboard', 'mouse', 'cup', 'bottle', 'cell phone', 'chair'],
    panPattern: 'orbit',
  },
];

/**
 * Draws a real, smoothly panning and zooming HD camera viewport over a photorealistic scene
 * so TensorFlow.js neural inference and Kalman multi-object tracking operate on genuine continuous
 * pixel motion across consecutive frames even when no hardware webcam is attached.
 */
export function drawPanningCameraFrame(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  canvasWidth: number,
  canvasHeight: number,
  elapsedSec: number,
  pattern: SampleScene['panPattern']
): void {
  const iw = image.naturalWidth;
  const ih = image.naturalHeight;
  if (iw === 0 || ih === 0) return;

  // Virtual PTZ camera zoom factor (1.28x zoom leaves smooth pan margin in both axes)
  const zoom = 1.26 + 0.06 * Math.sin(elapsedSec * 0.45);
  const cropW = iw / zoom;
  const cropH = (cropW * canvasHeight) / canvasWidth;
  const finalCropH = Math.min(ih, cropH);
  const finalCropW = Math.min(iw, (finalCropH * canvasWidth) / canvasHeight);

  const maxOffsetX = Math.max(0, iw - finalCropW);
  const maxOffsetY = Math.max(0, ih - finalCropH);

  let normX = 0.5;
  let normY = 0.5;

  if (pattern === 'horizontal') {
    // Smooth periodic PTZ sweep across the intersection (creates clear line crossings)
    normX = 0.5 + 0.48 * Math.sin(elapsedSec * 0.42);
    normY = 0.55 + 0.32 * Math.cos(elapsedSec * 0.28);
  } else if (pattern === 'sweep') {
    normX = 0.5 + 0.46 * Math.cos(elapsedSec * 0.38);
    normY = 0.52 + 0.36 * Math.sin(elapsedSec * 0.52);
  } else {
    normX = 0.5 + 0.44 * Math.sin(elapsedSec * 0.45);
    normY = 0.5 + 0.4 * Math.sin(elapsedSec * 0.32 + 1.1);
  }

  const sx = Math.max(0, Math.min(maxOffsetX, normX * maxOffsetX));
  const sy = Math.max(0, Math.min(maxOffsetY, normY * maxOffsetY));

  ctx.drawImage(image, sx, sy, finalCropW, finalCropH, 0, 0, canvasWidth, canvasHeight);
}
