import { describe, expect, it } from 'vitest';
import { en } from '../en';
import { es } from '../es';
import { VALIDATION_CODES } from '../../utils/vaultValidation';
import { FILE_SIGNATURE_MISMATCH_CODE } from '../../utils/fileSignature';

describe('validation code catalog coverage', () => {
  it('has an en and es entry for every validation code', () => {
    for (const code of VALIDATION_CODES) {
      const key = `createVault.validation.${code}` as keyof typeof en;
      expect(en[key], `Missing en entry for ${key}`).toBeTruthy();
      expect(es[key], `Missing es entry for ${key}`).toBeTruthy();
    }
  });

  it('has an en and es entry for the file signature error code', () => {
    const key = `createVault.evidence.error.${FILE_SIGNATURE_MISMATCH_CODE}` as keyof typeof en;
    expect(en[key], `Missing en entry for ${key}`).toBeTruthy();
    expect(es[key], `Missing es entry for ${key}`).toBeTruthy();
  });
});
