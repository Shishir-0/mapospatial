/**
 * Central deterministic timeline for the Mapo Spatial Cinematic LiDAR Brand Intro.
 * All visuals (3D sensor, rays, point-cloud, SVG scan mask) and Web Audio events
 * subscribe to this single timeline to guarantee exact synchronization—including
 * the strict 400ms Brand Reveal Hold prior to the homepage transition.
 */

export const INTRO_TIMING = {
  // Scene 01: Initial Sensor Activation
  SENSOR_START: 0.0,
  SENSOR_SETTLED: 0.7,

  // Scene 02: Precision LiDAR Scanning & Spatial Grid
  SCAN_RAYS_START: 0.7,
  GRID_START: 0.95,
  SCAN_RAYS_FULL: 2.0,

  // Scene 03: Bottom-to-Top Brand Point-Cloud Reconstruction
  RECONSTRUCT_START: 2.0,
  RECONSTRUCT_END: 4.1, // Completed wordmark + final audio signature at 4.10s

  // Strict 400ms Brand Reveal Hold (4.10s -> 4.50s)
  HOLD_START: 4.1,
  HOLD_DURATION: 0.4, // Exactly 400 milliseconds
  HOLD_END: 4.5,

  // Scene 04: Seamless White-Space Exit Transition into Homepage
  EXIT_START: 4.5,
  TOTAL_DURATION: 5.5,
} as const;

export const INTRO_COLORS = {
  bgPureWhite: '#FFFFFF',
  royalBlue: '#173A8A',
  secondaryBlue: '#2455B8',
  electricBlue: '#3478F6',
  lightBlue: '#8CB8FF',
  subtleGlow: '#DCEAFF',
  neutralSurface: '#F5F8FC',
} as const;

export const INTRO_SESSION_KEY = 'mapo_lidar_intro_seen';
export const INTRO_AUDIO_PREF_KEY = 'mapo_lidar_intro_audio';

export function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function rangeProgress(time: number, start: number, end: number): number {
  if (end <= start) return time >= end ? 1 : 0;
  return clamp01((time - start) / (end - start));
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeOutExpo(t: number): number {
  const x = clamp01(t);
  return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}
