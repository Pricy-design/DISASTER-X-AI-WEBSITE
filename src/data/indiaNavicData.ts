import {
  AffectedZone,
  GroundControlPoint,
  InfrastructureNode,
  MissionAssessment,
  RoadSegment,
} from '../types/disaster';
import { projectBboxToLatLng } from '../utils/georeferencing';
import { formatNmeaSentence } from '../utils/nmeaParser';

export const SAMPLE_NAVIC_NMEA_LOGS = {
  guwahatiNavic: [
    formatNmeaSentence('GIGGA,101530.00,2608.6700,N,09144.1720,E,1,07,0.8,112.4,M,-34.2,M,,'),
    formatNmeaSentence('GNRMC,101530.00,A,2608.6700,N,09144.1720,E,14.2,042.0,301126,,,A'),
    formatNmeaSentence('GIGSA,A,3,I01,I02,I03,I04,I05,I06,I07,,,,,,1.4,0.8,1.1,7'),
    formatNmeaSentence('GIGSV,2,1,07,I01,58,142,46,I02,49,215,44,I03,64,098,48,I04,37,268,41,1'),
    formatNmeaSentence('GIGSV,2,2,07,I05,71,180,49,I06,42,312,42,I07,53,064,45,1'),
    formatNmeaSentence('GIGST,101530.00,2.1,2.4,1.6,34.0,1.9,1.7,3.2'),
  ].join('\n'),
  puriMultiConstellation: [
    formatNmeaSentence('GNGGA,114210.00,1948.8100,N,08549.8720,E,2,14,0.7,94.0,M,-62.5,M,,'),
    formatNmeaSentence('GNRMC,114210.00,A,1948.8100,N,08549.8720,E,18.6,115.0,301126,,,D'),
    formatNmeaSentence('GIGSA,A,3,I02,I03,I05,I06,I07,,,,,,,,1.3,0.7,1.0,7'),
    formatNmeaSentence('GPGSA,A,3,04,09,12,17,21,28,,,,,,,1.3,0.7,1.0,1'),
    formatNmeaSentence('GIGSV,2,1,05,I02,62,190,47,I03,68,112,49,I05,54,230,44,I06,45,295,43,1'),
    formatNmeaSentence('GIGSV,2,2,05,I07,51,072,46,1'),
    formatNmeaSentence('GPGSV,1,1,04,04,48,140,42,09,72,055,46,17,39,280,39,28,60,210,44,1'),
    formatNmeaSentence('GNGST,114210.00,1.6,1.8,1.2,28.0,1.4,1.3,2.5'),
  ].join('\n'),
};

const GUWAHATI_CAMERA = {
  pitchDeg: -72.0,
  yawDeg: 42.0,
  rollDeg: 0.3,
  fovDeg: 82.0,
  focalLengthMm: 24,
  sensorWidthMm: 35.9,
  imageWidthPx: 4000,
  imageHeightPx: 2250,
  source: 'Sample Telemetry' as const,
};

const PURI_CAMERA = {
  pitchDeg: -65.0,
  yawDeg: 115.0,
  rollDeg: -0.4,
  fovDeg: 80.0,
  focalLengthMm: 24,
  sensorWidthMm: 35.9,
  imageWidthPx: 4000,
  imageHeightPx: 2250,
  source: 'Sample Telemetry' as const,
};

function makeProjectedDetection(params: {
  id: string;
  missionId: string;
  objectClass: 'person' | 'vehicle' | 'building';
  subLabel: string;
  confidence: number;
  bbox: { x: number; y: number; w: number; h: number };
  centerLat: number;
  centerLng: number;
  altitudeMeters: number;
  camera: typeof GUWAHATI_CAMERA;
  timestamp: string;
  damageState:
    | 'Collapsed Structure'
    | 'Flooded Zone'
    | 'Thermal Burn Scar'
    | 'Partially Damaged'
    | 'Intact / Operational';
  evidenceNote: string;
}) {
  const projected = projectBboxToLatLng({
    centerLat: params.centerLat,
    centerLng: params.centerLng,
    altitudeMeters: params.altitudeMeters,
    camera: params.camera,
    bbox: params.bbox,
  });

  return {
    id: params.id,
    missionId: params.missionId,
    objectClass: params.objectClass,
    subLabel: params.subLabel,
    confidence: params.confidence,
    bbox: params.bbox,
    lat: projected.lat,
    lng: projected.lng,
    coordinateSource: 'Sample Telemetry' as const,
    timestamp: params.timestamp,
    damageState: params.damageState,
    evidenceNote: params.evidenceNote,
  };
}

