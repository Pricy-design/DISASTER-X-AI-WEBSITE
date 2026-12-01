import { describe, expect, it } from 'vitest';
import {
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  sanitizeInputText,
  validateCoordinates,
  validateMediaFile,
} from '../utils/validation';

describe('validateMediaFile', () => {
  it('accepts valid JPEG, PNG, and WebP images within size limits', () => {
    expect(
      validateMediaFile({ name: 'drone_frame.jpg', type: 'image/jpeg', size: 1024 * 500 })
    ).toEqual({ valid: true, mediaType: 'image' });

    expect(
      validateMediaFile({ name: 'orthomosaic.png', type: 'image/png', size: 2 * 1024 * 1024 })
    ).toEqual({ valid: true, mediaType: 'image' });
  });

  it('accepts valid MP4 and WebM videos within size limits', () => {
    expect(
      validateMediaFile({ name: 'uav_flight.mp4', type: 'video/mp4', size: 10 * 1024 * 1024 })
    ).toEqual({ valid: true, mediaType: 'video' });
  });

  it('rejects empty 0-byte files', () => {
    const res = validateMediaFile({ name: 'empty.jpg', type: 'image/jpeg', size: 0 });
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/empty/i);
  });

  it('rejects unsupported executable or script MIME types', () => {
    const res = validateMediaFile({
      name: 'payload.html',
      type: 'text/html',
      size: 1024,
    });
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/Unsupported file type/i);
  });

  it('rejects oversized images and videos', () => {
    const bigImg = validateMediaFile({
      name: 'huge.png',
      type: 'image/png',
      size: MAX_IMAGE_BYTES + 1,
    });
    expect(bigImg.valid).toBe(false);
    expect(bigImg.error).toMatch(/15 MB/);

    const bigVid = validateMediaFile({
      name: 'huge.mp4',
      type: 'video/mp4',
      size: MAX_VIDEO_BYTES + 1,
    });
    expect(bigVid.valid).toBe(false);
    expect(bigVid.error).toMatch(/80 MB/);
  });
});

describe('validateCoordinates', () => {
  it('accepts valid WGS84 latitude and longitude values', () => {
    expect(validateCoordinates('29.7342', '-95.3184')).toEqual({
      valid: true,
      lat: 29.7342,
      lng: -95.3184,
    });
  });

  it('rejects out-of-range latitude and longitude or non-numeric strings', () => {
    expect(validateCoordinates('95.5', '-95.3').valid).toBe(false);
    expect(validateCoordinates('29.7', '190.1').valid).toBe(false);
    expect(validateCoordinates('abc', '-95.3').valid).toBe(false);
  });
});

describe('sanitizeInputText', () => {
  it('strips angle brackets and control characters and caps length', () => {
    expect(sanitizeInputText('  <script>Sector A\u0007  ', 20)).toBe('scriptSector A');
    expect(sanitizeInputText('A'.repeat(100), 10)).toHaveLength(10);
  });
});
