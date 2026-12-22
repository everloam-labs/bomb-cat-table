export interface SpreadSize {
  compact: boolean;
  width: number;
  travel: number;
  start: number;
  stockY: number;
  scale: number;
}

export function clamp(value: number): number;
export function smooth(value: number): number;
export interface SpreadPose {
  x: number;
  y: number;
  angle: number;
  zoom: number;
}
export function spreadPose(
  size: SpreadSize,
  target: number,
  sweep: number,
  home?: SpreadPose,
): SpreadPose;
