export const limits = {
  source: 100 * 1024,
  heap: 32 * 1024 * 1024,
  stack: 48 * 1024,
  execution: 2000,
  watchdog: 3500,
  objects: 500,
  frames: 5000,
  logs: 200,
  records: 1800000,
} as const