export const INDIA_NAVIC_MISSIONS: MissionAssessment[] = [
  {
    id: 'msn-in-guwahati-01',
    name: 'Brahmaputra Flood Sector IN-01',
    sector: 'Guwahati Fancy Bazar & Bharalu Basin, Assam',
    disasterType: 'Coastal Flood',
    acquisitionSource: 'UAV Optical',
    sensorPlatform: 'UAV-GARUDA-IN01 · NavIC L5/S Receiver',
    spatialResolutionMeters: 0.04,
    mediaType: 'image',
    mediaUrl: '/src/assets/images/sample_flood_aerial_1796098049683.jpg',
    isSample: true,
    isSimulatedAnalysis: true,
    capturedAt: '2026-11-30T10:15:30Z',
    droneId: 'UAV-GARUDA-IN01',
    altitudeMeters: 112.4,
    centerLat: 26.1445,
    centerLng: 91.7362,
    gnss: {
      navigationSystem: 'NavIC (IRNSS)',
      constellations: ['NavIC'],
      datum: 'WGS84',
      fixType: 'NavIC 3D Fix',
      satelliteCount: 7,
      hdop: 0.8,
      pdop: 1.4,
      vdop: 1.1,
      accuracyEstimateMeters: 2.55,
      provenance: 'Sample Telemetry',
    },
    cameraOrientation: GUWAHATI_CAMERA,
    affectedAreaSqKm: 5.4,
    severity: 'Severe',
    severityIndex: 84,
    summary:
      'India NavIC-tagged UAV demonstration sweep over the Brahmaputra south bank flood plain in Guwahati. Waterlogging isolates arterial feeder streets while NDRF emergency teams stage boats along the elevated bypass deck.',
    temporalBaseline: {
      baselineCapturedAt: '2026-11-29T10:00:00Z',
      baselineLabel: 'T0 Pre-Monsoon Surge Baseline',
      baselineSource: 'Satellite Multispectral',
      baselineAffectedAreaSqKm: 1.1,
      baselineDamagedStructures: 0,
      baselinePassableCorridors: 3,
      changeNotes:
        'Bharalu drainage overflow expanded +4.30 km² over 24 hours across southern residential wards.',
    },
    detections: [
      makeProjectedDetection({
        id: 'det-in-g1',
        missionId: 'msn-in-guwahati-01',
        objectClass: 'person',
        subLabel: 'NDRF Swift-Water Team (2)',
        confidence: 0.94,
        bbox: { x: 59, y: 70, w: 4, h: 6.5 },
        centerLat: 26.1445,
        centerLng: 91.7362,
        altitudeMeters: 112.4,
        camera: GUWAHATI_CAMERA,
        timestamp: '2026-11-30T10:15:30Z',
        damageState: 'Intact / Operational',
        evidenceNote: 'Responders in high-visibility gear staged on dry elevated bridge lane.',
      }),
      makeProjectedDetection({
        id: 'det-in-g2',
        missionId: 'msn-in-guwahati-01',
        objectClass: 'vehicle',
        subLabel: 'SDRF Rescue Boat & Carrier',
        confidence: 0.92,
        bbox: { x: 53.3, y: 72.8, w: 5.8, h: 5.5 },
        centerLat: 26.1445,
        centerLng: 91.7362,
        altitudeMeters: 112.4,
        camera: GUWAHATI_CAMERA,
        timestamp: '2026-11-30T10:15:30Z',
        damageState: 'Intact / Operational',
        evidenceNote: 'Inflatable rescue craft ready for low-lying ward extraction.',
      }),
      makeProjectedDetection({
        id: 'det-in-g3',
        missionId: 'msn-in-guwahati-01',
        objectClass: 'vehicle',
        subLabel: 'Stranded Commuter Sedan',
        confidence: 0.91,
        bbox: { x: 32.1, y: 66.5, w: 7.5, h: 5.5 },
        centerLat: 26.1445,
        centerLng: 91.7362,
        altitudeMeters: 112.4,
        camera: GUWAHATI_CAMERA,
        timestamp: '2026-11-30T10:15:30Z',
        damageState: 'Flooded Zone',
        evidenceNote: 'Submerged up to wheel arches in stagnant backwater.',
      }),
      makeProjectedDetection({
        id: 'det-in-g4',
        missionId: 'msn-in-guwahati-01',
        objectClass: 'building',
        subLabel: 'Bharalu Relief Ward Block #14',
        confidence: 0.95,
        bbox: { x: 10, y: 56, w: 19, h: 20 },
        centerLat: 26.1445,
        centerLng: 91.7362,
        altitudeMeters: 112.4,
        camera: GUWAHATI_CAMERA,
        timestamp: '2026-11-30T10:15:30Z',
        damageState: 'Flooded Zone',
        evidenceNote: 'Ground floor inundated; rooftop dry and accessible for extraction.',
      }),
      makeProjectedDetection({
        id: 'det-in-g5',
        missionId: 'msn-in-guwahati-01',
        objectClass: 'building',
        subLabel: 'Commercial Godown #22',
        confidence: 0.9,
        bbox: { x: 38.5, y: 41.5, w: 19, h: 12 },
        centerLat: 26.1445,
        centerLng: 91.7362,
        altitudeMeters: 112.4,
        camera: GUWAHATI_CAMERA,
        timestamp: '2026-11-30T10:15:30Z',
        damageState: 'Partially Damaged',
        evidenceNote: 'Corrugated roofing sheet uplift detected along northern bay.',
      }),
    ],
  },
  {
    id: 'msn-in-puri-02',
    name: 'Odisha Cyclone Corridor IN-02',
    sector: 'Puri Marine Drive & Chakratirtha Coast',
    disasterType: 'Urban Seismic',
    acquisitionSource: 'UAV Thermal/EO',
    sensorPlatform: 'UAV-SURYA-IN02 · NavIC + GPS Dual',
    spatialResolutionMeters: 0.03,
    mediaType: 'image',
    mediaUrl: '/src/assets/images/sample_seismic_aerial_1796098050243.jpg',
    isSample: true,
    isSimulatedAnalysis: true,
    capturedAt: '2026-11-30T11:42:10Z',
    droneId: 'UAV-SURYA-IN02',
    altitudeMeters: 94.0,
    centerLat: 19.8135,
    centerLng: 85.8312,
    gnss: {
      navigationSystem: 'NavIC + Multi-Constellation GNSS',
      constellations: ['NavIC', 'GPS'],
      datum: 'WGS84',
      fixType: 'Multi-GNSS 3D',
      satelliteCount: 14,
      hdop: 0.7,
      pdop: 1.3,
      vdop: 1.0,
      accuracyEstimateMeters: 1.91,
      provenance: 'Sample Telemetry',
    },
    cameraOrientation: PURI_CAMERA,
    affectedAreaSqKm: 3.15,
    severity: 'Critical',
    severityIndex: 91,
    summary:
      'Post-cyclone structural triage along Puri Coastal Corridor using simulated NavIC + GPS multi-constellation UAV telemetry. Structural wall failure blocks coastal feeder avenue while ODRAF ambulance units establish a staging perimeter.',
    temporalBaseline: {
      baselineCapturedAt: '2026-11-29T11:30:00Z',
      baselineLabel: 'T0 Pre-Landfall Coastal Orthomosaic',
      baselineSource: 'Satellite Multispectral',
      baselineAffectedAreaSqKm: 0.0,
      baselineDamagedStructures: 0,
      baselinePassableCorridors: 3,
      changeNotes:
        'Severe wind-surge structural facade failure at Coastal Depot Wing; Marine Drive eastward lane blocked by masonry debris.',
    },
    detections: [
      makeProjectedDetection({
        id: 'det-in-p1',
        missionId: 'msn-in-puri-02',
        objectClass: 'building',
        subLabel: 'Coastal Logistics Depot Wing',
        confidence: 0.96,
        bbox: { x: 33, y: 12, w: 38, h: 54 },
        centerLat: 19.8135,
        centerLng: 85.8312,
        altitudeMeters: 94.0,
        camera: PURI_CAMERA,
        timestamp: '2026-11-30T11:42:10Z',
        damageState: 'Collapsed Structure',
        evidenceNote: 'Upper concrete slab collapsed into street intersection.',
      }),
      makeProjectedDetection({
        id: 'det-in-p2',
        missionId: 'msn-in-puri-02',
        objectClass: 'vehicle',
        subLabel: '108 Emergency Ambulance Unit A',
        confidence: 0.95,
        bbox: { x: 19.5, y: 53.5, w: 9, h: 15 },
        centerLat: 19.8135,
        centerLng: 85.8312,
        altitudeMeters: 94.0,
        camera: PURI_CAMERA,
        timestamp: '2026-11-30T11:42:10Z',
        damageState: 'Intact / Operational',
        evidenceNote: 'Emergency ambulance staged south of debris exclusion cone line.',
      }),
      makeProjectedDetection({
        id: 'det-in-p3',
        missionId: 'msn-in-puri-02',
        objectClass: 'person',
        subLabel: 'ODRAF Rescue Coordinator',
        confidence: 0.91,
        bbox: { x: 40.2, y: 70.2, w: 2.3, h: 6 },
        centerLat: 19.8135,
        centerLng: 85.8312,
        altitudeMeters: 94.0,
        camera: PURI_CAMERA,
        timestamp: '2026-11-30T11:42:10Z',
        damageState: 'Intact / Operational',
        evidenceNote: 'Responder directing perimeter clearance.',
      }),
    ],
  },
];

