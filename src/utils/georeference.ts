import { BoundingBox, CameraOrientationMetadata } from '../types/disaster';

export interface GeoProjectionResult {
  lat: number;
  lng: number;
  method: 'Camera Footprint Projection' | 'Fallback Sector Offset';
}

/**
 * Projects a normalized bounding box center (0-100% frame coordinates) into WGS84
 * latitude/longitude around the UAV GNSS antenna position using AGL altitude,
 * camera horizontal field of view (or focalLengthMm + sensorWidthMm), and yaw heading.
 */
export function projectBoundingBoxToGeo(params: {
  bbox: BoundingBox;
  centerLat: number;
  centerLng: number;
  altitudeMeters: number | null;
  cameraOrientation: CameraOrientationMetadata;
  fallbackOffsetScale?: number;
}): GeoProjectionResult {
  const { bbox, centerLat, centerLng, altitudeMeters, cameraOrientation } = params;
  const cxNorm = (bbox.x + bbox.w / 2 - 50) / 50; // -1 (left) to +1 (right)
  const cyNorm = (50 - (bbox.y + bbox.h / 2)) / 50; // +1 (top) to -1 (bottom)

  // Determine horizontal FOV from explicit fovDeg or focalLengthMm + sensorWidthMm
  let hfovDeg = cameraOrientation.fovDeg;
  if (
    (hfovDeg === null || hfovDeg <= 0) &&
    cameraOrientation.focalLengthMm &&
    cameraOrientation.sensorWidthMm &&
    cameraOrientation.focalLengthMm > 0
  ) {
    hfovDeg =
      (2 * Math.atan(cameraOrientation.sensorWidthMm / (2 * cameraOrientation.focalLengthMm)) * 180) /
      Math.PI;
  }

  if (altitudeMeters !== null && altitudeMeters > 0 && hfovDeg !== null && hfovDeg > 0 && hfovDeg < 170) {
    // Clamp orbital altitude to effective swath scale if satellite sample is passed
    const effectiveAltM = altitudeMeters > 20000 ? 1200 : altitudeMeters;
    const pitchRad =
      cameraOrientation.pitchDeg !== null
        ? Math.max(0.25, Math.abs((cameraOrientation.pitchDeg * Math.PI) / 180))
        : Math.PI / 2;
    const slantRangeM = effectiveAltM / Math.sin(pitchRad);

    const halfWidthM = slantRangeM * Math.tan(((hfovDeg / 2) * Math.PI) / 180);
    const halfHeightM = halfWidthM * (9 / 16); // 16:9 standard UAV sensor aspect

    const localEastM = cxNorm * halfWidthM;
    const localNorthM = cyNorm * halfHeightM;

    const yawRad = ((cameraOrientation.yawDeg ?? 0) * Math.PI) / 180;
    const rotatedEastM = localEastM * Math.cos(yawRad) + localNorthM * Math.sin(yawRad);
    const rotatedNorthM = -localEastM * Math.sin(yawRad) + localNorthM * Math.cos(yawRad);

    const dLat = rotatedNorthM / 111320;
    const cosLat = Math.max(0.1, Math.cos((centerLat * Math.PI) / 180));
    const dLng = rotatedEastM / (111320 * cosLat);

    return {
      lat: Number((centerLat + dLat).toFixed(6)),
      lng: Number((centerLng + dLng).toFixed(6)),
      method: 'Camera Footprint Projection',
    };
  }

  // Fallback planar offset when camera altitude/FOV are unavailable
  const scale = params.fallbackOffsetScale ?? 0.0018;
  return {
    lat: Number((centerLat + cyNorm * scale).toFixed(6)),
    lng: Number((centerLng + cxNorm * scale).toFixed(6)),
    method: 'Fallback Sector Offset',
  };
}
