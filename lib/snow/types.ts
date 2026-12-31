export interface BoxRect {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}

export interface SnowFlake {
  x: number;
  y: number;
  radius: number;
  opacity: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  windFactor: number;
}

export interface SplashParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  opacity: number;
  life: number;
  maxLife: number;
  kind: 'splash' | 'chunk' | 'sparkle';
  rotation: number;
  vRot: number;
}

export interface SnowBall {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rotation: number;
  vRot: number;
  held: boolean;
  settled: boolean;
  /** How long the ball has stayed almost stationary (seconds) */
  restTime: number;
  /** If stacked on another ball, reference to the ball below */
  stackedOnId: number | null;
  /** Subtle squash factor on impact (1 = round) */
  squash: number;
  /** Last horizontal sweep position while held, used to grow while sweeping snow */
  lastSweepX: number;
  lastSweepY: number;
  /** Whether the ball was thrown fast enough to burst a snowman */
  throwSpeed: number;
  /** Subtle color temperature variation */
  shade: number;
  /** Age in seconds */
  age: number;
}

export interface Snowman {
  id: number;
  /** Horizontal offset relative to prompt box left edge (0..box.width) */
  relX: number;
  /** Radii from bottom to top */
  radii: [number, number, number];
  /** Scarf palette */
  scarfColor: string;
  scarfAccent: string;
  /** Which side the carrot nose points (-1 left, 1 right) */
  facing: -1 | 1;
  /** Spring wobble angle (radians) and angular velocity */
  tilt: number;
  tiltVel: number;
  /** Scale-in animation progress (0..1) for newly built snowmen */
  buildProgress: number;
  /** Phase for gentle scarf sway */
  phase: number;
  /** Subtle snow hat/tilt variation */
  hatStyle?: 'none' | 'beanie' | 'tophat';
}

export interface AccumulationField {
  /** Number of horizontal samples across the prompt box top */
  samples: number;
  /** Height of snow in CSS pixels above the box top edge */
  heights: Float32Array;
  /** Current horizontal span matching the box width */
  boxWidth: number;
  /** Corner radius of the box so the ledge tapers nicely at rounded corners */
  cornerRadius: number;
  /** Subtle seed phase for organic shading */
  seed: number;
}

export type CursorMode = 'default' | 'open' | 'closed';

export interface PointerSample {
  x: number;
  y: number;
  t: number;
}

export interface PointerDragState {
  pointerId: number | null;
  active: boolean;
  ballId: number | null;
  originX: number;
  originY: number;
  currentX: number;
  currentY: number;
  samples: PointerSample[];
  cursor: CursorMode;
}

export interface SnowWorldState {
  viewportWidth: number;
  viewportHeight: number;
  box: BoxRect | null;
  flakes: SnowFlake[];
  particles: SplashParticle[];
  balls: SnowBall[];
  snowmen: Snowman[];
  accumulation: AccumulationField;
  pointer: PointerDragState;
  time: number;
  windBase: number;
  reducedMotion: boolean;
  nextBallId: number;
  nextSnowmanId: number;
  onSnowmanBuilt?: (totalCount: number) => void;
  onSnowmanBurst?: () => void;
}
