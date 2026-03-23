import { SensorRegistry } from '../../src/sensors/registry.js';
import { SimulatedSensorProvider, sittingAccelGenerator } from '../../src/sensors/adapters/node/mock.js';

describe('SensorRegistry', () => {
  test('node platform starts with no sensors', async () => {
    const registry = new SensorRegistry('node');
    await registry.discover();
    expect(registry.available()).toHaveLength(0);
  });

  test('register adds custom sensor', () => {
    const registry = new SensorRegistry('node');
    const sensor = new SimulatedSensorProvider('accelerometer', { generator: sittingAccelGenerator, seed: 42 });
    registry.register('accelerometer', sensor);

    expect(registry.has('accelerometer')).toBe(true);
    expect(registry.get('accelerometer')).toBe(sensor);
  });

  test('get returns null for unknown sensor', () => {
    const registry = new SensorRegistry('node');
    expect(registry.get('nonexistent')).toBeNull();
  });

  test('available lists registered sensors', () => {
    const registry = new SensorRegistry('node');
    registry.register('accel', new SimulatedSensorProvider('accel', { generator: sittingAccelGenerator }));
    registry.register('gyro', new SimulatedSensorProvider('gyro', { generator: sittingAccelGenerator }));
    expect(registry.available()).toEqual(['accel', 'gyro']);
  });

  test('startAll starts all sensors', async () => {
    const registry = new SensorRegistry('node');
    const sensor = new SimulatedSensorProvider('accel', { generator: sittingAccelGenerator, seed: 42 });
    registry.register('accel', sensor);
    await registry.startAll();
    expect(sensor.running).toBe(true);
    registry.stopAll();
  });

  test('stopAll stops all sensors', async () => {
    const registry = new SensorRegistry('node');
    const sensor = new SimulatedSensorProvider('accel', { generator: sittingAccelGenerator, seed: 42 });
    registry.register('accel', sensor);
    await registry.startAll();
    registry.stopAll();
    expect(sensor.running).toBe(false);
  });

  test('auto platform detects node in test environment', () => {
    const registry = new SensorRegistry('auto');
    expect(registry.platform).toBe('node');
  });

  test('discover includes custom sensors', async () => {
    const registry = new SensorRegistry('node');
    registry.register('custom', new SimulatedSensorProvider('custom', { generator: sittingAccelGenerator }));
    const sensors = await registry.discover();
    expect(sensors.has('custom')).toBe(true);
  });
});
