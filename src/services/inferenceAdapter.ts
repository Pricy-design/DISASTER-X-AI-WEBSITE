import { NavicDemoPreset } from '../data/navicSamples';
import {
  AcquisitionSource,
  AgentStepResult,
  CameraOrientationMetadata,
  CollaborativePlan,
  DamageCategory,
  DetectionRecord,
  DisasterType,
  GnssMetadata,
  MissionAssessment,
  NavicTelemetrySnapshot,
  ObjectClass,
  ResponsePriorityAction,
  SeverityLevel,
} from '../types/disaster';
import { projectBoundingBoxToGeo } from '../utils/georeference';
import { sanitizeInputText } from '../utils/validation';

/**
 * Architecture Adapter Notice:
 * Encapsulates media inspection and detection inference behind typed interfaces.
 * Calls the server-side proxy `/api/v1/infer` when available, and falls back
 * transparently to browser-side Simulated Demonstration Mode when external
 * FastAPI/YOLO/Roboflow credentials are not configured on the server.
 */
export interface InferenceBackendConfig {
  mode: 'simulated-browser-prototype' | 'fastapi-yolo-remote';
  apiBaseUrl: string;
  modelIdentifier: string;
}

export const INFERENCE_CONFIG: InferenceBackendConfig = {
  mode: 'simulated-browser-prototype',
  apiBaseUrl: '/api/v1/infer',
  modelIdentifier: 'DISASTER-X Prototype Vision Adapter (Simulated)',
};

