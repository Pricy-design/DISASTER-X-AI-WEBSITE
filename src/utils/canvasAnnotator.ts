import { DetectionRecord, MissionAssessment } from '../types/disaster';

/**
 * Renders an annotated composite snapshot onto an HTMLCanvasElement containing
 * either the survey photograph or a video telemetry projection grid, overlaid
 * with bounding boxes, object class labels, confidence scores, and a coordinate stamp.
 */
export function renderAnnotatedCanvas(
  canvas: HTMLCanvasElement,
  mission: MissionAssessment,
  detections: DetectionRecord[],
  onComplete?: () => void
): () => void {
  let cancelled = false;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return () => {
      cancelled = true;
    };
  }

  const width = 960;
  const height = 540;
  canvas.width = width;
  canvas.height = height;

  const drawBoxesAndStamp = () => {
    if (cancelled) return;

    // Header telemetry stamp
    ctx.fillStyle = 'rgba(6, 11, 22, 0.86)';
    ctx.fillRect(0, 0, width, 34);
    ctx.fillStyle = '#FACC15';
    ctx.font = 'bold 12px JetBrains Mono, monospace';
    ctx.fillText(
      `DISASTER-X AI · ${mission.name.toUpperCase()} · SIMULATED DEMONSTRATION`,
      14,
      21
    );
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '11px JetBrains Mono, monospace';
    ctx.fillText(
      `${mission.centerLat.toFixed(4)}, ${mission.centerLng.toFixed(4)}`,
      width - 170,
      21
    );

    detections.forEach((det) => {
      const bx = (det.bbox.x / 100) * width;
      const by = (det.bbox.y / 100) * height;
      const bw = (det.bbox.w / 100) * width;
      const bh = (det.bbox.h / 100) * height;

      const color =
        det.objectClass === 'person'
          ? '#FACC15'
          : det.objectClass === 'vehicle'
            ? '#38BDF8'
            : '#FB7185';

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(bx, by, bw, bh);

      const label = `${det.objectClass.toUpperCase()} ${(det.confidence * 100).toFixed(0)}%`;
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      const textWidth = ctx.measureText(label).width + 10;
      const labelY = Math.max(36, by - 18);

      ctx.fillStyle = color;
      ctx.fillRect(bx, labelY, textWidth, 18);
      ctx.fillStyle = '#060B16';
      ctx.fillText(label, bx + 5, labelY + 13);
    });

    onComplete?.();
  };

  if (mission.mediaType === 'image') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      ctx.drawImage(img, 0, 0, width, height);
      drawBoxesAndStamp();
    };
    img.onerror = () => {
      if (cancelled) return;
      ctx.fillStyle = '#0B1324';
      ctx.fillRect(0, 0, width, height);
      drawBoxesAndStamp();
    };
    img.src = mission.mediaUrl;
  } else {
    ctx.fillStyle = '#070D1A';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#1E293B';
    for (let x = 0; x < width; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#94A3B8';
    ctx.font = '13px JetBrains Mono, monospace';
    ctx.fillText(`VIDEO TELEMETRY PROJECTION (${mission.name})`, 24, height - 20);
    drawBoxesAndStamp();
  }

  return () => {
    cancelled = true;
  };
}

export function triggerCanvasPngDownload(canvas: HTMLCanvasElement, filename: string): void {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
