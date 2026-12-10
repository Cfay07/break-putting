import { describe, expect, it } from 'vitest';
import { greensWords } from './SetupPills';

describe('greensWords', () => {
  it('says only what is known, in plain words', () => {
    expect(greensWords({}, null)).toEqual([]);
    expect(greensWords({ greenSpeed: 'fast', bumpy: 3 }, null)).toEqual(['Fast', 'Bumpy']);
    expect(greensWords({ greenSpeed: 'medium', bumpy: 2 }, { typical: 2.9, humps: 6 })).toEqual([
      'Medium',
      'Moderate slopes',
    ]);
    expect(greensWords({ aerated: true }, { typical: 2.9, humps: 8.4 })).toEqual(['Aerated', 'Moderate, rolling slopes']);
    expect(greensWords({}, { typical: 3.7, humps: 4 })).toEqual(['Severe slopes']);
  });
});
