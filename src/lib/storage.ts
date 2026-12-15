import { supabase } from './supabase';

export const ATTACHMENTS_BUCKET = 'task-attachments';
const SIGNED_URL_EXPIRY_SEC = 3600;
const CACHE_REFRESH_BUFFER_MS = 5 * 60 * 1000;

export interface StorageProvider {
  createSignedUploadUrl(
    path: string,
  ): Promise<{ signedUrl: string; token: string; path: string }>;
  uploadWithProgress(
    signedUrl: string,
    file: Blob,
    contentType: string,
    onProgress?: (percent: number) => void,
  ): Promise<void>;
  uploadDirect(
    path: string,
    file: Blob,
    contentType: string,
    upsert?: boolean,
  ): Promise<void>;
  getSignedUrl(
    path: string,
    options?: { downloadFilename?: string; expiresInSeconds?: number },
  ): Promise<string>;
  remove(paths: string[]): Promise<void>;
}

interface CachedUrl {
  url: string;
  expiresAtMs: number;
}

class SupabaseStorageProvider implements StorageProvider {
  private urlCache = new Map<string, CachedUrl>();

  async createSignedUploadUrl(path: string) {
    const { data, error } = await supabase.storage
      .from(ATTACHMENTS_BUCKET)
      .createSignedUploadUrl(path);

    if (error || !data) {
      throw new Error(error?.message ?? 'Failed to create signed upload URL');
    }
    return data;
  }

  uploadWithProgress(
    signedUrl: string,
    file: Blob,
    contentType: string,
    onProgress?: (percent: number) => void,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', signedUrl, true);
      xhr.setRequestHeader('Content-Type', contentType);
      xhr.setRequestHeader('x-upsert', 'true');

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
          onProgress(pct);
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress?.(100);
          resolve();
        } else {
          reject(
            new Error(
              `Upload failed (${xhr.status}): ${xhr.responseText || xhr.statusText}`,
            ),
          );
        }
      };

      xhr.onerror = () => {
        reject(new Error('Network error during file upload'));
      };

      xhr.onabort = () => {
        reject(new Error('File upload aborted'));
      };

      xhr.send(file);
    });
  }

  async uploadDirect(
    path: string,
    file: Blob,
    contentType: string,
    upsert = true,
  ): Promise<void> {
    const { error } = await supabase.storage
      .from(ATTACHMENTS_BUCKET)
      .upload(path, file, {
        contentType,
        upsert,
        cacheControl: '3600',
      });
    if (error) {
      throw new Error(error.message);
    }
    // Invalidate cached signed URL for this path
    for (const key of this.urlCache.keys()) {
      if (key.startsWith(`${path}::`)) {
        this.urlCache.delete(key);
      }
    }
  }

  async getSignedUrl(
    path: string,
    options?: { downloadFilename?: string; expiresInSeconds?: number },
  ): Promise<string> {
    const expiresIn = options?.expiresInSeconds ?? SIGNED_URL_EXPIRY_SEC;
    const cacheKey = `${path}::${options?.downloadFilename ?? ''}`;
    const cached = this.urlCache.get(cacheKey);
    const now = Date.now();

    if (cached && cached.expiresAtMs - now > CACHE_REFRESH_BUFFER_MS) {
      return cached.url;
    }

    const { data, error } = await supabase.storage
      .from(ATTACHMENTS_BUCKET)
      .createSignedUrl(
        path,
        expiresIn,
        options?.downloadFilename ? { download: options.downloadFilename } : undefined,
      );

    if (error || !data?.signedUrl) {
      throw new Error(error?.message ?? 'Failed to create signed URL');
    }

    this.urlCache.set(cacheKey, {
      url: data.signedUrl,
      expiresAtMs: now + expiresIn * 1000,
    });

    return data.signedUrl;
  }

  async remove(paths: string[]): Promise<void> {
    const filtered = paths.filter((p) => p.trim().length > 0);
    if (filtered.length === 0) return;

    const { error } = await supabase.storage
      .from(ATTACHMENTS_BUCKET)
      .remove(filtered);

    if (error) {
      throw new Error(error.message);
    }

    for (const p of filtered) {
      for (const key of this.urlCache.keys()) {
        if (key.startsWith(`${p}::`)) {
          this.urlCache.delete(key);
        }
      }
    }
  }
}

export const storageProvider: StorageProvider = new SupabaseStorageProvider();
