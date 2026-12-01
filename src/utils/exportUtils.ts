import {
  AffectedZone,
  CollaborativePlan,
  DetectionRecord,
  MissionAssessment,
} from '../types/disaster';

function triggerDownload(content: string | Blob, filename: string, mimeType: string) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Escapes CSV fields per RFC 4180 and neutralizes spreadsheet formula injection
 * when a string cell begins with =, +, -, @, tab, or carriage return.
 */
export function escapeCsvCell(value: string | number): string {
  let str = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateDetectionsCsvString(
  mission: MissionAssessment,
  detections: DetectionRecord[]
): string {
  const headers = [
    'detection_id',
    'mission_id',
    'mission_name',
    'acquisition_source',
    'gnss_system',
    'gnss_data_origin',
    'sector',
    'object_class',
    'sub_label',
    'confidence_score',
    'damage_state',
    'latitude',
    'longitude',
    'altitude_m',
    'coordinate_source',
    'timestamp_utc',
    'analysis_mode',
    'evidence_note',
  ];

  const rows = detections.map((d) =>
    [
      d.id,
      mission.id,
      mission.name,
      mission.acquisitionSource,
      mission.gnss.systemName ?? 'Standard GNSS',
      mission.gnss.dataOrigin ?? mission.gnss.provenance,
      mission.sector,
      d.objectClass,
      d.subLabel,
      d.confidence.toFixed(2),
      d.damageState,
      d.lat.toFixed(5),
      d.lng.toFixed(5),
      mission.altitudeMeters !== null ? mission.altitudeMeters.toFixed(1) : 'Unavailable',
      d.coordinateSource,
      d.timestamp,
      mission.isSimulatedAnalysis ? 'Simulated Demonstration' : 'Model Inference',
      d.evidenceNote,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

export function downloadDetectionsCsv(
  mission: MissionAssessment,
  detections: DetectionRecord[]
) {
  const csv = generateDetectionsCsvString(mission, detections);
  const slug = mission.id.replace(/[^a-z0-9-_]/gi, '_');
  triggerDownload(csv, `disaster-x_${slug}_detections.csv`, 'text/csv;charset=utf-8;');
}

export function generateGeoJsonObject(
  mission: MissionAssessment,
  detections: DetectionRecord[],
  zones: AffectedZone[]
) {
  const detectionFeatures = detections.map((d) => ({
    type: 'Feature' as const,
    id: d.id,
    geometry: {
      type: 'Point' as const,
      coordinates: [d.lng, d.lat],
    },
    properties: {
      featureType: 'detection',
      missionId: mission.id,
      missionName: mission.name,
      acquisitionSource: mission.acquisitionSource,
      objectClass: d.objectClass,
      subLabel: d.subLabel,
      confidence: d.confidence,
      damageState: d.damageState,
      coordinateSource: d.coordinateSource,
      timestamp: d.timestamp,
      simulatedOutput: mission.isSimulatedAnalysis,
      evidenceNote: d.evidenceNote,
    },
  }));

  const missionZones = zones.filter((z) => z.missionId === mission.id);
  const zoneFeatures = missionZones.map((z) => {
    const ring = [...z.polygon, z.polygon[0]].map(([lat, lng]) => [lng, lat]);
    return {
      type: 'Feature' as const,
      id: z.id,
      geometry: {
        type: 'Polygon' as const,
        coordinates: [ring],
      },
      properties: {
        featureType: 'affected_zone',
        name: z.name,
        severity: z.severity,
        disasterType: z.disasterType,
        areaSqKm: z.areaSqKm,
        estimatedPopulation: z.estimatedPopulation,
        coordinateSource: z.coordinateSource,
      },
    };
  });

  return {
    type: 'FeatureCollection' as const,
    metadata: {
      platform: 'DISASTER-X AI',
      missionId: mission.id,
      acquisitionSource: mission.acquisitionSource,
      gnssSystem: mission.gnss.systemName ?? 'Standard GNSS',
      gnssDataOrigin: mission.gnss.dataOrigin ?? mission.gnss.provenance,
      altitudeMeters: mission.altitudeMeters,
      cameraOrientation: mission.cameraOrientation,
      generatedAt: new Date().toISOString(),
      simulatedAnalysis: mission.isSimulatedAnalysis,
    },
    features: [...zoneFeatures, ...detectionFeatures],
  };
}

export function downloadGeoJson(
  mission: MissionAssessment,
  detections: DetectionRecord[],
  zones: AffectedZone[]
) {
  const geojson = generateGeoJsonObject(mission, detections, zones);
  const slug = mission.id.replace(/[^a-z0-9-_]/gi, '_');
  triggerDownload(
    JSON.stringify(geojson, null, 2),
    `disaster-x_${slug}_geospatial.geojson`,
    'application/geo+json;charset=utf-8;'
  );
}

export function generateSummaryReportText(
  mission: MissionAssessment,
  plan: CollaborativePlan
): string {
  const people = mission.detections.filter((d) => d.objectClass === 'person').length;
  const vehicles = mission.detections.filter((d) => d.objectClass === 'vehicle').length;
  const buildings = mission.detections.filter((d) => d.objectClass === 'building').length;

  return [
    '# DISASTER-X AI — SITUATION ASSESSMENT REPORT',
    `Mission: ${mission.name} (${mission.id})`,
    `Sector: ${mission.sector}`,
    `Acquisition Source: ${mission.acquisitionSource} (${mission.sensorPlatform})`,
    `Hazard Category: ${mission.disasterType}`,
    `Severity Classification: ${mission.severity} (${mission.severityIndex}/100 index)`,
    `Estimated Affected Area: ${mission.affectedAreaSqKm} km²`,
    `Captured Timestamp: ${mission.capturedAt}`,
    `Navigation System: ${mission.gnss.systemName ?? 'Standard GNSS'} (${mission.gnss.fixType} · Origin: ${mission.gnss.dataOrigin ?? mission.gnss.provenance})`,
    `Center Coordinates: ${mission.centerLat.toFixed(5)}, ${mission.centerLng.toFixed(5)} · Altitude: ${mission.altitudeMeters !== null ? `${mission.altitudeMeters} m` : 'Unavailable'}`,
    `Analysis Mode: ${mission.isSimulatedAnalysis ? 'SIMULATED DEMONSTRATION MODE (Prototype)' : 'Live Inference'}`,
    '',
    '## 1. EXECUTIVE BRIEF',
    plan.executiveBrief,
    '',
    '## 2. DETECTION TOTALS',
    `- People Detected: ${people}`,
    `- Vehicles Detected: ${vehicles}`,
    `- Buildings Detected: ${buildings}`,
    `- Total Objects Indexed: ${mission.detections.length}`,
    '',
    '## 3. PRIORITIZED RESPONSE DIRECTIVES',
    ...plan.priorities.map(
      (p) =>
        `### [${p.priority}] ${p.actionTitle}\n- Assigned Units: ${p.assignedUnits}\n- Target Coordinates: ${p.targetCoordinates}\n- Rationale: ${p.rationale}`
    ),
    '',
    '## 4. DETECTION INVENTORY',
    ...mission.detections.map(
      (d) =>
        `- ${d.id} | ${d.objectClass.toUpperCase()} (${d.subLabel}) | Conf: ${(d.confidence * 100).toFixed(0)}% | ${d.damageState} | ${d.lat.toFixed(5)}, ${d.lng.toFixed(5)} [${d.coordinateSource}]`
    ),
  ].join('\n');
}

export function downloadSummaryReport(
  mission: MissionAssessment,
  plan: CollaborativePlan
) {
  const text = generateSummaryReportText(mission, plan);
  const slug = mission.id.replace(/[^a-z0-9-_]/gi, '_');
  triggerDownload(text, `disaster-x_${slug}_report.md`, 'text/markdown;charset=utf-8;');
}
