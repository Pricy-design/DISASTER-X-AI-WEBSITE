import { ArrowRight, Compass, Cpu, FileSpreadsheet, Layers, ShieldAlert, Video } from 'lucide-react';
import { HERO_DRONE_IMAGE } from '../data/sampleMissions';
import { AppView, MissionAssessment } from '../types/disaster';
import { computeDashboardTotals } from '../utils/analytics';

interface LandingViewProps {
  missions: MissionAssessment[];
  onNavigate: (view: AppView) => void;
}

export function LandingView({ missions, onNavigate }: LandingViewProps) {
  const {
    people: totalPeople,
    vehicles: totalVehicles,
    buildings: totalBuildings,
    area: totalArea,
  } = computeDashboardTotals(missions);

  return (
    <div className="min-h-screen bg-[#060B16] text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 bg-[#060B16]/90 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
          >
            DISASTER-X AI
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
          >
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="hover:text-yellow-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Command
            </button>
            <button
              type="button"
              onClick={() => onNavigate('analysis')}
              className="hover:text-yellow-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Media AI
            </button>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="hover:text-yellow-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Disaster Map
            </button>
            <button
              type="button"
              onClick={() => onNavigate('damage')}
              className="hover:text-yellow-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Damage Triage
            </button>
            <button
              type="button"
              onClick={() => onNavigate('agents')}
              className="hover:text-yellow-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Response Plan
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="px-4 py-2 text-xs font-semibold bg-yellow-400 text-slate-950 rounded-md hover:bg-yellow-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400"
            >
              Start Assessment
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split */}
        <section className="max-w-[1440px] mx-auto px-6 lg:px-10 pt-10 pb-12 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between py-2">
              <div className="space-y-6">
                <p className="font-mono text-xs tracking-wider text-yellow-400">
                  Aerial Reconnaissance · Geospatial Triage · Agentic Planning
                </p>

                <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.08] [text-wrap:balance]">
                  Autonomous drone intelligence for rapid disaster response.
                </h1>

                <p className="text-base text-slate-300 leading-relaxed max-w-xl">
                  DISASTER-X AI processes UAV imagery and aerial video feeds with India-focused
                  NavIC (IRNSS) and multi-constellation GNSS georeferencing to detect stranded
                  people, vehicles, and damaged buildings and prioritize emergency response.
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('dashboard')}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold bg-yellow-400 text-slate-950 rounded-md hover:bg-yellow-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Start Assessment</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('analysis')}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-slate-100 border border-slate-700 bg-[#0F172A] rounded-md hover:border-yellow-400/60 hover:text-yellow-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Video className="w-4 h-4 text-yellow-400" aria-hidden="true" />
                    <span>Upload Drone Media</span>
                  </button>
                </div>
              </div>

              <div className="pt-8 mt-8 border-t border-slate-800/80 text-xs text-slate-400 space-y-1.5">
                <p className="font-medium text-slate-300">
                  Prototype Disclosure · Simulated Vision &amp; Sample Telemetry
                </p>
                <p>
                  Browser-side demonstration environment pre-loaded with coastal flood, seismic, and
                  wildfire UAV surveys. Engineered for seamless FastAPI, YOLO/Roboflow, and
                  Supabase integration.
                </p>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="relative h-full min-h-[340px] lg:min-h-[460px] rounded-lg overflow-hidden border border-slate-800 bg-[#0F172A]">
                <img
                  src={HERO_DRONE_IMAGE}
                  alt="Aerial UAV reconnaissance over a storm-affected coastal corridor with emergency vehicles"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#060B16]/90 via-[#060B16]/25 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div>
                    <p className="font-mono text-xs text-yellow-400">
                      Sample Mission Feed · Coastal Storm Corridor
                    </p>
                    <p className="font-display text-lg font-semibold text-white mt-1">
                      Multi-Sector Aerial Survey &amp; Corridor Triage
                    </p>
                  </div>
                  <div className="font-mono text-xs text-slate-200 tabular-nums text-left sm:text-right">
                    <p>29.7342° N, 95.3184° W</p>
                    <p className="text-slate-400">Alt 118 m · Simulated Telemetry</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Claim-to-Proof Metric Strip */}
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 border border-slate-800 bg-[#0B1324] rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
            <div className="p-6">
              <p className="text-xs text-slate-400">People Identified (Sample Sweeps)</p>
              <p className="mt-2 font-mono text-3xl font-bold text-white tabular-nums">
                {totalPeople}
              </p>
              <p className="mt-1 font-mono text-xs text-yellow-400">
                Responders &amp; field signatures
              </p>
            </div>
            <div className="p-6">
              <p className="text-xs text-slate-400">Vehicles Indexed</p>
              <p className="mt-2 font-mono text-3xl font-bold text-white tabular-nums">
                {totalVehicles}
              </p>
              <p className="mt-1 font-mono text-xs text-slate-400">
                Emergency units &amp; stranded assets
              </p>
            </div>
            <div className="p-6">
              <p className="text-xs text-slate-400">Structures Assessed</p>
              <p className="mt-2 font-mono text-3xl font-bold text-white tabular-nums">
                {totalBuildings}
              </p>
              <p className="mt-1 font-mono text-xs text-slate-400">
                {totalArea.toFixed(2)} km² surveyed footprint
              </p>
            </div>
            <div className="p-6">
              <p className="text-xs text-slate-400">Coordinated Planning Agents</p>
              <p className="mt-2 font-mono text-3xl font-bold text-yellow-400 tabular-nums">5</p>
              <p className="mt-1 font-mono text-xs text-slate-400">
                Explainable pipeline · CSV / GeoJSON
              </p>
            </div>
          </div>
        </section>

        {/* Capabilities Bento Grid */}
        <section className="border-t border-slate-800/80 bg-[#080F1E]">
          <div className="max-w-[1440px] mx-auto px-6 lg:px-10 py-14">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div>
                <p className="font-mono text-xs text-yellow-400">Operational Modules</p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1 [text-wrap:balance]">
                  End-to-end disaster assessment workflow
                </h2>
              </div>
              <p className="text-sm text-slate-400 max-w-md">
                Every module operates interactively in your browser with realistic aerial survey
                data, live file upload, Leaflet mapping, and open-format exports.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-6 gap-5">
              <button
                type="button"
                onClick={() => onNavigate('analysis')}
                className="md:col-span-3 text-left p-6 rounded-lg border border-slate-800 bg-[#0D1629] hover:border-yellow-400/60 transition-colors group cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-yellow-400">01. Vision Pipeline</span>
                  <Video className="w-4 h-4 text-slate-400 group-hover:text-yellow-400 transition-colors" />
                </div>
                <h3 className="font-display text-xl font-semibold text-white mt-3">
                  Drone Image &amp; Video Object Detection
                </h3>
                <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                  Upload aerial photographs or drone flight videos, inspect bounding boxes for
                  people, vehicles, and buildings, filter by confidence threshold, and explore the
                  structured detection ledger.
                </p>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-yellow-400 mt-5">
                  <span>Open Media Analyzer</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('navic')}
                className="md:col-span-3 text-left p-6 rounded-lg border border-slate-800 bg-[#0D1629] hover:border-yellow-400/60 transition-colors group cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-yellow-400">02. NavIC &amp; Geospatial</span>
                  <Compass className="w-4 h-4 text-slate-400 group-hover:text-yellow-400 transition-colors" />
                </div>
                <h3 className="font-display text-xl font-semibold text-white mt-3">
                  NavIC GNSS Georeferencing &amp; Disaster Map
                </h3>
                <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                  Ingest NavIC (<code className="font-mono text-xs">$GI*</code>) and
                  multi-constellation NMEA 0183 telemetry, project UAV detections onto Leaflet maps,
                  and evaluate positional accuracy against the 10-metre target.
                </p>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-yellow-400 mt-5">
                  <span>Open NavIC Telemetry</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('damage')}
                className="md:col-span-2 text-left p-6 rounded-lg border border-slate-800 bg-[#0D1629] hover:border-yellow-400/60 transition-colors group cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-yellow-400">03. Structural &amp; Temporal</span>
                  <ShieldAlert className="w-4 h-4 text-slate-400 group-hover:text-yellow-400 transition-colors" />
                </div>
                <h3 className="font-display text-lg font-semibold text-white mt-3">
                  Damage &amp; Before/After Triage
                </h3>
                <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                  Compare pre- and post-disaster imagery, categorize damaged buildings, and inspect
                  confidence scores.
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('agents')}
                className="md:col-span-2 text-left p-6 rounded-lg border border-slate-800 bg-[#0D1629] hover:border-yellow-400/60 transition-colors group cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-yellow-400">04. Multi-Agent Core</span>
                  <Cpu className="w-4 h-4 text-slate-400 group-hover:text-yellow-400 transition-colors" />
                </div>
                <h3 className="font-display text-lg font-semibold text-white mt-3">
                  Agentic Response Planner
                </h3>
                <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                  Execute five specialized agents—from Vision to Resource Allocation—for an
                  explainable dispatch sequence.
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="md:col-span-2 text-left p-6 rounded-lg border border-slate-800 bg-[#0D1629] hover:border-yellow-400/60 transition-colors group cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-yellow-400">05. Open Exports</span>
                  <FileSpreadsheet className="w-4 h-4 text-slate-400 group-hover:text-yellow-400 transition-colors" />
                </div>
                <h3 className="font-display text-lg font-semibold text-white mt-3">
                  CSV, GeoJSON &amp; Annotated Reports
                </h3>
                <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                  Export structured detections, RFC 7946 GeoJSON polygons, and annotated PNG frames
                  for GIS and command teams.
                </p>
              </button>
            </div>
          </div>
        </section>

        {/* Architecture Readiness Strip */}
        <section className="border-t border-slate-800/80 bg-[#060B16]">
          <div className="max-w-[1440px] mx-auto px-6 lg:px-10 py-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 font-mono text-xs text-slate-400">
                <Layers className="w-3.5 h-3.5 text-yellow-400" aria-hidden="true" />
                <span>Modular Integration Blueprint</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-white mt-2">
                Ready for FastAPI, YOLO/Roboflow, and Supabase backends
              </h2>
              <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                All inference calls pass through a typed adapter layer. In this browser prototype,
                detections and agent plans run in a clearly labeled simulated demonstration mode so
                every workflow can be evaluated immediately without external API keys.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-4 shrink-0 text-xs font-mono">
              <div className="p-4 rounded-md border border-slate-800 bg-[#0D1629]">
                <p className="text-slate-400">Inference API</p>
                <p className="text-white font-semibold mt-1">Python FastAPI</p>
              </div>
              <div className="p-4 rounded-md border border-slate-800 bg-[#0D1629]">
                <p className="text-slate-400">Vision Models</p>
                <p className="text-white font-semibold mt-1">YOLO / Roboflow</p>
              </div>
              <div className="p-4 rounded-md border border-slate-800 bg-[#0D1629]">
                <p className="text-slate-400">Persistence</p>
                <p className="text-white font-semibold mt-1">Supabase GIS</p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 bg-[#050912]">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-10 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <span className="font-display font-semibold text-slate-200">DISASTER-X AI</span>
          <span>
            Prototype Command Interface · Simulated AI Demonstration Mode · Open CSV &amp; GeoJSON
            Exports
          </span>
        </div>
      </footer>
    </div>
  );
}
