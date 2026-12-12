import { describe, it, expect } from 'vitest';
import { computeCompatibility, loadWeights, type MatchInput } from '../src/services/matching';

const base: MatchInput = {
  budgetMin: 6000, budgetMax: 9000, preferredLocationId: 'loc1', preferredCity: 'Pune', collegeId: 'c1',
  moveInDate: new Date('2027-06-01'), accommodationType: 'FLAT', roomSharing: 'SHARED_ROOM',
  preference: { cleanliness: 4, noiseTolerance: 2, sleepSchedule: 'EARLY_BIRD', studyHabit: 'QUIET_AT_HOME', smoking: 'NON_SMOKER', food: 'VEGETARIAN', socialStyle: 'AMBIVERT', pets: 'NO_PETS', guests: 'RARELY' },
};
const empty: MatchInput = { budgetMin: null, budgetMax: null, preferredLocationId: null, collegeId: null, moveInDate: null, accommodationType: null, roomSharing: null, preference: null };

describe('compatibility', () => {
  it('identical complete profiles score 100', () => {
    expect(computeCompatibility(base, base).score).toBe(100);
  });
  it('missing information is never a perfect match', () => {
    const r = computeCompatibility(base, empty);
    expect(r.score).toBe(0);
    expect(r.factors.every((f) => !f.known)).toBe(true);
  });
  it('differences lower the score and are explained', () => {
    const other: MatchInput = { ...base, budgetMin: 15000, budgetMax: 20000, preferredLocationId: 'loc2', moveInDate: new Date('2027-12-01'), preference: { ...base.preference, smoking: 'SMOKER', okWithSmoker: true } };
    const withOk = { ...base, preference: { ...base.preference, okWithSmoker: false } };
    const r = computeCompatibility(withOk, other);
    expect(r.score).toBeLessThan(50);
    expect(r.factors.find((f) => f.factor === 'budget')!.note).toMatch(/do not overlap/);
    expect(r.factors.find((f) => f.factor === 'location')!.note).toMatch(/Same city|Same college/);
  });
  it('a close match ranks above a distant one', () => {
    const close = { ...base, budgetMin: 7000, budgetMax: 10000, moveInDate: new Date('2027-06-10') };
    const far = { ...base, budgetMin: 12000, budgetMax: 14000, preferredLocationId: 'loc9' };
    expect(computeCompatibility(base, close).score).toBeGreaterThan(computeCompatibility(base, far).score);
  });
  it('highlights mention shared traits', () => {
    expect(computeCompatibility(base, base).highlights).toEqual(expect.arrayContaining(['Very similar budget', 'Compatible move-in dates']));
  });
  it('weights are configurable', () => {
    const w = loadWeights('{"budget":100,"location":0,"lifestyle":0,"moveIn":0,"accommodation":0}');
    const r = computeCompatibility(base, { ...empty, budgetMin: 6000, budgetMax: 9000 }, w);
    expect(r.score).toBe(100);
    expect(loadWeights('not json').budget).toBe(30);
  });
});
