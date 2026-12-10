export const motion = {
  duration: {
    instant: 96,
    fast: 180,
    base: 260,
    deliberate: 420,
    entrance: 680,
  },
  ease: {
    press: 'cubic-bezier(0.22, 1, 0.36, 1)',
    calm: 'cubic-bezier(0.33, 1, 0.68, 1)',
    settle: 'cubic-bezier(0.16, 1, 0.3, 1)',
  },
  spring: {
    damping: 24,
    stiffness: 260,
    mass: 0.8,
  },
  pressScale: 0.975,
  hoverLift: -2,
  ambientDistance: 6,
  intensity: 1,
  heroParallax: {
    x: 5,
    y: 4,
    sceneX: -3,
    sceneY: -2,
  },
} as const
