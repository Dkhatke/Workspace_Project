import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Valid 1x1 red JPEG (real JFIF headers + valid Huffman/scan data)
export const SAMPLE_JPEG_BASE64 =
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

// Valid 2x2 RGBA PNG with transparency
export const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mP8z8BQz0AEwMQAABjWAwH6M+k/AAAAAElFTkSuQmCC';

export function getAdminClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      'E2E tests require SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local',
    );
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export function getAnonClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      'E2E tests require VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local',
    );
  }
  return createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function createTestAssets(dir: string) {
  await fs.mkdir(dir, { recursive: true });
  const jpgPath = path.join(dir, 'sample.jpg');
  const pngPath = path.join(dir, 'sample.png');
  const gifPath = path.join(dir, 'bad.gif');
  const fakeExePath = path.join(dir, 'renamed-exe.jpg');
  const hugePath = path.join(dir, 'too-big.jpg');

  await fs.writeFile(jpgPath, Buffer.from(SAMPLE_JPEG_BASE64, 'base64'));
  await fs.writeFile(pngPath, Buffer.from(SAMPLE_PNG_BASE64, 'base64'));
  await fs.writeFile(gifPath, Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;', 'binary'));
  await fs.writeFile(fakeExePath, Buffer.from('MZ\x90\x00\x03\x00\x00\x00not-an-image', 'binary'));

  // >10 MB file starting with JPEG magic bytes
  const bigBuf = Buffer.alloc(10 * 1024 * 1024 + 1024, 0);
  bigBuf[0] = 0xff;
  bigBuf[1] = 0xd8;
  bigBuf[2] = 0xff;
  await fs.writeFile(hugePath, bigBuf);

  return { jpgPath, pngPath, gifPath, fakeExePath, hugePath };
}
