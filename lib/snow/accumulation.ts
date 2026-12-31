import type { AccumulationField, BoxRect } from './types';

const MAX_SNOW_HEIGHT = 48;
const MIN_SNOW_HEIGHT = 0;

/**
 * Create the initial uneven ~10 px deep soft snow ledge along the prompt box top edge.
 */
export function createAccumulation(boxWidth: number, cornerRadius = 24): AccumulationField {
  const safeWidth = Math.max(180, boxWidth);
  const samples = Math.min(180, Math.max(72, Math.round(safeWidth / 4.5)));
  const heights = new Float32Array(samples);
  const seed = Math.random() * Math.PI * 2;

  for (let i = 0; i < samples; i++) {
    const t = i / (samples - 1);
    const wave =
      Math.sin(t * Math.PI * 2 * 2.1 + seed) * 1.9 +
      Math.sin(t * Math.PI * 2 * 4.7 + seed * 1.7) * 1.15 +
      Math.sin(t * Math.PI * 2 * 9.3 + seed * 0.6) * 0.55;
    // Slightly fuller near the edges where snow drifts naturally, ~10px average depth
    const drift = Math.sin(t * Math.PI) * 1.2;
    const edgeTaper = computeCornerTaper(t, safeWidth, cornerRadius);
    heights[i] = Math.max(2, (9.4 + wave + drift) * edgeTaper);
  }

  return {
    samples,
    heights,
    boxWidth: safeWidth,
    cornerRadius,
    seed,
  };
}

/**
 * Resize the heightfield smoothly when the prompt box width changes.
 */
export function resizeAccumulation(
  field: AccumulationField,
  newWidth: number,
  cornerRadius = 24
): AccumulationField {
  const safeWidth = Math.max(180, newWidth);
  if (Math.abs(field.boxWidth - safeWidth) < 1 && field.cornerRadius === cornerRadius) {
    return field;
  }
  const oldHeights = field.heights;
  const oldN = oldHeights.length;
  const newN = Math.min(180, Math.max(72, Math.round(safeWidth / 4.5)));
  const heights = new Float32Array(newN);

  for (let i = 0; i < newN; i++) {
    const t = i / (newN - 1);
    const src = t * (oldN - 1);
    const lo = Math.floor(src);
    const hi = Math.min(oldN - 1, lo + 1);
    const frac = src - lo;
    const val = oldHeights[lo] * (1 - frac) + oldHeights[hi] * frac;
    const taper = computeCornerTaper(t, safeWidth, cornerRadius);
    heights[i] = Math.max(0, Math.min(MAX_SNOW_HEIGHT, val * Math.max(0.4, taper)));
  }

  field.heights = heights;
  field.samples = newN;
  field.boxWidth = safeWidth;
  field.cornerRadius = cornerRadius;
  return field;
}

function computeCornerTaper(t: number, width: number, radius: number): number {
  const px = t * width;
  const r = Math.min(radius, width * 0.16);
  if (px < r) {
    const u = Math.max(0, px / r);
    return 0.18 + 0.82 * Math.sin(u * Math.PI * 0.5);
  }
  if (px > width - r) {
    const u = Math.max(0, (width - px) / r);
    return 0.18 + 0.82 * Math.sin(u * Math.PI * 0.5);
  }
  return 1;
}

/**
 * Sample the snow height (px above box.y) at local X (0..box.width).
 */
export function getSnowDepthAt(field: AccumulationField, localX: number): number {
  const { heights, samples, boxWidth } = field;
  if (localX < 0 || localX > boxWidth || samples < 2) return 0;
  const pos = (localX / boxWidth) * (samples - 1);
  const i0 = Math.max(0, Math.min(samples - 1, Math.floor(pos)));
  const i1 = Math.min(samples - 1, i0 + 1);
  const frac = pos - i0;
  return heights[i0] * (1 - frac) + heights[i1] * frac;
}

/**
 * World Y coordinate of the top of the snow ledge at world X.
 */
export function getSnowSurfaceY(
  field: AccumulationField,
  box: BoxRect,
  worldX: number
): number {
  const localX = worldX - box.x;
  const depth = getSnowDepthAt(field, localX);
  return box.y - depth;
}

