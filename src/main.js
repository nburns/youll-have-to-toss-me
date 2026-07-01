import './style.css';
import { runCalibration, loadCalibration, clearCalibration } from './calibration';
import { TossDetector } from './toss-detector';
// ---- State ----
let detector = null;
let sessionBest = 0;
let sessionTosses = 0;
let sessionDrops = 0;
let useFeet = false;
// ---- DOM ----
const app = document.getElementById('app');
app.innerHTML = `
  <div class="screen" id="screen-permission">
    <p class="subtitle">How high can you toss your phone?</p>
    <button class="btn" id="btn-permission">Get Started</button>
  </div>

  <div class="screen hidden" id="screen-calibration">
    <p class="label">Calibrate</p>
    <p class="subtitle">Place your phone on a flat surface, then tap Start.</p>
    <button class="btn" id="btn-calibrate-start">Start</button>
  </div>

  <div class="screen hidden" id="screen-calibrating">
    <p class="label">Hold still...</p>
    <div class="big-number accent" id="calibrate-countdown">3</div>
  </div>

  <div class="screen hidden" id="screen-ready">
    <div class="big-number dim">—</div>
    <p class="subtitle" id="ready-hint">Toss your phone</p>
    <div class="stats-row">
      <span><strong id="stat-best">—</strong>Best</span>
      <span><strong id="stat-tosses">0</strong>Tosses</span>
      <span><strong id="stat-drops">0</strong>Drops</span>
    </div>
    <button class="btn-link" id="btn-unit-toggle">Switch to ft</button>
  </div>

  <div class="screen hidden" id="screen-in-air">
    <div class="big-number accent">↑</div>
  </div>

  <div class="screen hidden" id="screen-result">
    <div class="big-number" id="result-number">
      <span id="result-value">0.00</span><span class="unit" id="result-unit">m</span>
    </div>
    <p class="subtitle" id="result-sub"></p>
    <button class="btn" id="btn-toss-again">Again</button>
  </div>

  <div class="screen hidden" id="screen-unsupported">
    <p class="label">Not Supported</p>
    <p class="subtitle">This app requires a phone with an accelerometer.</p>
  </div>

  <button class="recalibrate" id="btn-recalibrate">Recalibrate</button>
`;
// ---- Screen management ----
function show(id) {
    document.querySelectorAll('.screen').forEach(el => el.classList.add('hidden'));
    document.getElementById(id).classList.remove('hidden');
}
// ---- Helpers ----
function formatHeight(m) {
    return useFeet ? (m * 3.28084).toFixed(2) : m.toFixed(2);
}
function unit() {
    return useFeet ? 'ft' : 'm';
}
function updateStats() {
    document.getElementById('stat-best').textContent =
        sessionBest > 0 ? `${formatHeight(sessionBest)}${unit()}` : '—';
    document.getElementById('stat-tosses').textContent = String(sessionTosses);
    document.getElementById('stat-drops').textContent = String(sessionDrops);
}
// ---- Permission ----
async function requestPermission() {
    if (typeof DeviceMotionEvent === 'undefined')
        return false;
    const dme = DeviceMotionEvent;
    if (typeof dme.requestPermission === 'function') {
        return (await dme.requestPermission()) === 'granted';
    }
    return true;
}
// ---- Detector ----
function startDetector(calibration) {
    detector?.stop();
    detector = new TossDetector(calibration);
    detector.start(event => {
        if (event.type === 'freefall-start') {
            show('screen-in-air');
        }
        else if (event.type === 'caught') {
            sessionTosses++;
            if (event.heightM > sessionBest)
                sessionBest = event.heightM;
            document.getElementById('result-number').style.color = '';
            document.getElementById('result-value').textContent = formatHeight(event.heightM);
            document.getElementById('result-unit').textContent = unit();
            document.getElementById('result-sub').textContent =
                event.heightM >= sessionBest ? 'New best!' : `Best: ${formatHeight(sessionBest)}${unit()}`;
            updateStats();
            show('screen-result');
        }
        else if (event.type === 'dropped') {
            sessionDrops++;
            document.getElementById('result-number').style.color = 'var(--danger)';
            document.getElementById('result-value').textContent = '—';
            document.getElementById('result-unit').textContent = '';
            document.getElementById('result-sub').textContent =
                sessionBest > 0 ? `Best: ${formatHeight(sessionBest)}${unit()}` : '';
            updateStats();
            show('screen-result');
        }
    });
}
// ---- Init ----
async function init() {
    if (typeof DeviceMotionEvent === 'undefined') {
        show('screen-unsupported');
        return;
    }
    if (!(await requestPermission())) {
        show('screen-unsupported');
        return;
    }
    const calibration = loadCalibration();
    if (calibration) {
        startDetector(calibration);
        updateStats();
        show('screen-ready');
    }
    else {
        show('screen-calibration');
    }
}
// ---- Buttons ----
document.getElementById('btn-permission').addEventListener('click', init);
document.getElementById('btn-calibrate-start').addEventListener('click', async () => {
    show('screen-calibrating');
    try {
        const calibration = await runCalibration(s => {
            document.getElementById('calibrate-countdown').textContent = String(s);
        });
        startDetector(calibration);
        updateStats();
        show('screen-ready');
    }
    catch {
        show('screen-calibration');
    }
});
document.getElementById('btn-toss-again').addEventListener('click', () => {
    updateStats();
    show('screen-ready');
});
document.getElementById('btn-unit-toggle').addEventListener('click', () => {
    useFeet = !useFeet;
    document.getElementById('btn-unit-toggle').textContent = useFeet ? 'Switch to m' : 'Switch to ft';
    updateStats();
});
document.getElementById('btn-recalibrate').addEventListener('click', () => {
    detector?.stop();
    detector = null;
    clearCalibration();
    show('screen-calibration');
});
// ---- Boot ----
const dme = DeviceMotionEvent;
if (typeof dme.requestPermission === 'function') {
    show('screen-permission');
}
else {
    init();
}
