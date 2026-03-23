// ─── Performance Benchmarks ──────────────────────────────────────────
// Profiles every hot path and identifies optimization targets.

import { KalmanFilter, KalmanFilter1D } from '../src/math/kalman.js';
import { ExtendedKalmanFilter } from '../src/math/extendedKalman.js';
import { ComplementaryFilter } from '../src/math/complementaryFilter.js';
import { fft, autocorrelation, crossCorrelation } from '../src/math/dsp.js';
import { mean, variance, cv, computeStats, RollingWindow } from '../src/math/statistics.js';
import { IMUFusion } from '../src/fusion/imuFusion.js';
import { SensorFusionPipeline } from '../src/fusion/pipeline.js';
import { ContextDetector } from '../src/processors/ContextDetector.js';
import { AttentionEstimator } from '../src/processors/AttentionEstimator.js';
import { ArousalProxy } from '../src/processors/ArousalProxy.js';
import { EnvironmentMapper } from '../src/processors/EnvironmentMapper.js';
import { SimulatedSensorProvider, walkingAccelGenerator, walkingGyroGenerator } from '../src/sensors/adapters/node/mock.js';

function bench(name, fn, iterations = 10000) {
  // warmup
  for (let i = 0; i < 100; i++) fn();
  const start = performance.now();
  for (let i = 0; i < iterations; i++) fn();
  const elapsed = performance.now() - start;
  const perOp = (elapsed / iterations * 1000).toFixed(1); // µs
  console.log(`  ${name}: ${perOp} µs/op (${iterations} ops in ${elapsed.toFixed(1)}ms)`);
  return elapsed / iterations;
}

console.log('\n=== MATH PRIMITIVES ===');

bench('mean(100)', () => mean(Array.from({length:100}, (_,i) => i)));
bench('variance(100)', () => variance(Array.from({length:100}, (_,i) => i)));
bench('computeStats(100)', () => computeStats(Array.from({length:100}, (_,i) => i)), 5000);
bench('RollingWindow.push', () => {
  const w = new RollingWindow(100);
  for (let i = 0; i < 100; i++) w.push(i);
}, 5000);

console.log('\n=== KALMAN FILTERS ===');

bench('KalmanFilter1D.filter', () => {
  const kf = new KalmanFilter1D();
  for (let i = 0; i < 60; i++) kf.filter(Math.random());
}, 2000);

bench('KalmanFilter 2D predict+update', () => {
  const kf = new KalmanFilter({ stateSize:2, measurementSize:1, F:[1,0.1,0,1], H:[1,0], Q:[0.01,0,0,0.01], R:[1] });
  kf.predict(); kf.update([5]);
}, 10000);

bench('KalmanFilter 6D predict+update', () => {
  const I6 = Array(36).fill(0); for(let i=0;i<6;i++) I6[i*7]=1;
  const kf = new KalmanFilter({ stateSize:6, measurementSize:6, F:I6, H:I6, Q:I6.map(v=>v*0.01), R:I6 });
  kf.predict(); kf.update([1,2,3,4,5,6]);
});

console.log('\n=== DSP ===');

bench('fft(256)', () => fft(Array.from({length:256}, () => Math.random())), 5000);
bench('fft(1024)', () => fft(Array.from({length:1024}, () => Math.random())), 1000);
bench('autocorrelation(200, lag=10)', () => autocorrelation(Array.from({length:200}, () => Math.random()), 10), 5000);
bench('crossCorrelation(100, 100, maxLag=10)', () => {
  const a = Array.from({length:100}, () => Math.random());
  const b = Array.from({length:100}, () => Math.random());
  crossCorrelation(a, b, 10);
}, 2000);

console.log('\n=== FILTERS ===');

bench('ComplementaryFilter.update', () => {
  const cf = new ComplementaryFilter();
  cf.update({x:0,y:0,z:9.81}, {x:0.1,y:0,z:0}, 0.016);
});

