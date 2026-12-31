import { getSnowSurfaceY } from './accumulation';
import type { AccumulationField, BoxRect, SnowBall, Snowman } from './types';

const SCARF_PALETTES: Array<[string, string]> = [
  ['#c95c48', '#e58f7c'], // warm terracotta rust
  ['#4e7d9a', '#8cb5cf'], // muted winter slate blue
  ['#5b8466', '#92ba9c'], // pine sage
  ['#b8883e', '#e1bd78'], // cozy ochre mustard
  ['#8c5a6d', '#c496a8'], // dusty berry
];

/**
 * Create 4 small snowmen of different sizes standing on the ledge on both sides of the greeting.
 */
export function createInitialSnowmen(boxWidth: number): Snowman[] {
  const specs: Array<{
    frac: number;
    radii: [number, number, number];
    palette: number;
    facing: -1 | 1;
    hatStyle?: Snowman['hatStyle'];
  }> = [
    { frac: 0.11, radii: [13, 9.5, 6.8], palette: 0, facing: 1, hatStyle: 'beanie' },
    { frac: 0.21, radii: [9.5, 7, 5.2], palette: 1, facing: 1, hatStyle: 'none' },
    { frac: 0.80, radii: [11.5, 8.5, 6.1], palette: 2, facing: -1, hatStyle: 'none' },
    { frac: 0.90, radii: [14, 10.2, 7.2], palette: 3, facing: -1, hatStyle: 'tophat' },
  ];

  return specs.map((spec, idx) => {
    const [scarfColor, scarfAccent] = SCARF_PALETTES[spec.palette % SCARF_PALETTES.length];
    return {
      id: idx + 1,
      relX: Math.max(26, Math.min(boxWidth - 26, boxWidth * spec.frac)),
      radii: spec.radii,
      scarfColor,
      scarfAccent,
      facing: spec.facing,
      tilt: 0,
      tiltVel: 0,
      buildProgress: 1,
      phase: idx * 1.45,
      hatStyle: spec.hatStyle ?? 'none',
    };
  });
}

export function createSnowmanFromStack(
  id: number,
  relX: number,
  radii: [number, number, number],
  facing: -1 | 1
): Snowman {
  const palette = SCARF_PALETTES[id % SCARF_PALETTES.length];
  return {
    id,
    relX,
    radii,
    scarfColor: palette[0],
    scarfAccent: palette[1],
    facing,
    tilt: 0,
    tiltVel: (Math.random() - 0.5) * 0.8,
    buildProgress: 0.08,
    phase: Math.random() * Math.PI * 2,
    hatStyle: Math.random() < 0.45 ? 'beanie' : 'none',
  };
}

/**
 * Compute world bounding circle / hit box center and radius for a snowman.
 */
export function getSnowmanMetrics(
  snowman: Snowman,
  box: BoxRect,
  accumulation: AccumulationField
): { x: number; baseY: number; topY: number; totalHeight: number; centerY: number } {
  const x = box.x + snowman.relX;
  const baseY = getSnowSurfaceY(accumulation, box, x) + 2;
  const [r0, r1, r2] = snowman.radii;
  const totalHeight = r0 * 1.78 + r1 * 1.45 + r2 * 1.5;
  const topY = baseY - totalHeight;
  return {
    x,
    baseY,
    topY,
    totalHeight,
    centerY: baseY - totalHeight * 0.48,
  };
}

export function isPointOverSnowman(
  snowman: Snowman,
  box: BoxRect,
  accumulation: AccumulationField,
  worldX: number,
  worldY: number,
  pad = 8
): boolean {
  const m = getSnowmanMetrics(snowman, box, accumulation);
  const maxR = snowman.radii[0] + pad;
  return (
    worldX >= m.x - maxR &&
    worldX <= m.x + maxR &&
    worldY >= m.topY - pad &&
    worldY <= m.baseY + 6
  );
}

/**
 * Draw a single shaded snowball with soft winter rim light.
 */
