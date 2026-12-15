import { describe, expect, it } from 'vitest';
import { validateTelemetryBundle } from './telemetryValidation';
import { buildDemoTelemetryBundle } from '../data/demoTelemetry';

describe('validateTelemetryBundle', () => {
  it('accepts a valid telemetry bundle and warns on low-confidence rallies', () => {
    const demo = buildDemoTelemetryBundle();
    const res = validateTelemetryBundle(demo);
    expect(res.valid).toBe(true);
    expect(res.errors).toEqual([]);
    expect(res.warnings.length).toBeGreaterThan(0);
    expect(res.bundle?.rallies.length).toBe(5);
  });

  it('rejects malformed payloads and wrong schema versions', () => {
    const bad = validateTelemetryBundle({ appName: 'Unknown', schemaVersion: 99 });
    expect(bad.valid).toBe(false);
    expect(bad.errors.length).toBeGreaterThan(0);

    const invalidCorners = validateTelemetryBundle({
      ...buildDemoTelemetryBundle(),
      calibration: {
        ...buildDemoTelemetryBundle().calibration,
        imageCornersPx: [[0, 0]],
      },
    });
    expect(invalidCorners.valid).toBe(false);
  });
});
