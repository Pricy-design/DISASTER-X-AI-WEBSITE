import {
  Eye,
  EyeOff,
  FileDown,
  ImageDown,
  Info,
  Pause,
  Play,
  Satellite,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import { ChangeEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { AFFECTED_ZONES } from '../data/sampleMissions';
import { analyzeUploadedMediaSimulation } from '../services/inferenceAdapter';
import {
  AcquisitionSource,
  CameraOrientationMetadata,
  DisasterType,
  MissionAssessment,
  NavicTelemetrySnapshot,
  ObjectClass,
} from '../types/disaster';
import { renderAnnotatedCanvas, triggerCanvasPngDownload } from '../utils/canvasAnnotator';
import { downloadDetectionsCsv, downloadGeoJson } from '../utils/exportUtils';
import {
  sanitizeInputText,
  validateCoordinates,
  validateMediaFile,
} from '../utils/validation';
import { MissionSelectorBar } from './MissionSelectorBar';
import { CoordinateSourceText, DamageCategoryText, SeverityText } from './StatusIndicator';

interface DroneMediaAnalysisProps {
  missions: MissionAssessment[];
  activeMission: MissionAssessment;
  activeNavicSnapshot?: NavicTelemetrySnapshot | null;
  onSelectMission: (missionId: string) => void;
  onAddMission: (mission: MissionAssessment) => void;
  onOpenNavicModule?: () => void;
}

const CLASS_COLORS: Record<ObjectClass, { border: string; labelBg: string; text: string }> = {
  person: {
    border: 'border-yellow-400',
    labelBg: 'bg-yellow-400 text-slate-950',
    text: 'text-yellow-400',
  },
  vehicle: {
    border: 'border-sky-400',
    labelBg: 'bg-sky-400 text-slate-950',
    text: 'text-sky-400',
  },
  building: {
    border: 'border-rose-400',
    labelBg: 'bg-rose-400 text-slate-950',
    text: 'text-rose-400',
  },
};

export function DroneMediaAnalysis({
  missions,
  activeMission,
  activeNavicSnapshot = null,
  onSelectMission,
  onAddMission,
  onOpenNavicModule,
}: DroneMediaAnalysisProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const annotatedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const createdUrlsRef = useRef<Set<string>>(new Set());

  const [showBoxes, setShowBoxes] = useState(true);
  const [classFilter, setClassFilter] = useState<'all' | ObjectClass>('all');
  const [minConfidence, setMinConfidence] = useState(0.75);
  const [tableSearch, setTableSearch] = useState('');
  const [selectedDetectionId, setSelectedDetectionId] = useState<string | null>(null);
  const [annotatedReady, setAnnotatedReady] = useState(false);

  // Upload workflow state
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingUrl, setPendingUrl] = useState<string | null>(null);
  const [pendingMediaType, setPendingMediaType] = useState<'image' | 'video'>('image');
  const [uploadSector, setUploadSector] = useState('Coastal Sector D1');
  const [uploadDisasterType, setUploadDisasterType] = useState<DisasterType>('Coastal Flood');
  const [uploadSource, setUploadSource] = useState<AcquisitionSource>('UAV Optical');
  const [uploadLat, setUploadLat] = useState('29.7420');
  const [uploadLng, setUploadLng] = useState('-95.3340');
  const [uploadAlt, setUploadAlt] = useState('');
  const [uploadPitch, setUploadPitch] = useState('-75');
  const [uploadYaw, setUploadYaw] = useState('0');
  const [uploadFocalMm, setUploadFocalMm] = useState('24');
  const [attachNavicFix, setAttachNavicFix] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [statusAnnouncement, setStatusAnnouncement] = useState<string>('');

  // Video playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [videoTime, setVideoTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);

  // Revoke any uncommitted preview URL if replaced, and clean up created blob URLs on unmount
  useEffect(() => {
    const urls = createdUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const handleFileChosen = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    const validation = validateMediaFile(file);
    if (!validation.valid || !validation.mediaType) {
      setUploadError(validation.error ?? 'Invalid media file.');
      setPendingFile(null);
      setPendingUrl(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (pendingUrl) {
      URL.revokeObjectURL(pendingUrl);
      createdUrlsRef.current.delete(pendingUrl);
    }

    const objectUrl = URL.createObjectURL(file);
    createdUrlsRef.current.add(objectUrl);
    setPendingFile(file);
    setPendingUrl(objectUrl);
    setPendingMediaType(validation.mediaType);
    setStatusAnnouncement(`Loaded ${validation.mediaType} preview for ${file.name}.`);
  };

  useEffect(() => {
    if (
      attachNavicFix &&
      activeNavicSnapshot?.latitude != null &&
      activeNavicSnapshot?.longitude != null
    ) {
      setUploadLat(activeNavicSnapshot.latitude.toFixed(6));
      setUploadLng(activeNavicSnapshot.longitude.toFixed(6));
      if (activeNavicSnapshot.altitudeMeters != null) {
        setUploadAlt(String(activeNavicSnapshot.altitudeMeters));
      }
      if (activeNavicSnapshot.courseDeg != null) {
        setUploadYaw(String(activeNavicSnapshot.courseDeg));
      }
      setUploadSector(activeNavicSnapshot.sourceLabel.slice(0, 80));
    }
  }, [attachNavicFix, activeNavicSnapshot]);

  const handleRunSimulatedAnalysis = async () => {
    if (!pendingFile || !pendingUrl) return;

    const coordCheck = validateCoordinates(uploadLat, uploadLng);
    if (!coordCheck.valid || coordCheck.lat === undefined || coordCheck.lng === undefined) {
      setUploadError(coordCheck.error ?? 'Invalid latitude or longitude.');
      return;
    }

    const cleanSector = sanitizeInputText(uploadSector, 80);
    if (!cleanSector) {
      setUploadError('Please provide a valid sector name.');
      return;
    }

    const parsedAlt = Number.parseFloat(uploadAlt);
    const altitudeMeters = Number.isFinite(parsedAlt) && parsedAlt > 0 ? parsedAlt : null;
    const parsedPitch = Number.parseFloat(uploadPitch);
    const parsedYaw = Number.parseFloat(uploadYaw);
    const parsedFocal = Number.parseFloat(uploadFocalMm);

    const hasCamInputs =
      Number.isFinite(parsedPitch) || Number.isFinite(parsedYaw) || Number.isFinite(parsedFocal);
    const cameraOrientation: CameraOrientationMetadata = hasCamInputs
      ? {
          pitchDeg: Number.isFinite(parsedPitch) ? Math.max(-90, Math.min(0, parsedPitch)) : -75,
          yawDeg: Number.isFinite(parsedYaw) ? ((parsedYaw % 360) + 360) % 360 : 0,
          rollDeg: 0,
          fovDeg:
            Number.isFinite(parsedFocal) && parsedFocal > 0
              ? Number(
                  (
                    (2 * Math.atan(35.9 / (2 * parsedFocal)) * 180) /
                    Math.PI
                  ).toFixed(1)
                )
              : 78,
          focalLengthMm: Number.isFinite(parsedFocal) && parsedFocal > 0 ? parsedFocal : null,
          sensorWidthMm: Number.isFinite(parsedFocal) && parsedFocal > 0 ? 35.9 : null,
          source: 'Operator Entry',
        }
      : {
          pitchDeg: null,
          yawDeg: null,
          rollDeg: null,
          fovDeg: null,
          source: 'Unavailable',
        };

    setIsAnalyzing(true);
    setUploadError(null);
    setStatusAnnouncement('Running simulated prototype object detection...');

    try {
      await new Promise((resolve) => setTimeout(resolve, 450));

      const newMission = await analyzeUploadedMediaSimulation({
        file: pendingFile,
        mediaUrl: pendingUrl,
        mediaType: pendingMediaType,
        sectorName: cleanSector,
        disasterType: uploadDisasterType,
        acquisitionSource: uploadSource,
        baseLat: coordCheck.lat,
        baseLng: coordCheck.lng,
        altitudeMeters,
        cameraOrientation,
        navicSnapshot: attachNavicFix ? activeNavicSnapshot : null,
      });

      setPendingFile(null);
      setPendingUrl(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      onAddMission(newMission);
      setStatusAnnouncement(
        `Simulated analysis complete: ${newMission.detections.length} objects indexed.`
      );
    } catch {
      setUploadError('Unable to process uploaded media. Please try another file.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const visibleDetections = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return activeMission.detections.filter((d) => {
      if (d.confidence < minConfidence) return false;
      if (classFilter !== 'all' && d.objectClass !== classFilter) return false;
      if (
        q &&
        !d.subLabel.toLowerCase().includes(q) &&
        !d.objectClass.toLowerCase().includes(q) &&
        !d.damageState.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [activeMission.detections, minConfidence, classFilter, tableSearch]);

  const selectedDetection = useMemo(
    () => activeMission.detections.find((d) => d.id === selectedDetectionId) ?? null,
    [activeMission.detections, selectedDetectionId]
  );

  useEffect(() => {
    const canvas = annotatedCanvasRef.current;
    if (!canvas) return;
    setAnnotatedReady(false);
    return renderAnnotatedCanvas(
      canvas,
      activeMission,
      showBoxes ? visibleDetections : [],
      () => setAnnotatedReady(true)
    );
  }, [activeMission, visibleDetections, showBoxes]);

  const toggleVideoPlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      void vid.play();
      setIsPlaying(true);
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  };

  const handleRowKeyDown = (e: KeyboardEvent<HTMLTableRowElement>, detId: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSelectedDetectionId((prev) => (prev === detId ? null : detId));
    }
  };

  return (
    <div className="space-y-6">
      <div className="sr-only" aria-live="polite">
        {statusAnnouncement}
      </div>

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-yellow-400">
            {activeMission.acquisitionSource} · {activeMission.sensorPlatform}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            Drone &amp; Satellite Media Analysis
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadDetectionsCsv(activeMission, visibleDetections)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-100 border border-slate-700 bg-[#0F172A] rounded-md hover:border-yellow-400/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
          >
            <FileDown className="w-3.5 h-3.5 text-yellow-400" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => downloadGeoJson(activeMission, visibleDetections, AFFECTED_ZONES)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-100 border border-slate-700 bg-[#0F172A] rounded-md hover:border-yellow-400/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
          >
            <FileDown className="w-3.5 h-3.5 text-yellow-400" aria-hidden="true" />
            <span>Export GeoJSON</span>
          </button>
        </div>
      </div>

      {/* Explicit Demonstration Mode Disclosure */}
      <div
        role="note"
        className="flex items-start gap-3 p-4 rounded-lg border border-yellow-400/35 bg-yellow-400/[0.06] text-xs text-slate-200"
      >
        <Info className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold text-yellow-300">
            Demonstration Mode Active — Simulated AI Object Detections
          </p>
          <p className="text-slate-300 leading-relaxed">
            Bounding boxes and confidence scores shown here are simulated prototype outputs for
            demonstration and workflow testing. Uploaded files are validated for type and size
            locally; connect a server-side FastAPI + YOLO/Roboflow backend via environment variables
            for live model inference.
          </p>
        </div>
      </div>

      <MissionSelectorBar
        label="Active Feed:"
        missions={missions}
        activeMissionId={activeMission.id}
        onSelect={(id) => {
          setSelectedDetectionId(null);
          onSelectMission(id);
        }}
      />

      {/* Main Split: Upload & Controls + Annotated Viewport */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-4 space-y-5">
          {/* Upload Panel */}
          <section
            aria-label="Upload aerial media"
            className="border border-slate-800 bg-[#0B1324] rounded-lg p-5 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Upload Drone or Satellite Media
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                JPG, PNG, WebP (max 15 MB) or MP4, WebM, MOV (max 80 MB)
              </p>
            </div>

            <label
              htmlFor="drone-media-file-input"
              className="block border border-dashed border-slate-700 hover:border-yellow-400/70 focus-within:border-yellow-400 rounded-lg p-4 text-center bg-[#070D1A] transition-colors cursor-pointer"
            >
              <input
                id="drone-media-file-input"
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                onChange={handleFileChosen}
                className="sr-only"
              />
              <Upload className="w-5 h-5 text-yellow-400 mx-auto" aria-hidden="true" />
              <p className="text-xs font-medium text-white mt-2">
                {pendingFile ? pendingFile.name : 'Choose drone image or video file'}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {pendingFile
                  ? `${(pendingFile.size / (1024 * 1024)).toFixed(2)} MB · ${pendingMediaType.toUpperCase()}`
                  : 'Click or press Enter to browse local files'}
              </p>
            </label>

            {uploadError && (
              <p role="alert" className="text-xs text-rose-400 font-medium">
                {uploadError}
              </p>
            )}

            {pendingUrl && (
              <div className="space-y-3 pt-1">
                <div className="rounded-md overflow-hidden border border-slate-800 bg-black aspect-video">
                  {pendingMediaType === 'video' ? (
                    <video src={pendingUrl} controls className="w-full h-full object-contain" />
                  ) : (
                    <img
                      src={pendingUrl}
                      alt="Preview of uploaded aerial survey image"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2.5 text-xs">
                  <div>
                    <label htmlFor="upload-sector-input" className="block text-slate-400 mb-1">
                      Sector Name
                    </label>
                    <input
                      id="upload-sector-input"
                      type="text"
                      maxLength={80}
                      value={uploadSector}
                      onChange={(e) => setUploadSector(e.target.value)}
                      className="w-full px-3 py-1.5 bg-[#060B16] border border-slate-700 rounded-md text-white focus:outline-none focus:border-yellow-400"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="upload-source-select" className="block text-slate-400 mb-1">
                        Sensor Source
                      </label>
                      <select
                        id="upload-source-select"
                        value={uploadSource}
                        onChange={(e) => setUploadSource(e.target.value as AcquisitionSource)}
                        className="w-full px-2.5 py-1.5 bg-[#060B16] border border-slate-700 rounded-md text-white focus:outline-none focus:border-yellow-400"
                      >
                        <option value="UAV Optical">UAV Optical</option>
                        <option value="UAV Thermal/EO">UAV Thermal/EO</option>
                        <option value="Satellite Multispectral">Satellite Multispectral</option>
                        <option value="User Upload">User Upload</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="upload-hazard-select" className="block text-slate-400 mb-1">
                        Scenario Profile
                      </label>
                      <select
                        id="upload-hazard-select"
                        value={uploadDisasterType}
                        onChange={(e) => setUploadDisasterType(e.target.value as DisasterType)}
                        className="w-full px-2.5 py-1.5 bg-[#060B16] border border-slate-700 rounded-md text-white focus:outline-none focus:border-yellow-400"
                      >
                        <option value="Coastal Flood">Coastal Flood</option>
                        <option value="Urban Seismic">Urban Seismic</option>
                        <option value="Wildfire Interface">Wildfire Interface</option>
                        <option value="User Upload">General Survey</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="upload-lat-input" className="block text-slate-400 mb-1">
                        Lat (-90 to 90)
                      </label>
                      <input
                        id="upload-lat-input"
                        type="text"
                        value={uploadLat}
                        onChange={(e) => setUploadLat(e.target.value)}
                        className="w-full px-3 py-1.5 font-mono bg-[#060B16] border border-slate-700 rounded-md text-white focus:outline-none focus:border-yellow-400"
                      />
                    </div>
                    <div>
                      <label htmlFor="upload-lng-input" className="block text-slate-400 mb-1">
                        Lng (-180 to 180)
                      </label>
                      <input
                        id="upload-lng-input"
                        type="text"
                        value={uploadLng}
                        onChange={(e) => setUploadLng(e.target.value)}
                        className="w-full px-3 py-1.5 font-mono bg-[#060B16] border border-slate-700 rounded-md text-white focus:outline-none focus:border-yellow-400"
                      />
                    </div>
                  </div>

                  {/* Camera Orientation & Altitude Inputs for Geo Projection */}
                  <div className="grid grid-cols-4 gap-2 pt-1">
                    <div>
                      <label htmlFor="upload-alt-input" className="block text-slate-400 mb-1">
                        Alt (m)
                      </label>
                      <input
                        id="upload-alt-input"
                        type="text"
                        value={uploadAlt}
                        onChange={(e) => setUploadAlt(e.target.value)}
                        placeholder="120"
                        className="w-full px-2 py-1.5 font-mono bg-[#060B16] border border-slate-700 rounded-md text-white focus:outline-none focus:border-yellow-400"
                      />
                    </div>
                    <div>
                      <label htmlFor="upload-pitch-input" className="block text-slate-400 mb-1">
                        Pitch (°)
                      </label>
                      <input
                        id="upload-pitch-input"
                        type="text"
                        value={uploadPitch}
                        onChange={(e) => setUploadPitch(e.target.value)}
                        className="w-full px-2 py-1.5 font-mono bg-[#060B16] border border-slate-700 rounded-md text-white focus:outline-none focus:border-yellow-400"
                      />
                    </div>
                    <div>
                      <label htmlFor="upload-yaw-input" className="block text-slate-400 mb-1">
                        Yaw (°)
                      </label>
                      <input
                        id="upload-yaw-input"
                        type="text"
                        value={uploadYaw}
                        onChange={(e) => setUploadYaw(e.target.value)}
                        className="w-full px-2 py-1.5 font-mono bg-[#060B16] border border-slate-700 rounded-md text-white focus:outline-none focus:border-yellow-400"
                      />
                    </div>
                    <div>
                      <label htmlFor="upload-focal-input" className="block text-slate-400 mb-1">
                        Focal (mm)
                      </label>
                      <input
                        id="upload-focal-input"
                        type="text"
                        value={uploadFocalMm}
                        onChange={(e) => setUploadFocalMm(e.target.value)}
                        className="w-full px-2 py-1.5 font-mono bg-[#060B16] border border-slate-700 rounded-md text-white focus:outline-none focus:border-yellow-400"
                      />
                    </div>
                  </div>

                  {/* Active NavIC GNSS Binding */}
                  <div className="p-2.5 rounded border border-slate-800 bg-[#070D1A] flex items-center justify-between gap-2">
                    {activeNavicSnapshot ? (
                      <label
                        htmlFor="attach-navic-checkbox"
                        className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer"
                      >
                        <input
                          id="attach-navic-checkbox"
                          type="checkbox"
                          checked={attachNavicFix}
                          onChange={(e) => setAttachNavicFix(e.target.checked)}
                          className="accent-yellow-400 cursor-pointer"
                        />
                        <span>
                          Bind {activeNavicSnapshot.systemName} ({activeNavicSnapshot.dataOrigin})
                        </span>
                      </label>
                    ) : (
                      <div className="flex items-center justify-between w-full gap-2">
                        <span className="text-[11px] text-slate-400 inline-flex items-center gap-1.5">
                          <Satellite className="w-3.5 h-3.5 text-yellow-400" aria-hidden="true" />
                          No NavIC record active
                        </span>
                        {onOpenNavicModule && (
                          <button
                            type="button"
                            onClick={onOpenNavicModule}
                            className="text-[11px] font-semibold text-yellow-400 hover:underline cursor-pointer"
                          >
                            Load NavIC NMEA
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => void handleRunSimulatedAnalysis()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-yellow-400 text-slate-950 rounded-md hover:bg-yellow-300 disabled:opacity-60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isAnalyzing
                      ? 'Generating Simulated Detections...'
                      : 'Run Simulated AI Analysis'}
                  </span>
                </button>
              </div>
            )}
          </section>

          {/* Detection Filter Controls */}
          <section
            aria-label="Bounding box overlay controls"
            className="border border-slate-800 bg-[#0B1324] rounded-lg p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-white">Overlay Controls</h2>
              <button
                type="button"
                aria-pressed={showBoxes}
                onClick={() => setShowBoxes((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border border-slate-700 rounded bg-[#060B16] text-slate-200 hover:border-yellow-400/60 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
              >
                {showBoxes ? (
                  <>
                    <Eye className="w-3.5 h-3.5 text-yellow-400" aria-hidden="true" />
                    <span>Boxes On</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    <span>Boxes Hidden</span>
                  </>
                )}
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="confidence-threshold-slider" className="text-slate-400">
                  Confidence Threshold
                </label>
                <span className="font-mono text-yellow-400 tabular-nums">
                  {Math.round(minConfidence * 100)}%
                </span>
              </div>
              <input
                id="confidence-threshold-slider"
                type="range"
                min={0.5}
                max={0.95}
                step={0.01}
                value={minConfidence}
                onChange={(e) => setMinConfidence(Number(e.target.value))}
                className="w-full accent-yellow-400 cursor-pointer"
              />
            </div>

            <div>
              <p className="text-xs text-slate-400 mb-2">Class Filter</p>
              <div
                className="grid grid-cols-4 gap-1 p-1 bg-[#060B16] border border-slate-800 rounded-md"
                role="group"
                aria-label="Filter detections by object class"
              >
                {(
                  [
                    { key: 'all', label: 'All' },
                    { key: 'person', label: 'People' },
                    { key: 'vehicle', label: 'Vehicles' },
                    { key: 'building', label: 'Buildings' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={classFilter === item.key}
                    onClick={() => setClassFilter(item.key)}
                    className={`py-1.5 text-[11px] font-medium rounded transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 ${
                      classFilter === item.key
                        ? 'bg-yellow-400 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Mission Severity</span>
                <SeverityText level={activeMission.severity} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Spatial Resolution</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {activeMission.spatialResolutionMeters} m/px
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Visible Detections</span>
                <span className="font-mono text-white tabular-nums">
                  {visibleDetections.length} / {activeMission.detections.length}
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Right Stage: Media Viewport + Bounding Boxes */}
        <section
          aria-label="Annotated aerial media viewport"
          className="xl:col-span-8 space-y-4"
        >
          <div className="border border-slate-800 bg-[#0B1324] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-white">{activeMission.name}</p>
                <p className="font-mono text-[11px] text-slate-400">
                  {activeMission.sector} · {activeMission.acquisitionSource} · Simulated Output
                </p>
              </div>
              <div className="flex items-center gap-4 text-[11px] font-mono">
                <span className="text-yellow-400">■ Person</span>
                <span className="text-sky-400">■ Vehicle</span>
                <span className="text-rose-400">■ Building</span>
              </div>
            </div>

            <div className="relative bg-black aspect-video w-full overflow-hidden select-none">
              {activeMission.mediaType === 'video' ? (
                <video
                  ref={videoRef}
                  src={activeMission.mediaUrl}
                  onTimeUpdate={(e) => setVideoTime(e.currentTarget.currentTime)}
                  onLoadedMetadata={(e) => setVideoDuration(e.currentTarget.duration || 0)}
                  onEnded={() => setIsPlaying(false)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <img
                  src={activeMission.mediaUrl}
                  alt={`${activeMission.name} aerial survey frame showing detected objects`}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              )}

              {showBoxes &&
                visibleDetections.map((det) => {
                  const palette = CLASS_COLORS[det.objectClass];
                  const isSelected = selectedDetectionId === det.id;

                  return (
                    <button
                      key={det.id}
                      type="button"
                      aria-label={`Select ${det.objectClass} ${det.subLabel} at ${Math.round(det.confidence * 100)}% confidence`}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedDetectionId(isSelected ? null : det.id)}
                      style={{
                        left: `${det.bbox.x}%`,
                        top: `${det.bbox.y}%`,
                        width: `${det.bbox.w}%`,
                        height: `${det.bbox.h}%`,
                      }}
                      className={`absolute border-2 ${palette.border} ${
                        isSelected
                          ? 'ring-2 ring-white bg-white/10 z-20'
                          : 'bg-transparent hover:bg-white/5 z-10'
                      } transition-all cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-white`}
                    >
                      <span
                        className={`absolute -top-5 left-0 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none whitespace-nowrap ${palette.labelBg}`}
                      >
                        {det.objectClass.toUpperCase()} {(det.confidence * 100).toFixed(0)}%
                      </span>
                    </button>
                  );
                })}
            </div>

            {activeMission.mediaType === 'video' && (
              <div className="px-5 py-3 border-t border-slate-800 bg-[#080F1E] flex items-center gap-4">
                <button
                  type="button"
                  onClick={toggleVideoPlay}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-yellow-400 text-slate-950 rounded cursor-pointer"
                >
                  {isPlaying ? (
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <label htmlFor="video-scrub-timeline" className="sr-only">
                  Seek video timeline
                </label>
                <input
                  id="video-scrub-timeline"
                  type="range"
                  min={0}
                  max={videoDuration || 10}
                  step={0.1}
                  value={videoTime}
                  onChange={(e) => {
                    const t = Number(e.target.value);
                    setVideoTime(t);
                    if (videoRef.current) videoRef.current.currentTime = t;
                  }}
                  className="flex-1 accent-yellow-400 cursor-pointer"
                />
                <span className="font-mono text-xs text-slate-300 tabular-nums">
                  {videoTime.toFixed(1)}s / {videoDuration.toFixed(1)}s
                </span>
              </div>
            )}

            <div className="px-5 py-3.5 border-t border-slate-800 bg-[#080F1E] text-xs text-slate-300">
              {activeMission.summary}
            </div>
          </div>

          {/* Selected Detection Inspector + Annotated Image Preview */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-slate-800 bg-[#0B1324] rounded-lg p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-white">
                  Selected Detection Inspector
                </h2>
                {selectedDetection && (
                  <span className="font-mono text-[11px] uppercase text-yellow-400 font-semibold">
                    {selectedDetection.objectClass} · {(selectedDetection.confidence * 100).toFixed(0)}%
                  </span>
                )}
              </div>

              {selectedDetection ? (
                <div className="space-y-2.5">
                  <div>
                    <p className="font-medium text-white">{selectedDetection.subLabel}</p>
                    <p className="text-slate-300 mt-1 leading-relaxed">
                      {selectedDetection.evidenceNote}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800 font-mono text-[11px]">
                    <div>
                      <span className="text-slate-400 block">Damage State</span>
                      <DamageCategoryText category={selectedDetection.damageState} />
                    </div>
                    <div>
                      <span className="text-slate-400 block">WGS84 Location</span>
                      <span className="text-slate-200 tabular-nums">
                        {selectedDetection.lat.toFixed(5)}, {selectedDetection.lng.toFixed(5)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Frame Box (%)</span>
                      <span className="text-slate-200 tabular-nums">
                        x:{selectedDetection.bbox.x} y:{selectedDetection.bbox.y} w:{selectedDetection.bbox.w} h:{selectedDetection.bbox.h}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Provenance</span>
                      <CoordinateSourceText source={selectedDetection.coordinateSource} />
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-slate-400 leading-relaxed">
                  Click or press Enter on any bounding box above or any row in the detection ledger
                  below to inspect exact confidence scores, geospatial coordinates, and damage notes.
                </p>
              )}
            </div>

            <div className="border border-slate-800 bg-[#0B1324] rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-semibold text-white">
                    Annotated Image Preview
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Composited boxes &amp; telemetry stamp ({visibleDetections.length} visible)
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!annotatedReady}
                  onClick={() => {
                    if (annotatedCanvasRef.current) {
                      triggerCanvasPngDownload(
                        annotatedCanvasRef.current,
                        `disaster-x_${activeMission.id}_annotated.png`
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border border-slate-700 bg-[#060B16] text-slate-100 rounded hover:border-yellow-400/60 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
                >
                  <ImageDown className="w-3.5 h-3.5 text-yellow-400" aria-hidden="true" />
                  <span>Save Annotated PNG</span>
                </button>
              </div>
              <div className="bg-black p-2">
                <canvas
                  ref={annotatedCanvasRef}
                  aria-label={`Composited annotated preview for ${activeMission.name}`}
                  className="w-full h-auto rounded border border-slate-800"
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Structured Detection Results Table */}
      <section
        aria-label="Structured detection results"
        className="border border-slate-800 bg-[#0B1324] rounded-lg overflow-hidden"
      >
        <div className="p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Structured Detection Results
            </h2>
            <p className="text-xs text-slate-400">
              Click or press Enter on any row to highlight its bounding box on the viewport
            </p>
          </div>
          <div className="relative">
            <label htmlFor="detection-table-search" className="sr-only">
              Filter detection table
            </label>
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="detection-table-search"
              type="text"
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder="Filter label, class, or damage..."
              className="pl-8 pr-3 py-1.5 text-xs bg-[#060B16] border border-slate-700 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-yellow-400 w-64"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-mono text-slate-400 bg-[#080F1E]">
                <th className="py-3 px-5 font-medium">Class</th>
                <th className="py-3 px-4 font-medium">Object Label</th>
                <th className="py-3 px-4 font-medium text-right">Confidence</th>
                <th className="py-3 px-4 font-medium">Damage / State</th>
                <th className="py-3 px-4 font-medium">Coordinates (Lat, Lng)</th>
                <th className="py-3 px-5 font-medium">Provenance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-xs">
              {visibleDetections.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No detections match the current confidence threshold or filter.
                  </td>
                </tr>
              ) : (
                visibleDetections.map((d) => {
                  const isSelected = selectedDetectionId === d.id;
                  return (
                    <tr
                      key={d.id}
                      tabIndex={0}
                      onClick={() => setSelectedDetectionId(isSelected ? null : d.id)}
                      onKeyDown={(e) => handleRowKeyDown(e, d.id)}
                      className={`cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-yellow-400 ${
                        isSelected ? 'bg-yellow-400/10' : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3 px-5 font-mono uppercase font-semibold">
                        <span className={CLASS_COLORS[d.objectClass].text}>{d.objectClass}</span>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-white">{d.subLabel}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">{d.evidenceNote}</p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-white font-semibold">
                        {(d.confidence * 100).toFixed(0)}%
                      </td>
                      <td className="py-3 px-4">
                        <DamageCategoryText category={d.damageState} />
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                        {d.lat.toFixed(5)}, {d.lng.toFixed(5)}
                      </td>
                      <td className="py-3 px-5">
                        <CoordinateSourceText source={d.coordinateSource} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
