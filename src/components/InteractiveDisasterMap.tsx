import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, Filter, Layers } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  INDIA_SAMPLE_INFRASTRUCTURE,
  INDIA_SAMPLE_ROADS,
} from '../data/navicSamples';
import {
  AFFECTED_ZONES,
  GROUND_CONTROL_POINTS,
  INFRASTRUCTURE_NODES,
  ROAD_SEGMENTS,
} from '../data/sampleMissions';
import { createAffectedZoneForMission } from '../services/inferenceAdapter';
import { GroundControlPoint, MissionAssessment } from '../types/disaster';
import { computeGeoreferencingAccuracy } from '../utils/analytics';
import { GeoreferencingPanel } from './GeoreferencingPanel';
import { MissionSelectorBar } from './MissionSelectorBar';
import { CoordinateSourceText } from './StatusIndicator';

interface InteractiveDisasterMapProps {
  missions: MissionAssessment[];
  activeMission: MissionAssessment;
  gcpList?: GroundControlPoint[];
  onAddGcp?: (gcp: GroundControlPoint) => void;
  onSelectMission: (missionId: string) => void;
}

function buildSafePopup(
  lines: Array<{ text: string; color?: string; bold?: boolean; mono?: boolean }>
) {
  const container = document.createElement('div');
  container.style.minWidth = '210px';
  container.style.fontSize = '12px';
  container.style.lineHeight = '1.5';

  lines.forEach((line, idx) => {
    const el = document.createElement('div');
    el.textContent = line.text;
    if (line.color) el.style.color = line.color;
    if (line.bold) el.style.fontWeight = '700';
    if (line.mono) {
      el.style.fontFamily = 'JetBrains Mono, monospace';
      el.style.fontSize = '11px';
    }
    if (idx > 0) el.style.marginTop = '3px';
    container.appendChild(el);
  });

  return container;
}

