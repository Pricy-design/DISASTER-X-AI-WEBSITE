export type AppView =
  | 'landing'
  | 'dashboard'
  | 'analysis'
  | 'comparison'
  | 'navic'
  | 'map'
  | 'damage'
  | 'agents'
  | 'reports';

export type ObjectClass = 'person' | 'vehicle' | 'building';

export type SeverityLevel = 'Critical' | 'Severe' | 'Moderate' | 'Low';

export type DamageCategory =
  | 'Collapsed Structure'
  | 'Flooded Zone'
  | 'Thermal Burn Scar'
  | 'Partially Damaged'
  | 'Intact / Operational';

export type CoordinateSource = 'Sample Telemetry' | 'Field Verified';

export type GnssDataOrigin =
  | 'Live Receiver Telemetry'
  | 'Uploaded NMEA Record'
  | 'Demonstration Data'
  | 'Operator Entry'
  | 'Unavailable';

export type ConstellationType =
  | 'NavIC (IRNSS)'
  | 'Multi-Constellation (NavIC + GNSS)'
  | 'GPS'
  | 'GLONASS'
  | 'Galileo'
  | 'Unavailable';

export type AcquisitionSource =
  | 'UAV Optical'
  | 'UAV Thermal/EO'
  | 'Satellite Multispectral'
  | 'User Upload';

export type DisasterType =
  | 'Coastal Flood'
  | 'Urban Seismic'
  | 'Wildfire Interface'
  | 'User Upload';

export interface BoundingBox {
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  w: number; // percentage 0-100
  h: number; // percentage 0-100
}

export interface DetectionRecord {
  id: string;
  missionId: string;
  objectClass: ObjectClass;
  subLabel: string;
  confidence: number; // 0 to 1
  bbox: BoundingBox;
  frameTimeSec?: number;
  lat: number;
  lng: number;
  coordinateSource: CoordinateSource;
  timestamp: string;
  damageState: DamageCategory;
  evidenceNote: string;
}

export interface TemporalBaseline {
  baselineCapturedAt: string;
  baselineLabel: string;
  baselineSource: AcquisitionSource;
  baselineAffectedAreaSqKm: number;
  baselineDamagedStructures: number;
  baselinePassableCorridors: number;
  changeNotes: string;
}

export interface GnssSatelliteSignal {
  prn: string;
  constellation: 'NavIC' | 'GPS' | 'GLONASS' | 'Galileo' | 'SBAS' | 'Unknown';
  elevationDeg: number | null;
  azimuthDeg: number | null;
  snrDbHz: number | null;
  inUse: boolean;
}

export interface NavicTelemetrySnapshot {
  id: string;
  systemName: 'NavIC' | 'NavIC + Multi-Constellation GNSS' | 'Standard GNSS';
  connectionStatus: 'Connected' | 'Disconnected' | 'Uploaded Record' | 'Demonstration Mode';
  dataOrigin: GnssDataOrigin;
  constellations: ConstellationType[];
  talkerIds: string[];
  latitude: number | null;
  longitude: number | null;
  altitudeMeters: number | null;
  timestampUtc: string | null;
  fixQuality: 'Invalid' | 'Standard GNSS' | 'DGPS' | 'RTK Fixed' | 'RTK Float' | 'Unavailable';
  fixMode: 'No Fix' | '2D' | '3D' | 'Unavailable';
  satellitesInUse: number | null;
  satellitesInView: number | null;
  hdop: number | null;
  pdop: number | null;
  vdop: number | null;
  horizontalAccuracyMeters: number | null;
  accuracySource: 'Receiver GST Error Estimate' | 'HDOP Estimate (Unverified)' | 'Unavailable';
  speedKnots: number | null;
  courseDeg: number | null;
  satellites: GnssSatelliteSignal[];
  rawSentenceCount: number;
  validChecksumCount: number;
  sourceLabel: string;
}