export const INDIA_GROUND_CONTROL_POINTS: GroundControlPoint[] = [
  {
    id: 'gcp-in-01',
    missionId: 'msn-in-guwahati-01',
    label: 'Guwahati Fancy Bazar Survey Pillar',
    observedLat: 26.1445,
    observedLng: 91.7362,
    referenceLat: 26.14452,
    referenceLng: 91.73623,
    referenceSource: 'RTK Benchmark',
  },
  {
    id: 'gcp-in-02',
    missionId: 'msn-in-guwahati-01',
    label: 'Bharalu Bridge Pier Benchmark',
    observedLat: 26.14421,
    observedLng: 91.73612,
    referenceLat: 26.14424,
    referenceLng: 91.73608,
    referenceSource: 'Field Verified Survey',
  },
  {
    id: 'gcp-in-03',
    missionId: 'msn-in-puri-02',
    label: 'Chakratirtha Road Survey Marker',
    observedLat: 19.8135,
    observedLng: 85.8312,
    referenceLat: 19.81353,
    referenceLng: 85.83117,
    referenceSource: 'RTK Benchmark',
  },
];

export const INDIA_AFFECTED_ZONES: AffectedZone[] = [
  {
    id: 'zone-in-guwahati-01',
    missionId: 'msn-in-guwahati-01',
    name: 'Brahmaputra South Bank Flood Basin',
    severity: 'Severe',
    disasterType: 'Coastal Flood',
    areaSqKm: 5.4,
    estimatedPopulation: 4800,
    coordinateSource: 'Sample Telemetry',
    polygon: [
      [26.1478, 91.7312],
      [26.1475, 91.7418],
      [26.1408, 91.7412],
      [26.1411, 91.7308],
    ],
  },
  {
    id: 'zone-in-puri-02',
    missionId: 'msn-in-puri-02',
    name: 'Puri Marine Drive Collapse & Surge Zone',
    severity: 'Critical',
    disasterType: 'Urban Seismic',
    areaSqKm: 3.15,
    estimatedPopulation: 2650,
    coordinateSource: 'Sample Telemetry',
    polygon: [
      [19.8162, 85.8275],
      [19.816, 85.8352],
      [19.8105, 85.8349],
      [19.8108, 85.8272],
    ],
  },
];