/**
 * Approximate local surface slope dy/dx (screen coords, positive slopes downward right).
 */
export function getSnowSlopeAt(field: AccumulationField, localX: number): number {
  const dx = 8;
  const left = getSnowDepthAt(field, Math.max(0, localX - dx));
  const right = getSnowDepthAt(field, Math.min(field.boxWidth, localX + dx));
  // Deeper snow on right means surface Y is smaller (higher up), so negative dy/dx
  return (left - right) / (dx * 2);
}

/**
 * Smoothly add snow at localX using a Gaussian mound kernel.
 */
export function depositSnow(
  field: AccumulationField,
  localX: number,
  amount: number,
  spreadPx: number
): void {
  const { heights, samples, boxWidth, cornerRadius } = field;
  if (localX < -spreadPx || localX > boxWidth + spreadPx || amount <= 0) return;

  const step = boxWidth / (samples - 1);
  const radiusIdx = Math.ceil((spreadPx * 2.2) / step);
  const centerIdx = Math.round((localX / boxWidth) * (samples - 1));
  const invTwoSigmaSq = 1 / (2 * Math.max(4, spreadPx) * Math.max(4, spreadPx));

  const start = Math.max(0, centerIdx - radiusIdx);
  const end = Math.min(samples - 1, centerIdx + radiusIdx);
  for (let i = start; i <= end; i++) {
    const px = i * step;
    const dist = px - localX;
    const weight = Math.exp(-(dist * dist) * invTwoSigmaSq);
    const taper = computeCornerTaper(i / (samples - 1), boxWidth, cornerRadius);
    heights[i] = Math.min(MAX_SNOW_HEIGHT * taper, heights[i] + amount * weight * taper);
  }
}

/**
 * Carve a visible dent into the snow ledge around localX.
 * Returns the total snow volume removed (useful for growing a scooped snowball).
 */
export function scoopSnow(
  field: AccumulationField,
  localX: number,
  radiusPx: number,
  maxDepth: number
): number {
  const { heights, samples, boxWidth } = field;
  if (localX < -radiusPx || localX > boxWidth + radiusPx) return 0;

  const step = boxWidth / (samples - 1);
  const centerIdx = Math.round((localX / boxWidth) * (samples - 1));
  const radiusIdx = Math.ceil(radiusPx / step);
  const start = Math.max(0, centerIdx - radiusIdx);
  const end = Math.min(samples - 1, centerIdx + radiusIdx);

  let removed = 0;
  for (let i = start; i <= end; i++) {
    const px = i * step;
    const dist = Math.abs(px - localX);
    if (dist >= radiusPx) continue;
    const u = dist / radiusPx;
    // Smooth cosine dent profile
    const profile = 0.5 * (1 + Math.cos(Math.PI * u));
    const take = Math.min(heights[i] - 0.6, maxDepth * profile);
    if (take > 0) {
      heights[i] = Math.max(MIN_SNOW_HEIGHT, heights[i] - take);
      removed += take;
    }
  }
  return removed;
}

/**
 * Relax steep bumps over time so mounds soften and dents slowly ease naturally.
 */
export function relaxAccumulation(field: AccumulationField, dt: number): void {
  const { heights, samples } = field;
  if (samples < 3) return;

  const maxSlopePerSample = 2.05; // angle-of-repose threshold
  const slumpRate = Math.min(0.45, dt * 3.8);
  const diffuseRate = Math.min(0.06, dt * 0.28);

  // Two lightweight passes for smooth organic slumping
  for (let i = 0; i < samples - 1; i++) {
    const diff = heights[i + 1] - heights[i];
    if (Math.abs(diff) > maxSlopePerSample) {
      const excess = (Math.abs(diff) - maxSlopePerSample) * 0.5 * slumpRate;
      if (diff > 0) {
        heights[i + 1] -= excess;
        heights[i] += excess;
      } else {
        heights[i] -= excess;
        heights[i + 1] += excess;
      }
    } else if (Math.abs(diff) > 0.35) {
      // Very subtle gentle diffusion so sharp edges ease over time
      const flow = diff * diffuseRate * 0.15;
      heights[i] += flow;
      heights[i + 1] -= flow;
    }
  }

  // Slight back pass to avoid directional bias
  for (let i = samples - 1; i > 0; i--) {
    const diff = heights[i] - heights[i - 1];
    if (Math.abs(diff) > maxSlopePerSample) {
      const excess = (Math.abs(diff) - maxSlopePerSample) * 0.5 * slumpRate;
      if (diff > 0) {
        heights[i] -= excess;
        heights[i - 1] += excess;
      } else {
        heights[i - 1] -= excess;
        heights[i] += excess;
      }
    }
  }
}

