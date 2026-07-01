const MIN_FREEFALL_MS = 150;
const G = 9.81;
function magnitude(x, y, z) {
    return Math.sqrt(x * x + y * y + z * z);
}
function airtimeToHeight(ms) {
    const t = ms / 1000;
    return 0.5 * G * (t / 2) ** 2;
}
export class TossDetector {
    constructor(config) {
        Object.defineProperty(this, "state", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 'idle'
        });
        Object.defineProperty(this, "freefallStartTime", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: 0
        });
        Object.defineProperty(this, "config", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: void 0
        });
        Object.defineProperty(this, "listener", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: null
        });
        Object.defineProperty(this, "motionHandler", {
            enumerable: true,
            configurable: true,
            writable: true,
            value: null
        });
        this.config = config;
    }
    start(listener) {
        this.listener = listener;
        this.motionHandler = this.handleMotion.bind(this);
        window.addEventListener('devicemotion', this.motionHandler);
    }
    stop() {
        if (this.motionHandler) {
            window.removeEventListener('devicemotion', this.motionHandler);
            this.motionHandler = null;
        }
        this.listener = null;
        this.state = 'idle';
    }
    handleMotion(e) {
        const g = e.accelerationIncludingGravity;
        if (!g || g.x === null || g.y === null || g.z === null)
            return;
        const accel = magnitude(g.x, g.y, g.z);
        const now = performance.now();
        if (this.state === 'idle') {
            if (accel < this.config.freefallThreshold) {
                this.state = 'freefall';
                this.freefallStartTime = now;
                this.emit({ type: 'freefall-start' });
            }
        }
        else if (this.state === 'freefall') {
            const airtimeMs = now - this.freefallStartTime;
            if (accel > this.config.catchThreshold) {
                this.state = 'idle';
                if (airtimeMs >= MIN_FREEFALL_MS) {
                    this.emit({ type: 'caught', heightM: airtimeToHeight(airtimeMs), airtimeMs });
                }
                else {
                    // too short to be a real toss — reset silently
                }
            }
            else if (accel > this.config.freefallThreshold * 3 && airtimeMs >= MIN_FREEFALL_MS) {
                // acceleration returned to normal range without a catch spike — likely a drop
                this.state = 'idle';
                this.emit({ type: 'dropped', airtimeMs });
            }
        }
    }
    emit(event) {
        this.listener?.(event);
    }
}