export function InteractiveDisasterMap({
  missions,
  activeMission,
  gcpList: externalGcpList,
  onAddGcp: externalOnAddGcp,
  onSelectMission,
}: InteractiveDisasterMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number }>({
    lat: activeMission.centerLat,
    lng: activeMission.centerLng,
  });

  const [localGcpList, setLocalGcpList] = useState<GroundControlPoint[]>(GROUND_CONTROL_POINTS);
  const gcpList = externalGcpList ?? localGcpList;
  const handleAddGcp = externalOnAddGcp ?? ((gcp: GroundControlPoint) => setLocalGcpList((prev) => [gcp, ...prev]));

  const [showPeople, setShowPeople] = useState(true);
  const [showVehicles, setShowVehicles] = useState(true);
  const [showBuildings, setShowBuildings] = useState(true);
  const [showZones, setShowZones] = useState(true);
  const [showRoads, setShowRoads] = useState(true);
  const [showInfra, setShowInfra] = useState(true);
  const [showGcps, setShowGcps] = useState(true);
  const [sourceFilter, setSourceFilter] = useState<'All' | 'Sample Telemetry' | 'Field Verified'>(
    'All'
  );

  const hasIndiaMission = useMemo(
    () =>
      missions.some(
        (m) => m.centerLat >= 6 && m.centerLat <= 38 && m.centerLng >= 68 && m.centerLng <= 98
      ),
    [missions]
  );

  const visibleRoads = useMemo(
    () => (hasIndiaMission ? [...ROAD_SEGMENTS, ...INDIA_SAMPLE_ROADS] : ROAD_SEGMENTS),
    [hasIndiaMission]
  );

  const visibleInfra = useMemo(
    () =>
      hasIndiaMission
        ? [...INFRASTRUCTURE_NODES, ...INDIA_SAMPLE_INFRASTRUCTURE]
        : INFRASTRUCTURE_NODES,
    [hasIndiaMission]
  );

  const allDetections = useMemo(
    () => missions.flatMap((m) => m.detections),
    [missions]
  );

  const allZones = useMemo(() => {
    const uploadedZones = missions
      .filter((m) => !m.isSample || m.id.startsWith('msn-navic-'))
      .map((m) => createAffectedZoneForMission(m));
    return [...AFFECTED_ZONES, ...uploadedZones];
  }, [missions]);

  const gcpAccuracy = useMemo(
    () => computeGeoreferencingAccuracy(gcpList, 10),
    [gcpList]
  );

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [activeMission.centerLat, activeMission.centerLng],
      zoom: 13,
      zoomControl: true,
    });

    const GraticuleLayer = L.GridLayer.extend({
      createTile(coords: L.Coords) {
        const tile = document.createElement('canvas');
        const size = this.getTileSize();
        tile.width = size.x;
        tile.height = size.y;
        const ctx = tile.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#070D1A';
          ctx.fillRect(0, 0, size.x, size.y);
          ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
          ctx.lineWidth = 1;
          ctx.strokeRect(0, 0, size.x, size.y);

          ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
          ctx.beginPath();
          ctx.moveTo(size.x / 2, 0);
          ctx.lineTo(size.x / 2, size.y);
          ctx.moveTo(0, size.y / 2);
          ctx.lineTo(size.x, size.y / 2);
          ctx.stroke();

          ctx.fillStyle = 'rgba(148, 163, 184, 0.32)';
          ctx.font = '10px JetBrains Mono, monospace';
          ctx.fillText(`Z${coords.z}:${coords.x},${coords.y}`, 8, 16);
        }
        return tile;
      },
    });
    new (GraticuleLayer as unknown as new () => L.GridLayer)().addTo(map);

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    layerGroupRef.current = group;

    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      setCursorCoords({ lat: e.latlng.lat, lng: e.latlng.lng });
    });

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.flyTo([activeMission.centerLat, activeMission.centerLng], 15, {
      duration: 0.65,
    });
  }, [activeMission.id, activeMission.centerLat, activeMission.centerLng]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (showZones) {
      allZones.forEach((zone) => {
        if (sourceFilter !== 'All' && zone.coordinateSource !== sourceFilter) return;
        const color =
          zone.severity === 'Critical'
            ? '#FB7185'
            : zone.severity === 'Severe'
              ? '#FACC15'
              : '#38BDF8';

        const poly = L.polygon(zone.polygon, {
          color,
          weight: 2,
          dashArray: '6 4',
          fillColor: color,
          fillOpacity: 0.14,
        });

        poly.bindPopup(
          buildSafePopup([
            { text: zone.name, color: '#F8FAFC', bold: true },
            { text: `${zone.disasterType} · ${zone.severity}`, color: '#FACC15', mono: true },
            {
              text: `Area: ${zone.areaSqKm} km² · Est. Pop: ${zone.estimatedPopulation.toLocaleString()}`,
              color: '#CBD5E1',
            },
            { text: `Provenance: ${zone.coordinateSource}`, color: '#94A3B8', mono: true },
          ])
        );
        poly.addTo(group);
      });
    }

    if (showRoads) {
      visibleRoads.forEach((road) => {
        if (sourceFilter !== 'All' && road.coordinateSource !== sourceFilter) return;
        const color =
          road.status === 'Passable'
            ? '#22C55E'
            : road.status === 'Flooded'
              ? '#38BDF8'
              : '#EF4444';

        const line = L.polyline(road.coords, {
          color,
          weight: road.status === 'Passable' ? 4 : 3.5,
          dashArray: road.status === 'Passable' ? undefined : '8 6',
          opacity: 0.9,
        });

        line.bindPopup(
          buildSafePopup([
            { text: road.name, color: '#F8FAFC', bold: true },
            { text: `Road Status: ${road.status}`, color, bold: true },
            { text: `Provenance: ${road.coordinateSource}`, color: '#94A3B8', mono: true },
          ])
        );
        line.addTo(group);
      });
    }

    if (showInfra) {
      visibleInfra.forEach((node) => {
        if (sourceFilter !== 'All' && node.coordinateSource !== sourceFilter) return;
        const badgeChar =
          node.type === 'Hospital' ? 'H' : node.type === 'Shelter' ? 'S' : 'U';
        const bg =
          node.type === 'Hospital'
            ? '#10B981'
            : node.type === 'Shelter'
              ? '#FACC15'
              : '#E2E8F0';

        const badgeEl = document.createElement('div');
        badgeEl.textContent = badgeChar;
        badgeEl.style.cssText = `width:24px;height:24px;border-radius:4px;background:${bg};color:#060B16;font-weight:700;font-family:JetBrains Mono,monospace;font-size:12px;display:flex;align-items:center;justify-content:center;border:2px solid #060B16;box-shadow:0 2px 8px rgba(0,0,0,0.6)`;

        const icon = L.divIcon({
          className: 'disaster-x-infra-pin',
          html: badgeEl,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        });

        const marker = L.marker([node.lat, node.lng], { icon });
        marker.bindPopup(
          buildSafePopup([
            { text: node.name, color: '#F8FAFC', bold: true },
            { text: `${node.type} · ${node.operationalStatus}`, color: '#FACC15', mono: true },
            { text: node.capacityLabel, color: '#CBD5E1' },
            { text: `${node.lat.toFixed(4)}, ${node.lng.toFixed(4)}`, color: '#94A3B8', mono: true },
            {
              text:
                node.coordinateSource === 'Field Verified'
                  ? '✓ Field Verified Location'
                  : '○ Sample Telemetry',
              color: node.coordinateSource === 'Field Verified' ? '#34D399' : '#94A3B8',
              mono: true,
            },
          ])
        );
        marker.addTo(group);
      });
    }

    if (showGcps && sourceFilter !== 'Sample Telemetry') {
      gcpAccuracy.residuals.forEach((gcp) => {
        const refMarker = L.circleMarker([gcp.referenceLat, gcp.referenceLng], {
          radius: 6,
          color: '#34D399',
          weight: 2,
          fillColor: '#060B16',
          fillOpacity: 1,
        });
        refMarker.bindPopup(
          buildSafePopup([
            { text: `Reference GCP: ${gcp.label}`, color: '#34D399', bold: true },
            { text: `Planar Offset: ${gcp.errorMeters.toFixed(2)} m`, color: '#FACC15', mono: true },
            {
              text: `Ref: ${gcp.referenceLat.toFixed(5)}, ${gcp.referenceLng.toFixed(5)}`,
              color: '#CBD5E1',
              mono: true,
            },
            { text: `Provenance: ${gcp.referenceSource}`, color: '#94A3B8', mono: true },
          ])
        );
        refMarker.addTo(group);
      });
    }

    allDetections.forEach((det) => {
      if (sourceFilter !== 'All' && det.coordinateSource !== sourceFilter) return;
      if (det.objectClass === 'person' && !showPeople) return;
      if (det.objectClass === 'vehicle' && !showVehicles) return;
      if (det.objectClass === 'building' && !showBuildings) return;

      const color =
        det.objectClass === 'person'
          ? '#FACC15'
          : det.objectClass === 'vehicle'
            ? '#38BDF8'
            : '#FB7185';

      const circle = L.circleMarker([det.lat, det.lng], {
        radius: det.objectClass === 'building' ? 7 : 5.5,
        color: '#060B16',
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.92,
      });

      circle.bindPopup(
        buildSafePopup([
          {
            text: `${det.objectClass.toUpperCase()} · ${(det.confidence * 100).toFixed(0)}% Conf (Simulated)`,
            color,
            bold: true,
            mono: true,
          },
          { text: det.subLabel, color: '#F8FAFC', bold: true },
          { text: `State: ${det.damageState}`, color: '#CBD5E1' },
          { text: `${det.lat.toFixed(5)}, ${det.lng.toFixed(5)}`, color: '#94A3B8', mono: true },
          { text: `Provenance: ${det.coordinateSource}`, color: '#94A3B8', mono: true },
        ])
      );
      circle.addTo(group);
    });
  }, [
    allDetections,
    allZones,
    visibleRoads,
    visibleInfra,
    gcpAccuracy.residuals,
    showPeople,
    showVehicles,
    showBuildings,
    showZones,
    showRoads,
    showInfra,
    showGcps,
    sourceFilter,
  ]);

  const jumpToSector = (lat: number, lng: number, missionId?: string) => {
    if (missionId) onSelectMission(missionId);
    mapInstanceRef.current?.flyTo([lat, lng], 15, { duration: 0.6 });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-yellow-400">
            Geospatial Command · Leaflet WGS84 Projection
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            Interactive Disaster Map &amp; Georeferencing
          </h1>
        </div>

        <MissionSelectorBar
          label="Center Sector:"
          missions={missions}
          activeMissionId={activeMission.id}
          onSelect={(id) => {
            const target = missions.find((m) => m.id === id);
            if (target) jumpToSector(target.centerLat, target.centerLng, target.id);
          }}
        />
      </div>

      {/* Main Map + Control Sidebar */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <aside
          aria-label="Map layer and coordinate provenance controls"
          className="xl:col-span-3 border border-slate-800 bg-[#0B1324] rounded-lg p-5 space-y-5 flex flex-col justify-between"
        >
          <div className="space-y-5">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Layers className="w-4 h-4 text-yellow-400" aria-hidden="true" />
                <span>Map Layers</span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Toggle detection markers, hazard zones, roads, GCPs, and facilities
              </p>

              <div className="mt-3 space-y-2 text-xs">
                {[
                  { id: 'layer-people', label: 'People Detections', checked: showPeople, set: setShowPeople, swatch: 'bg-yellow-400' },
                  { id: 'layer-vehicles', label: 'Vehicle Detections', checked: showVehicles, set: setShowVehicles, swatch: 'bg-sky-400' },
                  { id: 'layer-buildings', label: 'Building Detections', checked: showBuildings, set: setShowBuildings, swatch: 'bg-rose-400' },
                  { id: 'layer-zones', label: 'Affected Hazard Zones', checked: showZones, set: setShowZones, swatch: 'bg-yellow-400/40 border border-yellow-400' },
                  { id: 'layer-roads', label: 'Roadway Corridors', checked: showRoads, set: setShowRoads, swatch: 'bg-emerald-400' },
                  { id: 'layer-infra', label: 'Hospitals & Shelters', checked: showInfra, set: setShowInfra, swatch: 'bg-emerald-500' },
                  { id: 'layer-gcps', label: 'Reference GCPs', checked: showGcps, set: setShowGcps, swatch: 'border-2 border-emerald-400 bg-transparent' },
                ].map((item) => (
                  <label
                    key={item.id}
                    htmlFor={item.id}
                    className="flex items-center justify-between p-2 rounded bg-[#070D1A] border border-slate-800/80 cursor-pointer hover:border-slate-700"
                  >
                    <span className="inline-flex items-center gap-2 text-slate-200">
                      <span className={`w-2.5 h-2.5 rounded-xs inline-block ${item.swatch}`} aria-hidden="true" />
                      {item.label}
                    </span>
                    <input
                      id={item.id}
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => item.set(e.target.checked)}
                      className="accent-yellow-400 cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800">
              <div className="flex items-center gap-2 text-xs font-semibold text-white mb-2">
                <Filter className="w-3.5 h-3.5 text-yellow-400" aria-hidden="true" />
                <span>Coordinate Provenance Filter</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5" role="group" aria-label="Filter by coordinate source">
                {(['All', 'Sample Telemetry', 'Field Verified'] as const).map((src) => (
                  <button
                    key={src}
                    type="button"
                    aria-pressed={sourceFilter === src}
                    onClick={() => setSourceFilter(src)}
                    className={`px-3 py-1.5 text-left text-xs rounded border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 ${
                      sourceFilter === src
                        ? 'bg-yellow-400 text-slate-950 border-yellow-400 font-semibold'
                        : 'bg-[#070D1A] text-slate-300 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    {src}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 text-[11px] text-slate-400 space-y-1.5">
            <p className="font-semibold text-slate-200">Coordinate Provenance Key</p>
            <p className="text-emerald-400 font-mono">✓ Field Verified: Hospitals, hubs &amp; RTK GCPs</p>
            <p className="text-slate-400 font-mono">○ Sample Telemetry: Simulated detection pins</p>
          </div>
        </aside>

        {/* Leaflet Map Viewport */}
        <section
          aria-label="Interactive geospatial map canvas"
          className="xl:col-span-9 border border-slate-800 bg-[#0B1324] rounded-lg overflow-hidden flex flex-col"
        >
          <div className="px-5 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-[#080F1E]">
            <div className="flex items-center gap-4 text-xs font-mono">
              <span className="text-emerald-400">― Passable Road</span>
              <span className="text-sky-400">- - Flooded Road</span>
              <span className="text-rose-400">- - Obstructed Road</span>
            </div>
            <div className="inline-flex items-center gap-2 font-mono text-xs text-yellow-400 tabular-nums">
              <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {Math.abs(cursorCoords.lat).toFixed(5)}° {cursorCoords.lat >= 0 ? 'N' : 'S'},{' '}
                {Math.abs(cursorCoords.lng).toFixed(5)}° {cursorCoords.lng >= 0 ? 'E' : 'W'}
              </span>
            </div>
          </div>

          <div ref={mapContainerRef} className="w-full h-[520px] lg:h-[580px] z-10" />
        </section>
      </div>

      {/* Georeferencing Metadata + <= 10m Accuracy Evaluation Panel */}
      <GeoreferencingPanel
        activeMission={activeMission}
        gcpList={gcpList}
        onAddGcp={handleAddGcp}
        onJumpToPoint={(lat, lng) => jumpToSector(lat, lng)}
      />

      {/* Infrastructure & Coordinate Registry Table */}
      <section
        aria-label="Hospitals and emergency shelters registry"
        className="border border-slate-800 bg-[#0B1324] rounded-lg overflow-hidden"
      >
        <div className="p-5 border-b border-slate-800">
          <h2 className="font-display text-base font-semibold text-white">
            Hospitals, Shelters &amp; Staging Registry
          </h2>
          <p className="text-xs text-slate-400">
            Click any facility row to center the Leaflet map on its coordinates
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-mono text-slate-400 bg-[#080F1E]">
                <th className="py-3 px-5 font-medium">Facility Name</th>
                <th className="py-3 px-4 font-medium">Type</th>
                <th className="py-3 px-4 font-medium">Capacity &amp; Readiness</th>
                <th className="py-3 px-4 font-medium">Coordinates</th>
                <th className="py-3 px-5 font-medium">Provenance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-xs">
              {visibleInfra.map((node) => (
                <tr
                  key={node.id}
                  tabIndex={0}
                  onClick={() => jumpToSector(node.lat, node.lng)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      jumpToSector(node.lat, node.lng);
                    }
                  }}
                  className="hover:bg-slate-800/40 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-yellow-400"
                >
                  <td className="py-3 px-5 font-medium text-white">{node.name}</td>
                  <td className="py-3 px-4 text-slate-300">{node.type}</td>
                  <td className="py-3 px-4 text-slate-300">{node.capacityLabel}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-300">
                    {node.lat.toFixed(4)}, {node.lng.toFixed(4)}
                  </td>
                  <td className="py-3 px-5">
                    <CoordinateSourceText source={node.coordinateSource} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