bench('IMUFusion.update (60 samples)', () => {
  const imu = new IMUFusion();
  for (let i = 0; i < 60; i++) {
    imu.update({x:Math.random(),y:Math.random(),z:9.81+Math.random()}, {x:0.1,y:0,z:0}, i*16);
  }
}, 500);

console.log('\n=== PROCESSORS ===');

const accelData = new SimulatedSensorProvider('accelerometer', {generator: walkingAccelGenerator, seed:42}).generateSync(200);
const gyroData = new SimulatedSensorProvider('gyroscope', {generator: walkingGyroGenerator, seed:43}).generateSync(200);

bench('ContextDetector.update', () => {
  const d = new ContextDetector({holdMs:0});
  d.update({
    imu: {motionVariance: 0.5, stepFrequency: 2, gravityAxis: 'z', pitch:0, roll:0, pitchDeg:0, rollDeg:0},
    raw: {}, buffers: {accelerometer: accelData, gyroscope: gyroData, barometer: []},
    dt: 1/60, timestamp: Date.now(),
  }, 1/60);
}, 5000);

bench('AttentionEstimator.update', () => {
  const a = new AttentionEstimator();
  a.update({
    imu: {pitchDeg: 45, rollDeg: 0}, raw: {},
    buffers: {ambientLight: [{t:0, lux: 300}], proximity: [], touch: [{t:0, sensor:'touch', pressure:0.3}]},
    dt: 1/30, timestamp: Date.now(),
  }, 1/30);
}, 5000);

bench('ArousalProxy.update', () => {
  const p = new ArousalProxy();
  p.update({
    imu: null, raw: {},
    buffers: {touch: [{t:0, sensor:'touch', pressure: 0.3+Math.random()*0.2, velocityY: -200+Math.random()*100, iki: 150+Math.random()*50}]},
    dt: 1/60, timestamp: Date.now(),
  }, 1/60);
}, 5000);

console.log('\n=== FULL PIPELINE ===');

bench('Full pipeline tick (context+attention+arousal+environment)', () => {
  const pipeline = new SensorFusionPipeline({minConfidence: 0});
  const accel = new SimulatedSensorProvider('accelerometer', {generator: walkingAccelGenerator, seed:42});
  const gyro = new SimulatedSensorProvider('gyroscope', {generator: walkingGyroGenerator, seed:43});
  pipeline.registerSensor(accel);
  pipeline.registerSensor(gyro);
  pipeline.registerProcessor(new ContextDetector({holdMs:0}));
  pipeline.registerProcessor(new AttentionEstimator());
  pipeline.registerProcessor(new ArousalProxy());
  pipeline.registerProcessor(new EnvironmentMapper());
  accel.generateSync(200);
  gyro.generateSync(200);
  pipeline.tick();
}, 500);

console.log('\n=== THROUGHPUT ===');

// How many pipeline ticks per second?
const throughputPipeline = new SensorFusionPipeline({minConfidence: 0});
const tpAccel = new SimulatedSensorProvider('accelerometer', {generator: walkingAccelGenerator, seed:42});
const tpGyro = new SimulatedSensorProvider('gyroscope', {generator: walkingGyroGenerator, seed:43});
throughputPipeline.registerSensor(tpAccel);
throughputPipeline.registerSensor(tpGyro);
throughputPipeline.registerProcessor(new ContextDetector({holdMs:0}));
throughputPipeline.registerProcessor(new AttentionEstimator());
throughputPipeline.registerProcessor(new ArousalProxy());
throughputPipeline.registerProcessor(new EnvironmentMapper());
tpAccel.generateSync(500);
tpGyro.generateSync(500);
// warmup
for (let i = 0; i < 50; i++) throughputPipeline.tick();
const tpStart = performance.now();
const tpCount = 10000;
for (let i = 0; i < tpCount; i++) throughputPipeline.tick();
const tpElapsed = performance.now() - tpStart;
console.log(`  Pipeline throughput: ${(tpCount / tpElapsed * 1000).toFixed(0)} ticks/sec (${(tpElapsed/tpCount*1000).toFixed(1)} µs/tick)`);

console.log('\n--- BENCHMARK COMPLETE ---');
