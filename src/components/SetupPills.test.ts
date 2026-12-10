import { describe, expect, it } from 'vitest';
import { greensWords } from './SetupPills';

describe('greensWords', () => {
  it('says only what is known, in plain words', () => {
    expect(greensWords({}, null)).toEqual([]);
    expect(greensWords({ greenSpeed: 'fast', bumpy: 3 }, null)).toEqual(['Fast', 'Bumpy']);
    expect(greensWords({ greenSpeed: 'medium', bumpy: 2 }, 2.0)).toEqual(['Medium', 'Moderate slopes']);
    expect(greensWords({ aerated: true, bumpy: 1 }, 3.4)).toEqual(['Aerated', 'Severe slopes']);
  });
});