export function drawSnowball(
  ctx: CanvasRenderingContext2D,
  ball: SnowBall,
  surfaceY?: number
): void {
  const r = Math.max(2, ball.radius);
  ctx.save();

  // Contact shadow when near a surface
  if (surfaceY !== undefined) {
    const dist = Math.max(0, surfaceY - (ball.y + r));
    if (dist < 26) {
      const alpha = (1 - dist / 26) * 0.34;
      const shadowW = r * (0.85 + dist * 0.015);
      ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
      ctx.beginPath();
      ctx.ellipse(ball.x, surfaceY + 1, shadowW, Math.max(2, r * 0.22), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.translate(ball.x, ball.y);
  const scaleX = ball.squash > 1 ? ball.squash : 1 + (1 - ball.squash) * 0.55;
  const scaleY = ball.squash > 1 ? 1 / ball.squash : ball.squash;
  ctx.scale(scaleX, scaleY);
  ctx.rotate(ball.rotation);

  // Soft outer glow when held
  if (ball.held) {
    ctx.shadowColor = 'rgba(220, 232, 248, 0.28)';
    ctx.shadowBlur = 10;
  }

  const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.34, r * 0.12, 0, 0, r * 1.04);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.55, '#e7edf5');
  grad.addColorStop(1, '#bcc7d6');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;

  // Subtle snow texture speckles
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.beginPath();
  ctx.arc(-r * 0.22, -r * 0.28, Math.max(0.8, r * 0.11), 0, Math.PI * 2);
  ctx.arc(r * 0.28, -r * 0.1, Math.max(0.7, r * 0.08), 0, Math.PI * 2);
  ctx.fill();

  // Subtle rim highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.5, -Math.PI * 0.9, -Math.PI * 0.15);
  ctx.stroke();

  ctx.restore();
}

function drawShadedSphere(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number
): void {
  const grad = ctx.createRadialGradient(x - r * 0.34, y - r * 0.32, r * 0.08, x, y, r * 1.05);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.56, '#e6ecf4');
  grad.addColorStop(1, '#b8c4d4');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Draw a complete snowman standing on the snow ledge with dot eyes, carrot nose, scarf, and stick arms.
 */
export function drawSnowman(
  ctx: CanvasRenderingContext2D,
  snowman: Snowman,
  box: BoxRect,
  accumulation: AccumulationField,
  time: number
): void {
  const [r0, r1, r2] = snowman.radii;
  const x = box.x + snowman.relX;
  const baseY = getSnowSurfaceY(accumulation, box, x) + 2;

  // Gentle spring pop-in when freshly built
  const bp = Math.min(1, Math.max(0, snowman.buildProgress));
  const easeScale =
    bp < 1
      ? 1 + Math.sin(bp * Math.PI) * 0.14 * (1 - bp) * 1.8 - (1 - bp) * 0.55
      : 1;

  ctx.save();

  // Ground contact shadow on the snow ledge
  ctx.fillStyle = 'rgba(18, 22, 30, 0.24)';
  ctx.beginPath();
  ctx.ellipse(x, baseY + 0.5, r0 * 0.95 * easeScale, Math.max(2, r0 * 0.22), 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(x, baseY);
  ctx.rotate(snowman.tilt);
  ctx.scale(easeScale, easeScale);

  const y0 = -r0 * 0.85;
  const y1 = y0 - r0 * 0.78 - r1 * 0.68;
  const y2 = y1 - r1 * 0.78 - r2 * 0.72;

  // Stick arms that wave cutely from the shoulders
  const armBaseY = y1 - r1 * 0.12;
  ctx.strokeStyle = '#6c513e';
  ctx.lineWidth = Math.max(1.25, r1 * 0.14);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const armLen = r1 * 1.55;
  const leftWave = Math.sin(time * 2.8 + snowman.phase) * 0.22 - 0.08;
  const rightWave = Math.sin(time * 3.6 + snowman.phase + 0.9) * 0.34 - 0.16;

  // Left stick arm (pivots from shoulder)
  ctx.save();
  ctx.translate(-r1 * 0.78, armBaseY);
  ctx.rotate(leftWave);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-armLen * 0.85, -armLen * 0.55);
  ctx.moveTo(-armLen * 0.52, -armLen * 0.34);
  ctx.lineTo(-armLen * 0.72, -armLen * 0.76);
  ctx.moveTo(-armLen * 0.62, -armLen * 0.4);
  ctx.lineTo(-armLen * 1.0, -armLen * 0.26);
  ctx.stroke();
  ctx.restore();

  // Right stick arm (cheerful little wave)
  ctx.save();
  ctx.translate(r1 * 0.78, armBaseY);
  ctx.rotate(rightWave);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(armLen * 0.85, -armLen * 0.58);
  ctx.moveTo(armLen * 0.52, -armLen * 0.35);
  ctx.lineTo(armLen * 0.7, -armLen * 0.78);
  ctx.moveTo(armLen * 0.64, -armLen * 0.42);
  ctx.lineTo(armLen * 1.02, -armLen * 0.24);
  ctx.stroke();
  ctx.restore();

  // Bottom, middle, and head spheres
  drawShadedSphere(ctx, 0, y0, r0);
  drawShadedSphere(ctx, 0, y1, r1);

  // Subtle coal buttons on middle torso
  ctx.fillStyle = '#2c2f36';
  const btnR = Math.max(0.95, r1 * 0.13);
  ctx.beginPath();
  ctx.arc(snowman.facing * r1 * 0.08, y1 + r1 * 0.05, btnR, 0, Math.PI * 2);
  ctx.arc(snowman.facing * r1 * 0.1, y1 + r1 * 0.44, btnR * 0.9, 0, Math.PI * 2);
  ctx.fill();

  // Cozy knitted scarf around the neck
  const scarfY = y1 - r1 * 0.74;
  const sway = Math.sin(time * 1.8 + snowman.phase) * 1.5;

  // Dangling scarf tail
  ctx.fillStyle = snowman.scarfColor;
  ctx.beginPath();
  ctx.moveTo(snowman.facing * r1 * 0.26, scarfY + 0.8);
  ctx.quadraticCurveTo(
    snowman.facing * (r1 * 0.58 + sway * 0.5),
    scarfY + r1 * 0.75,
    snowman.facing * (r1 * 0.68 + sway),
    scarfY + r1 * 1.28
  );
  ctx.lineTo(snowman.facing * (r1 * 0.34 + sway), scarfY + r1 * 1.32);
  ctx.quadraticCurveTo(
    snowman.facing * (r1 * 0.28 + sway * 0.4),
    scarfY + r1 * 0.75,
    snowman.facing * r1 * 0.02,
    scarfY + 1.8
  );
  ctx.closePath();
  ctx.fill();

  // Scarf stripe accent
  ctx.strokeStyle = snowman.scarfAccent;
  ctx.lineWidth = Math.max(1, r1 * 0.16);
  ctx.beginPath();
  ctx.moveTo(snowman.facing * (r1 * 0.32 + sway * 0.85), scarfY + r1 * 1.1);
  ctx.lineTo(snowman.facing * (r1 * 0.63 + sway * 0.9), scarfY + r1 * 1.07);
  ctx.stroke();

  // Neck wrap band
  ctx.fillStyle = snowman.scarfColor;
  const scarfW = r2 * 1.95;
  const scarfH = Math.max(3.2, r2 * 0.52);
  ctx.beginPath();
  ctx.roundRect(-scarfW * 0.5, scarfY - scarfH * 0.5, scarfW, scarfH, scarfH * 0.45);
  ctx.fill();

  // Highlight stripe on neck band
  ctx.fillStyle = snowman.scarfAccent;
  ctx.beginPath();
  ctx.roundRect(
    -scarfW * 0.42,
    scarfY - scarfH * 0.18,
    scarfW * 0.84,
    scarfH * 0.24,
    scarfH * 0.12
  );
  ctx.fill();

  // Head
  drawShadedSphere(ctx, 0, y2, r2);

  // Dot eyes
  const eyeY = y2 - r2 * 0.16;
  const eyeSpacing = r2 * 0.34;
  const eyeOffset = snowman.facing * r2 * 0.14;
  const eyeR = Math.max(0.85, r2 * 0.13);
  ctx.fillStyle = '#1f2329';
  ctx.beginPath();
  ctx.arc(eyeOffset - eyeSpacing * 0.55, eyeY, eyeR, 0, Math.PI * 2);
  ctx.arc(eyeOffset + eyeSpacing * 0.55, eyeY, eyeR, 0, Math.PI * 2);
  ctx.fill();

  // Tapered orange carrot nose
  const noseStartX = snowman.facing * r2 * 0.16;
  const noseY = y2 + r2 * 0.08;
  const noseLen = r2 * 0.82;
  ctx.fillStyle = '#e57b30';
  ctx.beginPath();
  ctx.moveTo(noseStartX, noseY - Math.max(1.1, r2 * 0.19));
  ctx.lineTo(noseStartX + snowman.facing * noseLen, noseY + r2 * 0.06);
  ctx.lineTo(noseStartX, noseY + Math.max(1.1, r2 * 0.19));
  ctx.closePath();
  ctx.fill();

  // Subtle hat variants for personality
  if (snowman.hatStyle === 'beanie') {
    ctx.fillStyle = snowman.scarfColor;
    ctx.beginPath();
    ctx.arc(0, y2 - r2 * 0.36, r2 * 0.86, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eef2f7';
    ctx.beginPath();
    ctx.roundRect(-r2 * 0.92, y2 - r2 * 0.55, r2 * 1.84, Math.max(2.6, r2 * 0.36), r2 * 0.18);
    ctx.fill();
    // Pom-pom
    ctx.beginPath();
    ctx.arc(0, y2 - r2 * 1.28, Math.max(1.8, r2 * 0.28), 0, Math.PI * 2);
    ctx.fill();
  } else if (snowman.hatStyle === 'tophat') {
    ctx.fillStyle = '#2b2d32';
    ctx.beginPath();
    ctx.roundRect(-r2 * 0.98, y2 - r2 * 0.78, r2 * 1.96, Math.max(2.2, r2 * 0.26), 1.5);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-r2 * 0.62, y2 - r2 * 1.58, r2 * 1.24, r2 * 0.86, 1.5);
    ctx.fill();
    ctx.fillStyle = snowman.scarfColor;
    ctx.fillRect(-r2 * 0.62, y2 - r2 * 0.96, r2 * 1.24, Math.max(1.6, r2 * 0.22));
  }

  ctx.restore();
}