/**
 * Check if a world-space point is hovering directly on or just above the snow ledge.
 */
export function isPointOverSnowLedge(
  field: AccumulationField,
  box: BoxRect,
  worldX: number,
  worldY: number,
  margin = 10
): boolean {
  if (worldX < box.x - 4 || worldX > box.x + box.width + 4) return false;
  const depth = getSnowDepthAt(field, Math.max(0, Math.min(box.width, worldX - box.x)));
  if (depth < 1.5) return false;
  const surfaceY = box.y - depth;
  return worldY >= surfaceY - margin && worldY <= box.y + 6;
}

/**
 * Draw the soft, pillowy snow ledge hugging the top edge of the prompt box.
 */
export function drawAccumulation(
  ctx: CanvasRenderingContext2D,
  field: AccumulationField,
  box: BoxRect
): void {
  const { heights, samples, boxWidth } = field;
  if (samples < 2) return;

  const step = boxWidth / (samples - 1);
  const maxH = 38;
  const lipOffset = 3.5; // tiny soft lip overlapping the top border of the box

  ctx.save();

  // Build smooth quadratic path for the snow top profile
  ctx.beginPath();
  const startX = box.x + 2;
  const startY = box.y + lipOffset;
  ctx.moveTo(startX, startY);

  const firstY = box.y - heights[0];
  ctx.quadraticCurveTo(box.x + 1, box.y - heights[0] * 0.35, box.x + 3, firstY);

  for (let i = 1; i < samples - 1; i++) {
    const px = box.x + i * step;
    const py = box.y - heights[i];
    const nx = box.x + (i + 1) * step;
    const ny = box.y - heights[i + 1];
    ctx.quadraticCurveTo(px, py, (px + nx) * 0.5, (py + ny) * 0.5);
  }

  const lastX = box.x + boxWidth - 3;
  const lastY = box.y - heights[samples - 1];
  ctx.quadraticCurveTo(box.x + boxWidth - 1, box.y - heights[samples - 1] * 0.35, lastX, lastY);
  ctx.lineTo(box.x + boxWidth - 2, startY);

  // Softly undulating lower lip overlapping the top edge of the dark prompt box
  for (let i = samples - 2; i >= 1; i -= 4) {
    const px = box.x + i * step;
    const drape =
      1.8 +
      Math.max(0, Math.sin(i * 0.24 + field.seed) * 1.9 + Math.cos(i * 0.11) * 0.9) *
        Math.min(1, heights[i] / 8);
    ctx.lineTo(px, box.y + drape);
  }
  ctx.closePath();

  // Soft contact shadow right below the lip onto the box
  ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;

  const grad = ctx.createLinearGradient(0, box.y - maxH * 0.55, 0, box.y + 6);
  grad.addColorStop(0, '#f4f7fb');
  grad.addColorStop(0.58, '#e3e9f2');
  grad.addColorStop(1, '#c5cfdd');
  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp subtle top rim light without shadow
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.beginPath();
  ctx.moveTo(box.x + 3, firstY);
  for (let i = 1; i < samples - 1; i++) {
    const px = box.x + i * step;
    const py = box.y - heights[i];
    const nx = box.x + (i + 1) * step;
    const ny = box.y - heights[i + 1];
    ctx.quadraticCurveTo(px, py, (px + nx) * 0.5, (py + ny) * 0.5);
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();
}
