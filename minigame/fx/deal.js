'use strict';

// Use the shared deal order. Stagger the opponents within the gap between
// successive cards for the local hand so a full table takes the same time.
const GAP = 140,
  FLIGHT = 310,
  GATHER = 155,
  FLIP = 180,
  OPEN = 225;
const clamp = (p) => Math.min(1, Math.max(0, p));
const ease = (p) => p * p * (3 - 2 * p);
const mix = (a, b, p) => a + (b - a) * p;

function overlapDeal(plan, seats) {
  if (!plan.end) return plan;
  const steps = plan.steps.map((step) => ({
    ...step,
    delay: plan.steps[0].delay + step.card * GAP + Math.round((step.seat * GAP) / seats),
    duration: step.seat ? step.duration : FLIGHT,
  }));
  const end = plan.steps[0].delay + steps.at(-1).card * GAP + FLIGHT + GATHER + FLIP + OPEN;
  return { steps, end };
}

function openingPose(from, to, hand, i, count, elapsed, angle) {
  const fly = clamp((elapsed - i * GAP) / FLIGHT);
  const landed = elapsed - (count - 1) * GAP - FLIGHT;
  const gather = ease(clamp(landed / GATHER));
  const flip = clamp((landed - GATHER) / FLIP);
  const spread = ease(clamp((landed - GATHER - FLIP) / OPEN));
  const stack = gather * (1 - spread);
  const x = mix(from.x + from.width / 2, to.x + to.width / 2, ease(fly));
  const y = mix(from.y + from.height / 2, to.y + to.height / 2, ease(fly));
  const center = hand.x + hand.width / 2 + (i - (count - 1) / 2) * 1.8;
  const arc = Math.sin(Math.PI * fly);
  const width = mix(from.width, to.width, fly) * Math.max(0.04, Math.abs(Math.cos(flip * Math.PI)));
  const height = mix(from.height, to.height, fly) * (1 + arc * 0.05);
  return {
    rect: {
      x: mix(x, center, stack) - width / 2 + arc * (i - count / 2) * 8,
      y: y - height / 2 - arc * 32 - 7 * stack,
      width,
      height,
    },
    back: flip < 0.5,
    angle: mix(-0.03, angle, fly) * (1 - stack) + arc * 0.13,
  };
}

// Private peeks lift off from the same pile as the opening deal. The face
// becomes visible only after passing edge-on, and each slot lands independently.
function peekPose(from, to, index, elapsed) {
  const age = elapsed - index * GAP;
  if (age >= FLIGHT) return null;
  const t = clamp(age / FLIGHT);
  const travel = ease(t);
  const turn = clamp((age - FLIGHT + FLIP) / FLIP);
  const arc = Math.sin(t * Math.PI);
  return {
    x: mix(from.x + from.width / 2, to.x + to.width / 2, travel),
    y: mix(from.y + from.height / 2, to.y + to.height / 2, travel) - arc * 22,
    width: mix(from.width, to.width, travel) * Math.max(0.035, Math.abs(Math.cos(turn * Math.PI))),
    height: mix(from.height, to.height, travel) * (1 + arc * 0.045),
    back: turn < 0.5,
    angle: arc * 0.09 * Math.sign(to.x - from.x),
  };
}

module.exports = { overlapDeal, openingPose, peekPose };
