import { describe, expect, it } from 'vitest';
import { detectImageMagicBytes } from './image';

describe('image magic byte detection', () => {
  it('accepts valid JPEG magic bytes', () => {
    expect(
      detectImageMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00])),
    ).toBe('image/jpeg');
  });

  it('accepts valid PNG magic bytes', () => {
    expect(
      detectImageMagicBytes(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      ),
    ).toBe('image/png');
  });

  it('rejects GIF, PE/EXE, and short buffers', () => {
    // GIF89a
    expect(
      detectImageMagicBytes(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])),
    ).toBeNull();
    // MZ (.exe)
    expect(
      detectImageMagicBytes(new Uint8Array([0x4d, 0x5a, 0x90, 0x00])),
    ).toBeNull();
    // Short
    expect(detectImageMagicBytes(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });
});
