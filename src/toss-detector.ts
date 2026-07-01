import type { CalibrationResult } from './calibration'

const MIN_FREEFALL_MS = 150
const G = 9.81

export type TossEvent =
  | { type: 'freefall-start' }
  | { type: 'caught'; heightM: number; airtimeMs: number }
  | { type: 'dropped'; airtimeMs: number }

type State = 'idle' | 'freefall'

function magnitude(x: number, y: number, z: number): number {
  return Math.sqrt(x * x + y * y + z * z)
}

function airtimeToHeight(ms: number): number {
  const t = ms / 1000
  return 0.5 * G * (t / 2) ** 2
}

export class TossDetector {
  private state: State = 'idle'
  private freefallStartTime = 0
  private config: CalibrationResult
  private listener: ((e: TossEvent) => void) | null = null
  private motionHandler: ((e: DeviceMotionEvent) => void) | null = null

  constructor(config: CalibrationResult) {
    this.config = config
  }

  start(listener: (e: TossEvent) => void): void {
    this.listener = listener
    this.motionHandler = this.handleMotion.bind(this)
    window.addEventListener('devicemotion', this.motionHandler)
  }

  stop(): void {
    if (this.motionHandler) {
      window.removeEventListener('devicemotion', this.motionHandler)
      this.motionHandler = null
    }
    this.listener = null
    this.state = 'idle'
  }

  private handleMotion(e: DeviceMotionEvent): void {
    const g = e.accelerationIncludingGravity
    if (!g || g.x === null || g.y === null || g.z === null) return

    const accel = magnitude(g.x, g.y, g.z)
    const now = performance.now()

    if (this.state === 'idle') {
      if (accel < this.config.freefallThreshold) {
        this.state = 'freefall'
        this.freefallStartTime = now
        this.emit({ type: 'freefall-start' })
      }
    } else if (this.state === 'freefall') {
      const airtimeMs = now - this.freefallStartTime

      if (accel > this.config.catchThreshold) {
        this.state = 'idle'
        if (airtimeMs >= MIN_FREEFALL_MS) {
          this.emit({ type: 'caught', heightM: airtimeToHeight(airtimeMs), airtimeMs })
        } else {
          // too short to be a real toss — reset silently
        }
      } else if (accel > this.config.freefallThreshold * 3 && airtimeMs >= MIN_FREEFALL_MS) {
        // acceleration returned to normal range without a catch spike — likely a drop
        this.state = 'idle'
        this.emit({ type: 'dropped', airtimeMs })
      }
    }
  }

  private emit(event: TossEvent): void {
    this.listener?.(event)
  }
}
