const STORAGE_KEY = 'toss-me-calibration'
const SAMPLE_DURATION_MS = 2500
const G = 9.81

export interface CalibrationResult {
  freefallThreshold: number
  catchThreshold: number
}

export function loadCalibration(): CalibrationResult | null {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as CalibrationResult
  } catch {
    return null
  }
}

export function saveCalibration(result: CalibrationResult): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(result))
}

export function clearCalibration(): void {
  localStorage.removeItem(STORAGE_KEY)
}

function magnitude(x: number, y: number, z: number): number {
  return Math.sqrt(x * x + y * y + z * z)
}

export function runCalibration(
  onProgress: (secondsLeft: number) => void,
): Promise<CalibrationResult> {
  return new Promise((resolve, reject) => {
    const samples: number[] = []
    const intervalMs = 16
    let elapsed = 0

    const tick = (e: DeviceMotionEvent) => {
      const g = e.accelerationIncludingGravity
      if (!g || g.x === null || g.y === null || g.z === null) return
      samples.push(magnitude(g.x, g.y, g.z))
    }

    window.addEventListener('devicemotion', tick)

    const timer = setInterval(() => {
      elapsed += intervalMs
      const secondsLeft = Math.ceil((SAMPLE_DURATION_MS - elapsed) / 1000)
      onProgress(secondsLeft)

      if (elapsed >= SAMPLE_DURATION_MS) {
        clearInterval(timer)
        window.removeEventListener('devicemotion', tick)

        if (samples.length < 10) {
          reject(new Error('Not enough samples — is motion available?'))
          return
        }

        const mean = samples.reduce((a, b) => a + b, 0) / samples.length
        const variance = samples.reduce((a, b) => a + (b - mean) ** 2, 0) / samples.length
        const stddev = Math.sqrt(variance)

        const result: CalibrationResult = {
          freefallThreshold: Math.max(0, mean - 4 * stddev),
          catchThreshold: mean + 1.5 * G,
        }

        saveCalibration(result)
        resolve(result)
      }
    }, intervalMs)
  })
}