export const INDIA_INFRASTRUCTURE_NODES: InfrastructureNode[] = [
  {
    id: 'infra-in-hosp-01',
    name: 'Gauhati Medical College & Hospital',
    type: 'Hospital',
    lat: 26.1544,
    lng: 91.7697,
    capacityLabel: 'Emergency Trauma Wing · 32 beds open',
    operationalStatus: 'Operational',
    coordinateSource: 'Field Verified',
  },
  {
    id: 'infra-in-shlt-01',
    name: 'Sonaram High School Relief Camp',
    type: 'Shelter',
    lat: 26.1652,
    lng: 91.7276,
    capacityLabel: '850 relief capacity · Flood intake active',
    operationalStatus: 'Operational',
    coordinateSource: 'Sample Telemetry',
  },
  {
    id: 'infra-in-hosp-02',
    name: 'Puri District Headquarters Hospital',
    type: 'Hospital',
    lat: 19.8077,
    lng: 85.8256,
    capacityLabel: '240 beds · Cyclone backup power active',
    operationalStatus: 'Near Capacity',
    coordinateSource: 'Field Verified',
  },
  {
    id: 'infra-in-shlt-02',
    name: 'Puri Cyclone Multipurpose Shelter #04',
    type: 'Shelter',
    lat: 19.8195,
    lng: 85.8421,
    capacityLabel: '1,100 evacuee capacity · Ready',
    operationalStatus: 'Operational',
    coordinateSource: 'Field Verified',
  },
];

export const INDIA_ROAD_SEGMENTS: RoadSegment[] = [
  {
    id: 'rd-in-01',
    name: 'AT Road / NH-27 Elevated Link (Guwahati)',
    status: 'Passable',
    coordinateSource: 'Field Verified',
    coords: [
      [26.1402, 91.729],
      [26.1445, 91.7362],
      [26.1544, 91.7697],
    ],
  },
  {
    id: 'rd-in-02',
    name: 'Bharalu Embankment Service Lane',
    status: 'Flooded',
    coordinateSource: 'Sample Telemetry',
    coords: [
      [26.1425, 91.733],
      [26.145, 91.7365],
      [26.147, 91.7402],
    ],
  },
  {
    id: 'rd-in-03',
    name: 'Puri Marine Drive Coastal Approach',
    status: 'Obstructed',
    coordinateSource: 'Sample Telemetry',
    coords: [
      [19.8112, 85.8278],
      [19.8135, 85.8312],
      [19.8165, 85.836],
    ],
  },
  {
    id: 'rd-in-04',
    name: 'Grand Road / Hospital Evacuation Spine (Puri)',
    status: 'Passable',
    coordinateSource: 'Field Verified',
    coords: [
      [19.8077, 85.8256],
      [19.8135, 85.8312],
      [19.8195, 85.8421],
    ],
  },
];
