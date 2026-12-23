import { describe, expect, test } from 'vitest';
import { en } from '../en';
import { es } from '../es';

/**
 * Catalog parity guard (#1852).
 *
 * `es` is typed as a PartialMessageCatalog, so TypeScript alone does not
 * stop a new English key shipping without a Spanish translation (it would
 * silently fall back to English at runtime), nor does it stop a translation
 * dropping/renaming an interpolation placeholder such as `{count}`.
 * These tests make both mistakes fail CI instead.
 */

/** Sorted placeholder names in a template, keeping duplicates. */
function placeholders(template: string): string[] {
  return [...template.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
}

describe('i18n catalog parity (en vs es)', () => {
  test('every en key exists in es with a non-empty translation', () => {
    const missing = Object.keys(en).filter((key) => {
      const value = es[key as keyof typeof en];
      return typeof value !== 'string' || value.trim() === '';
    });

    expect(missing).toEqual([]);
  });

  test('es has no keys that do not exist in en', () => {
    const extra = Object.keys(es).filter(
      (key) => !Object.prototype.hasOwnProperty.call(en, key),
    );

    expect(extra).toEqual([]);
  });

  test('every placeholder in en exists in es (and vice versa) for each key', () => {
    const mismatched: string[] = [];

    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      const enValue = en[key];
      const esValue = es[key];
      if (typeof esValue !== 'string') continue; // covered by the missing-key test

      // Compare per plural segment (`singular|plural`) so a placeholder
      // dropped from just one form is caught too, not only overall.
      const enSegments = enValue.split('|');
      const esSegments = esValue.split('|');
      if (enSegments.length !== esSegments.length) {
        mismatched.push(
          `${key}: en has ${enSegments.length} plural segment(s), es has ${esSegments.length}`,
        );
        continue;
      }

      enSegments.forEach((segment, index) => {
        const enPlaceholders = placeholders(segment);
        const esPlaceholders = placeholders(esSegments[index]);
        if (enPlaceholders.join(',') !== esPlaceholders.join(',')) {
          mismatched.push(
            `${key} segment ${index}: en placeholders [${enPlaceholders.join(', ')}] != es placeholders [${esPlaceholders.join(', ')}]`,
          );
        }
      });
    }

    expect(mismatched).toEqual([]);
  });
});
