import { BoundingBox, CameraOrientationMetadata } from '../types/disaster';

export interface ProjectedCoordinateResult {
  lat: number;
  lng: number;
  offsetNorthMeters: number;
  offsetEastMeters: number;
  projectionBasis: string;
}

/**
 * Computes horizontal field of view in degrees from lens focal length & sensor width,
 * falling back to explicit FOV when intrinsics are unavailable.
 */
export function computeHorizontalFovDeg(camera: CameraOrientationMetadata): number | null {
  if (
    camera.focalLengthMm !== null &&
    camera.focalLengthMm !== undefined &&
    camera.focalLengthMm > 0 &&
    camera.sensorWidthMm !== null &&
    camera.sensorWidthMm !== undefined &&
    camera.sensorWidthMm > 0
  ) {
    const fovRad = 2 * Math.atan(camera.sensorWidthMm / (2 * camera.focalLengthMm));
    return Number(((fovRad * 180) / Math.PI).toFixed(1));
  }
  return camera.fovDeg ?? null;
}

/**
 * Projects a normalized bounding box (0..100%) from UAV frame space into WGS84 coordinates
 * using altitude above ground, camera yaw/pitch orientation, and horizontal FOV/intrinsics.
 */
export function projectBboxToLatLng(params: {
  centerLat: number;
  centerLng: number;
  altitudeMeters: number | null;
  camera: CameraOrientationMetadata;
  bbox: BoundingBox;
}): ProjectedCoordinateResult {
  const { centerLat, centerLng, altitudeMeters, camera, bbox } = params;

  // Normalized offset from image center (-0.5 .. +0.5)
  const normDx = (bbox.x + bbox.w / 2 - 50) / 100;
  const normDy = (50 - (bbox.y + bbox.h / 2)) / 100; // image top = forward (+Y)

  const effectiveAlt =
    altitudeMeters !== null && altitudeMeters > 0 && altitudeMeters < 50000
      ? altitudeMeters
      : 100;
  const fovDeg = computeHorizontalFovDeg(camera);
  const effectiveFovDeg = fovDeg !== null && fovDeg > 5 && fovDeg < 160 ? fovDeg : 78;

  const halfSwathMeters = effectiveAlt * Math.tan(((effectiveFovDeg / 2) * Math.PI) / 180);
  const groundWidthMeters = halfSwathMeters * 2;
  const groundHeightMeters = groundWidthMeters * (9 / 16);

  // Oblique pitch compensation: gently stretches forward-axis ground distance
  const pitchDeg = camera.pitchDeg ?? -90;
  const nadirAngleRad = Math.min((65 * Math.PI) / 180, Math.abs((-90 - pitchDeg) * (Math.PI / 180)));
  const obliqueFactor = 1 / Math.max(0.45, Math.cos(nadirAngleRad));

  const localRightMeters = normDx * groundWidthMeters;
  const localForwardMeters = normDy * groundHeightMeters * obliqueFactor;

  const yawRad = ((camera.yawDeg ?? 0) * Math.PI) / 180;
  const offsetEastMeters =
    localRightMeters * Math.cos(yawRad) + localForwardMeters * Math.sin(yawRad);
  const offsetNorthMeters =
    -localRightMeters * Math.sin(yawRad) + localForwardMeters * Math.cos(yawRad);

  const metersPerDegLat = 111320;
  const metersPerDegLng = Math.max(10000, 111320 * Math.cos((centerLat * Math.PI) / 180));

  const lat = Number((centerLat + offsetNorthMeters / metersPerDegLat).toFixed(5));
  const lng = Number((centerLng + offsetEastMeters / metersPerDegLng).toFixed(5));

  const hasMeasuredTelemetry =
    altitudeMeters !== null &&
    altitudeMeters > 0 &&
    fovDeg !== null &&
    camera.yawDeg !== null;

  return {
    lat,
    lng,
    offsetNorthMeters: Number(offsetNorthMeters.toFixed(1)),
    offsetEastMeters: Number(offsetEastMeters.toFixed(1)),
    projectionBasis: hasMeasuredTelemetry
      ? 'NavIC/GNSS + Altitude + Camera Orientation'
      : 'Approximate Ground Footprint (Missing Full Camera/Altitude Telemetry)',
  };
}
