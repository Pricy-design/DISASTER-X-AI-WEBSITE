import {
  DisasterType,
  GroundControlPoint,
  InfrastructureNode,
  RoadSegment,
} from '../types/disaster';
import { computeNmeaChecksum } from '../utils/nmeaParser';

function nmea(body: string): string {
  return `$${body}*${computeNmeaChecksum(body)}`;
}

export interface NavicDemoPreset {
  id: string;
  title: string;
  region: string;
  disasterType: DisasterType;
  constellationLabel: string;
  mediaUrl: string;
  summary: string;
  altitudeMeters: number;
  referenceGcp: Omit<GroundControlPoint, 'id' | 'missionId'>;
  nmeaLog: string;
}

export const NAVIC_DEMO_PRESETS: NavicDemoPreset[] = [
  {
    id: 'navic-demo-wayanad',
    title: 'Wayanad Landslide Corridor, Kerala',
    region: 'Meppadi – Chooralmala Valley, Kerala (India)',
    disasterType: 'Urban Seismic',
    constellationLabel: 'NavIC (IRNSS L5/S-Band)',
    mediaUrl: '/src/assets/images/sample_seismic_aerial_1796098050243.jpg',
    summary:
      'Demonstration NavIC ($GI*) UAV flight log over landslide-damaged valley structures and emergency staging corridor in Wayanad.',
    altitudeMeters: 912.4,
    referenceGcp: {
      label: 'Chooralmala Bridge Pier Benchmark',
      observedLat: 11.4662,
      observedLng: 76.1338,
      referenceLat: 11.46623,
      referenceLng: 76.13384,
      referenceSource: 'RTK Benchmark',
    },
    nmeaLog: [
      nmea('GIGGA,084215.00,1127.9720,N,07608.0280,E,4,07,0.8,912.4,M,-88.2,M,1.2,0014'),
      nmea('GIRMC,084215.00,A,1127.9720,N,07608.0280,E,14.6,122.4,301126,1.8,W,R'),
      nmea('GIGSA,A,3,02,03,06,07,09,10,11,,,,,,1.3,0.8,1.0,6'),
      nmea('GIGST,084215.00,1.45,1.20,0.95,18.4,1.12,1.04,1.85'),
      nmea('GIGSV,2,1,07,02,58,142,41,03,72,210,44,06,64,088,43,07,46,295,38'),
      nmea('GIGSV,2,2,07,09,51,165,40,10,67,052,42,11,39,240,36'),
    ].join('\n'),
  },
  {
    id: 'navic-demo-kaziranga',
    title: 'Brahmaputra Flood Corridor, Assam',
    region: 'Kaziranga – Golaghat Sector, Assam (India)',
    disasterType: 'Coastal Flood',
    constellationLabel: 'Multi-Constellation (NavIC + GPS)',
    mediaUrl: '/src/assets/images/sample_flood_aerial_1796098049683.jpg',
    summary:
      'Demonstration multi-constellation ($GN* + $GI* + $GP*) UAV NMEA telemetry log tracking inundated riverine settlements and relief boats.',
    altitudeMeters: 134.8,
    referenceGcp: {
      label: 'NH-715 Elevated Culvert Marker',
      observedLat: 26.6542,
      observedLng: 93.3612,
      referenceLat: 26.65424,
      referenceLng: 93.36115,
      referenceSource: 'Field Verified Survey',
    },
    nmeaLog: [
      nmea('GNGGA,091840.00,2639.2520,N,09321.6720,E,2,14,0.7,134.8,M,-56.4,M,,'),
      nmea('GNRMC,091840.00,A,2639.2520,N,09321.6720,E,18.2,084.5,301126,0.4,W,D'),
      nmea('GIGSA,A,3,02,03,06,07,09,10,,,,,,,1.2,0.7,0.9,6'),
      nmea('GPGSA,A,3,05,12,15,21,24,29,31,,,,,,1.4,0.9,1.1,1'),
      nmea('GNGST,091840.00,1.90,1.60,1.35,24.0,1.42,1.28,2.10'),
      nmea('GIGSV,2,1,06,02,48,188,39,03,63,228,42,06,74,116,44,07,38,262,35'),
      nmea('GIGSV,2,2,06,09,55,194,41,10,69,076,43'),
      nmea('GPGSV,1,1,04,05,52,045,38,12,71,310,41,15,44,160,36,24,62,225,40'),
    ].join('\n'),
  },
  {
    id: 'navic-demo-puri',
    title: 'Puri Coastal Cyclone Corridor, Odisha',
    region: 'Puri – Konark Marine Drive, Odisha (India)',
    disasterType: 'Wildfire Interface',
    constellationLabel: 'NavIC (IRNSS RTK Fixed)',
    mediaUrl: '/src/assets/images/sample_wildfire_aerial_1796098049980.jpg',
    summary:
      'Demonstration NavIC RTK Fixed coastal reconnaissance log along wind-damaged utility lines and coastal shelter routes in Odisha.',
    altitudeMeters: 88.2,
    referenceGcp: {
      label: 'Marine Drive Kilometre Pillar #08',
      observedLat: 19.8135,
      observedLng: 85.8312,
      referenceLat: 19.81352,
      referenceLng: 85.83118,
      referenceSource: 'RTK Benchmark',
    },
    nmeaLog: [
      nmea('GIGGA,100512.00,1948.8100,N,08549.8720,E,4,07,0.6,88.2,M,-69.5,M,0.8,0009'),
      nmea('GIRMC,100512.00,A,1948.8100,N,08549.8720,E,11.4,046.2,301126,0.9,W,R'),
      nmea('GIGSA,A,3,02,03,06,07,09,10,11,,,,,,1.1,0.6,0.9,6'),
      nmea('GIGST,100512.00,1.15,0.95,0.80,12.0,0.86,0.78,1.40'),
      nmea('GIGSV,2,1,07,02,61,155,43,03,75,204,45,06,66,095,42,07,49,282,39'),
      nmea('GIGSV,2,2,07,09,54,172,41,10,70,064,44,11,41,232,37'),
    ].join('\n'),
  },
];