function deterministicHash(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function seededRandom(seed: number): () => number {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

export async function checkServerInferenceGateway(payload: {
  fileName: string;
  mediaType: 'image' | 'video';
  sector: string;
  lat: number;
  lng: number;
}): Promise<{ mode: 'simulated-demonstration' | 'remote-configured'; message: string }> {
  try {
    if (typeof fetch !== 'function') {
      return {
        mode: 'simulated-demonstration',
        message: 'Browser prototype demonstration mode active.',
      };
    }
    const res = await fetch(INFERENCE_CONFIG.apiBaseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return {
        mode: 'simulated-demonstration',
        message: 'Server gateway unavailable; using browser demonstration mode.',
      };
    }
    const data = (await res.json()) as { mode?: unknown; message?: unknown };
    const mode =
      data.mode === 'remote-configured'
        ? 'remote-configured'
        : 'simulated-demonstration';
    const message =
      typeof data.message === 'string'
        ? data.message
        : 'Simulated demonstration mode active.';
    return { mode, message };
  } catch {
    return {
      mode: 'simulated-demonstration',
      message: 'Offline or test context; running browser demonstration mode.',
    };
  }
}

function mapSnapshotToGnssMetadata(snapshot: NavicTelemetrySnapshot): GnssMetadata {
  const provenance: GnssMetadata['provenance'] =
    snapshot.dataOrigin === 'Live Receiver Telemetry'
      ? 'Live Receiver Telemetry'
      : snapshot.dataOrigin === 'Uploaded NMEA Record'
        ? 'Uploaded NMEA Record'
        : snapshot.dataOrigin === 'Demonstration Data'
          ? 'Sample Telemetry'
          : 'Unavailable';

  return {
    systemName: snapshot.systemName,
    datum: 'WGS84 / ITRF (NavIC)',
    fixType:
      snapshot.fixQuality === 'Invalid' ? 'Unavailable' : snapshot.fixQuality,
    satelliteCount: snapshot.satellitesInUse,
    hdop: snapshot.hdop,
    pdop: snapshot.pdop,
    vdop: snapshot.vdop,
    horizontalAccuracyMeters: snapshot.horizontalAccuracyMeters,
    dataOrigin: snapshot.dataOrigin,
    provenance,
  };
}

export async function analyzeUploadedMediaSimulation(params: {
  file: Pick<File, 'name' | 'size'>;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  sectorName: string;
  disasterType: DisasterType;
  acquisitionSource?: AcquisitionSource;
  baseLat: number;
  baseLng: number;
  altitudeMeters?: number | null;
  cameraOrientation?: CameraOrientationMetadata;
  navicSnapshot?: NavicTelemetrySnapshot | null;
}): Promise<MissionAssessment> {
  const {
    file,
    mediaUrl,
    mediaType,
    sectorName,
    disasterType,
    acquisitionSource = 'User Upload',
    baseLat,
    baseLng,
    altitudeMeters = null,
    cameraOrientation,
    navicSnapshot = null,
  } = params;

  const cleanFileName = sanitizeInputText(file.name, 120) || 'uploaded-media';
  const cleanSector = sanitizeInputText(sectorName, 80) || 'Custom Reconnaissance Sector';

  await checkServerInferenceGateway({
    fileName: cleanFileName,
    mediaType,
    sector: cleanSector,
    lat: baseLat,
    lng: baseLng,
  });

  const seed = deterministicHash(`${cleanFileName}-${file.size}-${cleanSector}-${disasterType}`);
  const rand = seededRandom(seed);

  const countPeople = 2 + Math.floor(rand() * 4);
  const countVehicles = 2 + Math.floor(rand() * 4);
  const countBuildings = 2 + Math.floor(rand() * 3);

  const effectiveCamera: CameraOrientationMetadata = cameraOrientation ?? {
    pitchDeg: null,
    yawDeg: null,
    rollDeg: null,
    fovDeg: null,
    focalLengthMm: null,
    sensorWidthMm: null,
    source: 'Unavailable',
  };

  const resolvedAltitude =
    altitudeMeters !== null ? altitudeMeters : navicSnapshot?.altitudeMeters ?? null;
  const nowDate = new Date();
  const capturedTimestamp = navicSnapshot?.timestampUtc ?? nowDate.toISOString();
  const baselineIso = new Date(Date.parse(capturedTimestamp) - 24 * 3600 * 1000).toISOString();
  const missionId = `msn-upload-${seed.toString(36).slice(0, 6)}`;
  const detections: DetectionRecord[] = [];

  const damagePool: Record<DisasterType, DamageCategory[]> = {
    'Coastal Flood': ['Flooded Zone', 'Partially Damaged', 'Intact / Operational'],
    'Urban Seismic': ['Collapsed Structure', 'Partially Damaged', 'Intact / Operational'],
    'Wildfire Interface': ['Thermal Burn Scar', 'Partially Damaged', 'Intact / Operational'],
    'User Upload': ['Partially Damaged', 'Flooded Zone', 'Intact / Operational'],
  };

  const coordSource =
    navicSnapshot &&
    (navicSnapshot.dataOrigin === 'Live Receiver Telemetry' ||
      navicSnapshot.dataOrigin === 'Uploaded NMEA Record') &&
    resolvedAltitude !== null
      ? 'Field Verified'
      : 'Sample Telemetry';

  const pushDetection = (
    idx: number,
    objectClass: ObjectClass,
    subLabel: string,
    wRange: [number, number],
    hRange: [number, number],
    damageState: DamageCategory,
    note: string
  ) => {
    const w = Number((wRange[0] + rand() * (wRange[1] - wRange[0])).toFixed(1));
    const h = Number((hRange[0] + rand() * (hRange[1] - hRange[0])).toFixed(1));
    const x = Number((8 + rand() * (84 - w)).toFixed(1));
    const y = Number((10 + rand() * (80 - h)).toFixed(1));
    const projected = projectBoundingBoxToGeo({
      bbox: { x, y, w, h },
      centerLat: baseLat,
      centerLng: baseLng,
      altitudeMeters: resolvedAltitude,
      cameraOrientation: effectiveCamera,
    });
    const confidence = Number((0.76 + rand() * 0.21).toFixed(2));

    detections.push({
      id: `${missionId}-det-${idx}`,
      missionId,
      objectClass,
      subLabel,
      confidence,
      bbox: { x, y, w, h },
      frameTimeSec: mediaType === 'video' ? Math.floor(rand() * 14) : undefined,
      lat: Number(projected.lat.toFixed(5)),
      lng: Number(projected.lng.toFixed(5)),
      coordinateSource: coordSource,
      timestamp: capturedTimestamp,
      damageState,
      evidenceNote: `${note} [${projected.method}]`,
    });
  };

  let idx = 1;
  for (let i = 0; i < countBuildings; i++) {
    const dmg = damagePool[disasterType][i % damagePool[disasterType].length];
    pushDetection(
      idx++,
      'building',
      `Structure Candidate #${i + 1}`,
      [14, 24],
      [14, 22],
      dmg,
      `Simulated structural footprint detection from uploaded ${mediaType} (${cleanFileName}).`
    );
  }
  for (let i = 0; i < countVehicles; i++) {
    pushDetection(
      idx++,
      'vehicle',
      i === 0 ? 'Response / Utility Vehicle' : `Detected Vehicle #${i + 1}`,
      [5.5, 9.5],
      [5.5, 9.5],
      i === 0 ? 'Intact / Operational' : damagePool[disasterType][1],
      'Simulated vehicle bounding box generated in prototype demonstration mode.'
    );
  }
  for (let i = 0; i < countPeople; i++) {
    pushDetection(
      idx++,
      'person',
      i === 0 ? 'Field Person / Responder' : `Detected Individual #${i + 1}`,
      [2.2, 3.8],
      [4.5, 7.2],
      'Intact / Operational',
      'Simulated pedestrian/responder signature flagged for verification.'
    );
  }

  const hasCollapseOrBurn = detections.some(
    (d) => d.damageState === 'Collapsed Structure' || d.damageState === 'Thermal Burn Scar'
  );
  const severity: SeverityLevel = hasCollapseOrBurn
    ? 'Critical'
    : disasterType === 'Coastal Flood'
      ? 'Severe'
      : 'Moderate';

  const severityIndex = severity === 'Critical' ? 89 : severity === 'Severe' ? 76 : 58;
  const affectedAreaSqKm = Number((1.4 + rand() * 3.8).toFixed(2));
  const isSatellite = acquisitionSource === 'Satellite Multispectral';

  const gnss: GnssMetadata = navicSnapshot
    ? mapSnapshotToGnssMetadata(navicSnapshot)
    : {
        systemName: 'Unavailable',
        datum: 'WGS84 (Operator Entry)',
        fixType: 'Unavailable',
        satelliteCount: null,
        hdop: null,
        pdop: null,
        vdop: null,
        horizontalAccuracyMeters: null,
        dataOrigin: 'Operator Entry',
        provenance: 'Unavailable',
      };

  return {
    id: missionId,
    name: cleanFileName.replace(/\.[^/.]+$/, '').slice(0, 38) || 'Uploaded Survey',
    sector: cleanSector,
    disasterType,
    acquisitionSource,
    sensorPlatform: navicSnapshot
      ? `${isSatellite ? 'USER-SAT' : 'USER-UAV'} · ${navicSnapshot.systemName}`
      : isSatellite
        ? 'USER-SAT-MOSAIC'
        : 'USER-UPLOAD-UAV',
    spatialResolutionMeters: isSatellite ? 0.35 : 0.05,
    mediaType,
    mediaUrl,
    isSample: false,
    isSimulatedAnalysis: true,
    capturedAt: capturedTimestamp,
    droneId: isSatellite ? 'USER-SAT-01' : 'USER-UPLOAD-UAV',
    altitudeMeters: resolvedAltitude,
    centerLat: baseLat,
    centerLng: baseLng,
    gnss,
    cameraOrientation: effectiveCamera,
    navicSnapshot: navicSnapshot ?? undefined,
    affectedAreaSqKm,
    severity,
    severityIndex,
    summary: `Simulated prototype inspection of uploaded ${mediaType} "${cleanFileName}"${navicSnapshot ? ` georeferenced via ${navicSnapshot.systemName} (${navicSnapshot.dataOrigin})` : ''}. Identified ${countPeople} people, ${countVehicles} vehicles, and ${countBuildings} buildings in browser demonstration mode.`,
    temporalBaseline: {
      baselineCapturedAt: baselineIso,
      baselineLabel: 'T0 Pre-Upload Reference',
      baselineSource: 'Satellite Multispectral',
      baselineAffectedAreaSqKm: Number((affectedAreaSqKm * 0.28).toFixed(2)),
      baselineDamagedStructures: 0,
      baselinePassableCorridors: 3,
      changeNotes:
        'Simulated 24-hour baseline delta generated for uploaded media demonstration.',
    },
    detections,
  };
}

export function createNavicDemoMission(
  preset: NavicDemoPreset,
  snapshot: NavicTelemetrySnapshot
): MissionAssessment {
  const baseLat = snapshot.latitude ?? preset.referenceGcp.observedLat;
  const baseLng = snapshot.longitude ?? preset.referenceGcp.observedLng;
  const alt = snapshot.altitudeMeters ?? preset.altitudeMeters;
  const capturedAt = snapshot.timestampUtc ?? new Date().toISOString();
  const baselineIso = new Date(Date.parse(capturedAt) - 24 * 3600 * 1000).toISOString();
  const missionId = `msn-${preset.id}`;

  const cam: CameraOrientationMetadata = {
    pitchDeg: -72.0,
    yawDeg: snapshot.courseDeg ?? 90.0,
    rollDeg: 0.2,
    fovDeg: 78,
    focalLengthMm: 24,
    sensorWidthMm: 35.9,
    source: 'Sample Telemetry',
  };

  const rawBoxes: Array<{
    cls: ObjectClass;
    subLabel: string;
    bbox: { x: number; y: number; w: number; h: number };
    conf: number;
    dmg: DamageCategory;
    note: string;
  }> = [
    {
      cls: 'building',
      subLabel: 'NavIC-Tagged Primary Structure A',
      bbox: { x: 26, y: 22, w: 22, h: 24 },
      conf: 0.94,
      dmg:
        preset.disasterType === 'Coastal Flood'
          ? 'Flooded Zone'
          : preset.disasterType === 'Urban Seismic'
            ? 'Collapsed Structure'
            : 'Thermal Burn Scar',
      note: 'Projected from NavIC-tagged UAV frame center via camera footprint transform.',
    },
    {
      cls: 'building',
      subLabel: 'Secondary Structure B',
      bbox: { x: 56, y: 34, w: 18, h: 19 },
      conf: 0.9,
      dmg: 'Partially Damaged',
      note: 'Roof perimeter impact flagged against regional baseline.',
    },
    {
      cls: 'vehicle',
      subLabel: 'NDRF / Emergency Response Unit',
      bbox: { x: 42, y: 62, w: 9, h: 11 },
      conf: 0.93,
      dmg: 'Intact / Operational',
      note: 'Staged response unit located along primary access road.',
    },
    {
      cls: 'vehicle',
      subLabel: 'Stranded Transport Vehicle',
      bbox: { x: 64, y: 68, w: 8, h: 9 },
      conf: 0.87,
      dmg: preset.disasterType === 'Coastal Flood' ? 'Flooded Zone' : 'Partially Damaged',
      note: 'Immobilized civilian transport on approach lane.',
    },
    {
      cls: 'person',
      subLabel: 'Relief Spotter Pair (2)',
      bbox: { x: 35, y: 66, w: 3.5, h: 6.5 },
      conf: 0.89,
      dmg: 'Intact / Operational',
      note: 'Responder team signatures identified near staging corridor.',
    },
  ];

  const detections: DetectionRecord[] = rawBoxes.map((b, i) => {
    const projected = projectBoundingBoxToGeo({
      bbox: b.bbox,
      centerLat: baseLat,
      centerLng: baseLng,
      altitudeMeters: alt,
      cameraOrientation: cam,
    });
    return {
      id: `${missionId}-det-${i + 1}`,
      missionId,
      objectClass: b.cls,
      subLabel: b.subLabel,
      confidence: b.conf,
      bbox: b.bbox,
      lat: Number(projected.lat.toFixed(5)),
      lng: Number(projected.lng.toFixed(5)),
      coordinateSource: 'Sample Telemetry',
      timestamp: capturedAt,
      damageState: b.dmg,
      evidenceNote: `${b.note} (${snapshot.systemName})`,
    };
  });

  return {
    id: missionId,
    name: preset.title,
    sector: preset.region,
    disasterType: preset.disasterType,
    acquisitionSource: 'UAV Optical',
    sensorPlatform: `UAV-INDIA · ${snapshot.systemName}`,
    spatialResolutionMeters: 0.04,
    mediaType: 'image',
    mediaUrl: preset.mediaUrl,
    isSample: true,
    isSimulatedAnalysis: true,
    capturedAt,
    droneId: 'UAV-NAVIC-IN01',
    altitudeMeters: alt,
    centerLat: baseLat,
    centerLng: baseLng,
    gnss: mapSnapshotToGnssMetadata(snapshot),
    cameraOrientation: cam,
    navicSnapshot: snapshot,
    affectedAreaSqKm: 3.45,
    severity: preset.disasterType === 'Urban Seismic' ? 'Critical' : 'Severe',
    severityIndex: preset.disasterType === 'Urban Seismic' ? 91 : 80,
    summary: `${preset.summary} Note: Simulated AI detections paired with demonstration NMEA NavIC fix.`,
    temporalBaseline: {
      baselineCapturedAt: baselineIso,
      baselineLabel: 'T0 Pre-Event Regional Orthomosaic',
      baselineSource: 'Satellite Multispectral',
      baselineAffectedAreaSqKm: 0.65,
      baselineDamagedStructures: 0,
      baselinePassableCorridors: 3,
      changeNotes:
        'Demonstration India corridor multi-temporal comparison tied to NavIC NMEA fix.',
    },
    detections,
  };
}

export function createAffectedZoneForMission(mission: MissionAssessment) {
  const halfDelta = Math.max(0.0025, Math.sqrt(mission.affectedAreaSqKm) * 0.0022);
  return {
    id: `zone-${mission.id}`,
    missionId: mission.id,
    name: `${mission.sector} Impact Zone`,
    severity: mission.severity,
    disasterType: mission.disasterType,
    areaSqKm: mission.affectedAreaSqKm,
    estimatedPopulation: Math.round(mission.affectedAreaSqKm * 450),
    coordinateSource: 'Sample Telemetry' as const,
    polygon: [
      [mission.centerLat + halfDelta, mission.centerLng - halfDelta],
      [mission.centerLat + halfDelta, mission.centerLng + halfDelta],
      [mission.centerLat - halfDelta, mission.centerLng + halfDelta],
      [mission.centerLat - halfDelta, mission.centerLng - halfDelta],
    ] as [number, number][],
  };
}

export function buildCollaborativeAgentPlan(mission: MissionAssessment): CollaborativePlan {
  const people = mission.detections.filter((d) => d.objectClass === 'person');
  const vehicles = mission.detections.filter((d) => d.objectClass === 'vehicle');
  const buildings = mission.detections.filter((d) => d.objectClass === 'building');

  const severeStructures = buildings.filter(
    (b) =>
      b.damageState === 'Collapsed Structure' ||
      b.damageState === 'Thermal Burn Scar' ||
      b.damageState === 'Flooded Zone'
  );

  const avgConfidence =
    mission.detections.length > 0
      ? Number(
          (
            mission.detections.reduce((sum, d) => sum + d.confidence, 0) /
            mission.detections.length
          ).toFixed(2)
        )
      : 0.85;

  const agents: AgentStepResult[] = [
    {
      id: 'image-analysis',
      name: 'Image Analysis Agent',
      role: 'Aerial & Satellite Object Extraction',
      status: 'Completed',
      taskDescription:
        'Detects people, vehicles, and building footprints across UAV and satellite frames.',
      inputContext: `${mission.acquisitionSource} · ${mission.mediaType.toUpperCase()} · ${mission.sensorPlatform}`,
      outputSummary: `Extracted ${mission.detections.length} objects (${people.length} people, ${vehicles.length} vehicles, ${buildings.length} buildings) at ${(avgConfidence * 100).toFixed(0)}% mean confidence.`,
      findings: [
        `People signatures isolated: ${people.length} (${people.map((p) => p.subLabel).slice(0, 2).join(', ') || 'None'})`,
        `Vehicle clusters tracked: ${vehicles.length} units across primary access lanes`,
        `Structural footprints indexed: ${buildings.length} buildings`,
      ],
      confidence: avgConfidence,
      latencyMs: 320,
    },
    {
      id: 'damage-assessment',
      name: 'Damage Assessment Agent',
      role: 'Multi-Temporal & Structural Triage',
      status: 'Completed',
      taskDescription:
        'Classifies structural integrity, flood inundation, and thermal burn exposure against T0 baselines.',
      inputContext: `${buildings.length} structures + ${mission.temporalBaseline.baselineLabel}`,
      outputSummary: `Classified sector at ${mission.severity} severity (${mission.severityIndex}/100) with ${severeStructures.length} high-risk structures.`,
      findings: [
        `High-risk buildings flagged: ${severeStructures.length} of ${buildings.length}`,
        `Primary hazard vector: ${mission.disasterType} across ${mission.affectedAreaSqKm} km²`,
        severeStructures[0]
          ? `Lead evidence: ${severeStructures[0].subLabel} — ${severeStructures[0].evidenceNote}`
          : 'No catastrophic roof collapse observed in primary frame.',
      ],
      confidence: Math.max(0.78, Number((avgConfidence - 0.03).toFixed(2))),
      latencyMs: 410,
    },
    {
      id: 'geospatial-analysis',
      name: 'Geospatial Analysis Agent',
      role: 'Coordinate Projection & Corridor Mapping',
      status: 'Completed',
      taskDescription:
        'Projects detections onto WGS84 coordinates, checks GCP accuracy, and maps road & shelter proximity.',
      inputContext: `Center ${mission.centerLat.toFixed(4)}, ${mission.centerLng.toFixed(4)} (${mission.detections[0]?.coordinateSource ?? 'Sample Telemetry'})`,
      outputSummary: `Correlated ${mission.affectedAreaSqKm} km² hazard polygon against arterial roads and verified trauma centers.`,
      findings: [
        `Centroid anchored at ${mission.centerLat.toFixed(4)}° N, ${Math.abs(mission.centerLng).toFixed(4)}° W`,
        mission.disasterType === 'Coastal Flood'
          ? 'Feeder lanes inundated; I-45 Causeway elevated deck remains passable.'
          : mission.disasterType === 'Urban Seismic'
            ? 'East Alda Ave obstructed by concrete apron; south approach clear for EMS.'
            : 'Ridge Firebreak Road clear for tanker staging; western slope restricted.',
        'Nearest verified trauma hospital within 3.2 km aerial radius.',
      ],
      confidence: 0.91,
      latencyMs: 280,
    },
    {
      id: 'resource-planning',
      name: 'Resource Planning Agent',
      role: 'Fleet & Medical Allocation',
      status: 'Completed',
      taskDescription:
        'Computes required search-and-rescue teams, medical transport, and shelter bed allocations.',
      inputContext: `${people.length} visible persons · ${severeStructures.length} severe structures · ${mission.affectedAreaSqKm} km²`,
      outputSummary:
        mission.disasterType === 'Coastal Flood'
          ? 'Allocated 2 swift-water boat crews, 1 high-clearance medical truck, and 120 shelter cots.'
          : mission.disasterType === 'Urban Seismic'
            ? 'Allocated 2 heavy USAR shoring teams, 3 ALS ambulances, and 1 structural engineer unit.'
            : 'Allocated 3 wildland/structure engines, 1 aerial water drop request, and 1 utility isolation crew.',
      findings: [
        `Staged vehicles already in frame: ${vehicles.length}`,
        'Reserved 18 ICU trauma beds at Metro Trauma & Burn Center (Field Verified)',
        'Pre-staged Civic Arena Shelter overflow capacity for displaced residents',
      ],
      confidence: 0.87,
      latencyMs: 360,
    },
    {
      id: 'response-recommendation',
      name: 'Emergency Response Recommendation Agent',
      role: 'Explainable Command Synthesis',
      status: 'Completed',
      taskDescription:
        'Synthesizes all four upstream agent outputs into ranked, explainable dispatch priorities.',
      inputContext: 'Fused Vision + Multi-Temporal Damage + GIS Corridor + Resource Inventory',
      outputSummary: `Issued 3 prioritized field directives for ${mission.sector} with full evidence traceability.`,
      findings: [
        'Directive P1 targets immediate life-safety extraction and perimeter stabilization.',
        'Directive P2 secures unobstructed EMS egress routes.',
        'Directive P3 establishes secondary drone sweep & shelter intake.',
      ],
      confidence: 0.9,
      latencyMs: 295,
    },
  ];

  const priorities: ResponsePriorityAction[] =
    mission.disasterType === 'Coastal Flood'
      ? [
          {
            id: 'pri-1',
            priority: 'P1 Immediate',
            sector: mission.sector,
            actionTitle: 'Deploy Swift-Water Craft from Causeway Deck to Structures #114–#124',
            assignedUnits: 'Swift-Water Team Alpha · 2 Inflatable Boats',
            targetCoordinates: `${mission.centerLat.toFixed(4)}, ${mission.centerLng.toFixed(4)}`,
            rationale:
              'Image & Damage agents detected stranded vehicles and partially damaged roofs cut off by standing water while bridge deck staging remains dry.',
          },
          {
            id: 'pri-2',
            priority: 'P2 Urgent',
            sector: 'Elevated Causeway Approach',
            actionTitle: 'Maintain One-Way Emergency Corridor on I-45 Overpass',
            assignedUnits: 'Traffic Control Unit 4 · EMS Van 02',
            targetCoordinates: '29.7338, -95.3173',
            rationale:
              'Geospatial agent confirms South Basin Feeder Blvd is inundated; overpass is the sole dry artery to Bayshore Regional Medical.',
          },
          {
            id: 'pri-3',
            priority: 'P3 Sustainment',
            sector: 'Civic Arena Relief Zone',
            actionTitle: 'Activate 120 Flood-Evacuee Cots & Medical Triage Intake',
            assignedUnits: 'Shelter Logistics Team · Red Cross Liaison',
            targetCoordinates: '29.7572, -95.3625',
            rationale:
              'Resource agent matched displaced household estimate against verified capacity at Civic Arena Shelter.',
          },
        ]
      : mission.disasterType === 'Urban Seismic'
        ? [
            {
              id: 'pri-1',
              priority: 'P1 Immediate',
              sector: 'City Harbor Commercial Complex',
              actionTitle: 'Initiate USAR Void-Space Acoustic Search & Debris Stabilization',
              assignedUnits: 'Heavy USAR Task Force 1 · K9 Search Pair',
              targetCoordinates: '29.7499, -95.3522',
              rationale:
                'Damage agent flagged 97%-confidence multi-story concrete collapse; immediate void inspection required before heavy lifting.',
            },
            {
              id: 'pri-2',
              priority: 'P2 Urgent',
              sector: 'East Alda & Masonry Annex',
              actionTitle: 'Enforce 60m Collapse Exclusion Zone & Reroute EMS Southbound',
              assignedUnits: 'EMS Units 12 & 19 · Structural Safety Officer',
              targetCoordinates: '29.7491, -95.3529',
              rationale:
                'Diagonal shear cracks on East Masonry Annex create secondary collapse hazard during aftershocks.',
            },
            {
              id: 'pri-3',
              priority: 'P3 Sustainment',
              sector: 'Metro Trauma Corridor',
              actionTitle: 'Pre-Alert Trauma Bays & Dispatch Additional ALS Transport',
              assignedUnits: 'Metro Trauma Receiving · 2 Reserve ALS Ambulances',
              targetCoordinates: '29.7438, -95.3412',
              rationale:
                'Resource planner verified 18 open ICU beds 1.4 km south of the collapse perimeter.',
            },
          ]
        : [
            {
              id: 'pri-1',
              priority: 'P1 Immediate',
              sector: mission.sector,
              actionTitle: 'Hold Ridge Asphalt Firebreak & Cool Active Spot Fires',
              assignedUnits: 'Engines 42, 18 · Battalion Tanker 09',
              targetCoordinates: `${mission.centerLat.toFixed(4)}, ${mission.centerLng.toFixed(4)}`,
              rationale:
                'Image & Damage agents confirm burn scar terminates at the road; protecting intact eastern homes depends on holding this line.',
            },
            {
              id: 'pri-2',
              priority: 'P2 Urgent',
              sector: 'Ridge Utility Span',
              actionTitle: 'De-Energize Overhead Lines Along Burned Slope',
              assignedUnits: 'Utility Incident Crew · Safety Spotter',
              targetCoordinates: '29.7649, -95.3812',
              rationale:
                'Downed conductors near charred poles pose secondary ignition and responder electrocution risks.',
            },
            {
              id: 'pri-3',
              priority: 'P3 Sustainment',
              sector: 'Westside High Relief Center',
              actionTitle: 'Stage Clean-Air Shelter & Respiratory Triage',
              assignedUnits: 'Shelter Medical Team · UAV Thermal Re-Sweep',
              targetCoordinates: '29.7568, -95.3765',
              rationale:
                'Smoke plume trajectory impacts hillside residents; secondary UAV pass scheduled in 30 minutes.',
            },
          ];

  return {
    missionId: mission.id,
    generatedAt: new Date().toISOString(),
    isSimulated: mission.isSimulatedAnalysis,
    executiveBrief: `Collaborative 5-agent assessment for ${mission.name} (${mission.sector}, ${mission.acquisitionSource}) classified the incident as ${mission.severity} (${mission.severityIndex}/100) across ${mission.affectedAreaSqKm} km². Upstream vision detected ${people.length} people, ${vehicles.length} vehicles, and ${buildings.length} structures. Note: Simulated prototype pipeline active.`,
    agents,
    priorities,
  };
}
