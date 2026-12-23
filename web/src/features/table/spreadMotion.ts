import { spreadPose, type SpreadPose, type SpreadSize } from '../../../../shared/spread-motion.mjs';
export {
  spreadPose,
  discardLayout,
  clamp,
  smooth,
  type SpreadPose,
  type SpreadSize,
} from '../../../../shared/spread-motion.mjs';

export function spreadTransform(
  size: SpreadSize,
  target: number,
  sweep: number,
  lift = 0,
  home?: SpreadPose,
) {
  const { x, y, angle, zoom } = spreadPose(size, target, sweep, home);
  return `translate3d(${x}px, ${y}px, 0) rotate(${angle}deg) translateY(${-lift}%) scale(${zoom})`;
}