export const INDIA_SAMPLE_INFRASTRUCTURE: InfrastructureNode[] = [
  {
    id: 'ind-hosp-01',
    name: 'Wayanad District General Relief Hospital (Sample)',
    type: 'Hospital',
    lat: 11.6105,
    lng: 76.0822,
    capacityLabel: '260 beds · Trauma triage ready',
    operationalStatus: 'Operational',
    coordinateSource: 'Sample Telemetry',
  },
  {
    id: 'ind-shlt-01',
    name: 'Meppadi Community Relief Camp (Sample)',
    type: 'Shelter',
    lat: 11.5582,
    lng: 76.1355,
    capacityLabel: '480 cots · NDRF staging',
    operationalStatus: 'Operational',
    coordinateSource: 'Sample Telemetry',
  },
  {
    id: 'ind-hosp-02',
    name: 'Golaghat Civil Medical Center (Sample)',
    type: 'Hospital',
    lat: 26.521,
    lng: 93.9635,
    capacityLabel: '300 beds · Flood access clear',
    operationalStatus: 'Operational',
    coordinateSource: 'Sample Telemetry',
  },
  {
    id: 'ind-shlt-02',
    name: 'Kaziranga High Ground Relief Hub (Sample)',
    type: 'Shelter',
    lat: 26.6485,
    lng: 93.3562,
    capacityLabel: '750 cots · Boat staging',
    operationalStatus: 'Operational',
    coordinateSource: 'Sample Telemetry',
  },
  {
    id: 'ind-hosp-03',
    name: 'Puri District Headquarters Hospital (Sample)',
    type: 'Hospital',
    lat: 19.8045,
    lng: 85.8185,
    capacityLabel: '380 beds · Cyclone backup power',
    operationalStatus: 'Operational',
    coordinateSource: 'Sample Telemetry',
  },
];

export const INDIA_SAMPLE_ROADS: RoadSegment[] = [
  {
    id: 'ind-rd-01',
    name: 'NH-766 Meppadi – Kalpetta Corridor (Sample)',
    status: 'Passable',
    coordinateSource: 'Sample Telemetry',
    coords: [
      [11.4662, 76.1338],
      [11.5582, 76.1355],
      [11.6105, 76.0822],
    ],
  },
  {
    id: 'ind-rd-02',
    name: 'NH-715 Kaziranga Elevated Highway (Sample)',
    status: 'Passable',
    coordinateSource: 'Sample Telemetry',
    coords: [
      [26.6485, 93.3562],
      [26.6542, 93.3612],
      [26.6598, 93.372],
    ],
  },
  {
    id: 'ind-rd-03',
    name: 'Puri – Konark Marine Drive (Sample)',
    status: 'Obstructed',
    coordinateSource: 'Sample Telemetry',
    coords: [
      [19.8045, 85.8185],
      [19.8135, 85.8312],
      [19.8245, 85.852],
    ],
  },
];
