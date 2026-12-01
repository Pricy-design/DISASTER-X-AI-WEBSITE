export const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_VIDEO_BYTES = 80 * 1024 * 1024; // 80 MB

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const ALLOWED_VIDEO_MIME = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
const ALLOWED_VIDEO_EXT = /\.(mp4|webm|mov)$/i;

export interface FileValidationResult {
  valid: boolean;
  mediaType?: 'image' | 'video';
  error?: string;
}

export function validateMediaFile(file: Pick<File, 'name' | 'type' | 'size'>): FileValidationResult {
  if (!file || !file.name) {
    return { valid: false, error: 'No file selected.' };
  }

  if (file.size <= 0) {
    return { valid: false, error: 'The selected file is empty (0 bytes).' };
  }

  const mime = (file.type || '').toLowerCase();
  const isImage = ALLOWED_IMAGE_MIME.has(mime) || (!mime && ALLOWED_IMAGE_EXT.test(file.name));
  const isVideo = ALLOWED_VIDEO_MIME.has(mime) || (!mime && ALLOWED_VIDEO_EXT.test(file.name));

  if (!isImage && !isVideo) {
    return {
      valid: false,
      error:
        'Unsupported file type. Upload a JPG, PNG, or WebP image, or an MP4, WebM, or MOV video.',
    };
  }

  if (isImage && !ALLOWED_IMAGE_EXT.test(file.name) && mime && !ALLOWED_IMAGE_MIME.has(mime)) {
    return { valid: false, error: 'Image file extension does not match an allowed format.' };
  }

  if (isImage && file.size > MAX_IMAGE_BYTES) {
    return {
      valid: false,
      error: `Image exceeds the 15 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`,
    };
  }

  if (isVideo && file.size > MAX_VIDEO_BYTES) {
    return {
      valid: false,
      error: `Video exceeds the 80 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`,
    };
  }

  return {
    valid: true,
    mediaType: isVideo ? 'video' : 'image',
  };
}

export interface CoordinateValidationResult {
  valid: boolean;
  lat?: number;
  lng?: number;
  error?: string;
}

export function validateCoordinates(latRaw: string, lngRaw: string): CoordinateValidationResult {
  const lat = Number.parseFloat(latRaw.trim());
  const lng = Number.parseFloat(lngRaw.trim());

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { valid: false, error: 'Latitude must be a number between -90 and 90.' };
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { valid: false, error: 'Longitude must be a number between -180 and 180.' };
  }

  return { valid: true, lat, lng };
}

export function sanitizeInputText(raw: string, maxLength = 80): string {
  return raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, maxLength);
}