export interface GnssMetadata {
  systemName?: string;
  datum: string;
  fixType: 'RTK Fixed' | 'RTK Float' | 'DGPS' | 'Standard GPS' | 'Standard GNSS' | 'Unavailable';
  satelliteCount: number | null;
  hdop: number | null;
  pdop?: number | null;
  vdop?: number | null;
  horizontalAccuracyMeters?: number | null;
  dataOrigin?: GnssDataOrigin;
  provenance: 'Sample Telemetry' | 'Uploaded NMEA Record' | 'Live Receiver Telemetry' | 'Unavailable';
}

export interface CameraOrientationMetadata {
  pitchDeg: number | null;
  yawDeg: number | null;
  rollDeg: number | null;
  fovDeg: number | null;
  focalLengthMm?: number | null;
  sensorWidthMm?: number | null;
  imageWidthPx?: number | null;
  imageHeightPx?: number | null;
  source: 'Sample Telemetry' | 'EXIF Metadata' | 'Operator Entry' | 'Unavailable';
}

export interface MissionAssessment {
  id: string;
  name: string;
  sector: string;
  disasterType: DisasterType;
  acquisitionSource: AcquisitionSource;
  sensorPlatform: string;
  spatialResolutionMeters: number;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  isSample: boolean;
  isSimulatedAnalysis: boolean;
  capturedAt: string;
  droneId: string;
  altitudeMeters: number | null;
  centerLat: number;
  centerLng: number;
  gnss: GnssMetadata;
  cameraOrientation: CameraOrientationMetadata;
  navicSnapshot?: NavicTelemetrySnapshot;
  affectedAreaSqKm: number;
  severity: SeverityLevel;
  severityIndex: number;
  summary: string;
  temporalBaseline: TemporalBaseline;
  detections: DetectionRecord[];
}

export interface GroundControlPoint {
  id: string;
  missionId: string;
  label: string;
  observedLat: number;
  observedLng: number;
  referenceLat: number;
  referenceLng: number;
  referenceSource: 'Field Verified Survey' | 'RTK Benchmark' | 'Operator Reference Entry';
}

export interface AffectedZone {
  id: string;
  missionId: string;
  name: string;
  severity: SeverityLevel;
  disasterType: DisasterType;
  areaSqKm: number;
  estimatedPopulation: number;
  coordinateSource: CoordinateSource;
  polygon: [number, number][];
}

export interface InfrastructureNode {
  id: string;
  name: string;
  type: 'Hospital' | 'Shelter' | 'Staging Hub';
  lat: number;
  lng: number;
  capacityLabel: string;
  operationalStatus: 'Operational' | 'Near Capacity' | 'Standby';
  coordinateSource: CoordinateSource;
}

export interface RoadSegment {
  id: string;
  name: string;
  status: 'Passable' | 'Obstructed' | 'Flooded';
  coordinateSource: CoordinateSource;
  coords: [number, number][];
}

export type AgentId =
  | 'image-analysis'
  | 'damage-assessment'
  | 'geospatial-analysis'
  | 'resource-planning'
  | 'response-recommendation';

export type AgentExecutionStatus = 'Idle' | 'Queued' | 'Running' | 'Completed';

export interface AgentStepResult {
  id: AgentId;
  name: string;
  role: string;
  status: AgentExecutionStatus;
  taskDescription: string;
  inputContext: string;
  outputSummary: string;
  findings: string[];
  confidence: number;
  latencyMs: number;
}

export interface ResponsePriorityAction {
  id: string;
  priority: 'P1 Immediate' | 'P2 Urgent' | 'P3 Sustainment';
  sector: string;
  actionTitle: string;
  assignedUnits: string;
  targetCoordinates: string;
  rationale: string;
}

export interface CollaborativePlan {
  missionId: string;
  generatedAt: string;
  isSimulated: boolean;
  executiveBrief: string;
  agents: AgentStepResult[];
  priorities: ResponsePriorityAction[];
}
