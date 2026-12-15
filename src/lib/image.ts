import imageCompression from 'browser-image-compression';

export const MAX_RAW_FILE_BYTES = 10 * 1024 * 1024; // 10 MB raw limit
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB server limit
export const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png'];

export interface PreparedImageUpload {
  mainBlob: Blob;
  thumbBlob: Blob;
  mimeType: 'image/jpeg' | 'image/png';
  ext: 'jpg' | 'png';
  totalSize: number;
  originalFilename: string;
}

export function detectImageMagicBytes(
  bytes: Uint8Array,
): 'image/jpeg' | 'image/png' | null {
  if (bytes.length < 4) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }

  return null;
}

export async function validateImageFile(
  file: File,
): Promise<'image/jpeg' | 'image/png'> {
  const lowerName = file.name.toLowerCase();
  const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  if (!hasValidExt) {
    throw new Error(
      `Unsupported file "${file.name}". Only .jpg, .jpeg, and .png images are allowed.`,
    );
  }

  if (file.size === 0) {
    throw new Error(`File "${file.name}" is empty.`);
  }

  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error(
      `File "${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB. Max raw size is 10 MB.`,
    );
  }

  const headerSlice = await file.slice(0, 8).arrayBuffer();
  const magicMime = detectImageMagicBytes(new Uint8Array(headerSlice));
  if (!magicMime) {
    throw new Error(
      `Invalid image file "${file.name}". File contents do not match JPEG or PNG format.`,
    );
  }

  if (file.type && file.type !== 'image/jpeg' && file.type !== 'image/png') {
    throw new Error(
      `Unsupported MIME type "${file.type}" for "${file.name}". Only JPEG and PNG are allowed.`,
    );
  }

  return magicMime;
}

async function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to decode image'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function hasAlphaTransparency(blob: Blob): Promise<boolean> {
  const img = await loadImageElement(blob);
  const canvas = document.createElement('canvas');
  // Downsample for fast alpha scan
  const scale = Math.min(1, 512 / Math.max(img.width, img.height, 1));
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return true;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 250) {
      return true;
    }
  }
  return false;
}

async function renderThumbnail(blob: Blob, maxEdge = 320): Promise<Blob> {
  const img = await loadImageElement(blob);
  const scale = Math.min(1, maxEdge / Math.max(img.width, img.height, 1));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas for thumbnail');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error('Thumbnail generation failed'));
      },
      'image/jpeg',
      0.78,
    );
  });
}

export async function prepareImageForUpload(
  file: File,
): Promise<PreparedImageUpload> {
  const detectedMime = await validateImageFile(file);
  const shouldCompress = import.meta.env.VITE_COMPRESS_IMAGES !== 'false';

  let mainBlob: Blob = file;
  let finalMime: 'image/jpeg' | 'image/png' = detectedMime;

  if (shouldCompress) {
    if (detectedMime === 'image/jpeg') {
      mainBlob = await imageCompression(file, {
        maxWidthOrHeight: 1600,
        initialQuality: 0.82,
        useWebWorker: true,
        fileType: 'image/jpeg',
      });
      finalMime = 'image/jpeg';
    } else {
      // PNG: resize first, then check if opaque PNG compresses better as JPEG
      const resizedPng = await imageCompression(file, {
        maxWidthOrHeight: 1600,
        useWebWorker: true,
        fileType: 'image/png',
      });

      const isTransparent = await hasAlphaTransparency(resizedPng);
      if (!isTransparent) {
        const asJpeg = await imageCompression(file, {
          maxWidthOrHeight: 1600,
          initialQuality: 0.82,
          useWebWorker: true,
          fileType: 'image/jpeg',
        });
        if (asJpeg.size < resizedPng.size) {
          mainBlob = asJpeg;
          finalMime = 'image/jpeg';
        } else {
          mainBlob = resizedPng;
          finalMime = 'image/png';
        }
      } else {
        mainBlob = resizedPng;
        finalMime = 'image/png';
      }
    }
  }

  if (mainBlob.size > MAX_UPLOAD_BYTES) {
    throw new Error(
      `Image "${file.name}" exceeds the 5 MB limit even after compression.`,
    );
  }

  const thumbBlob = await renderThumbnail(mainBlob, 320);

  return {
    mainBlob,
    thumbBlob,
    mimeType: finalMime,
    ext: finalMime === 'image/jpeg' ? 'jpg' : 'png',
    totalSize: mainBlob.size + thumbBlob.size,
    originalFilename: file.name,
  };
}

export async function resizeAvatarImage(file: File): Promise<Blob> {
  await validateImageFile(file);
  const img = await loadImageElement(file);
  const target = 256;
  const scale = Math.min(1, target / Math.max(img.width, img.height, 1));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Avatar encoding failed'))),
      'image/jpeg',
      0.85,
    );
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
