/**
 * Rentora roommate compatibility estimate.
 *
 * Explainable weighted model. Each factor yields a value in [0, 1] computed only from data
 * both students actually provided. Missing data scores 0 for that factor (never a "perfect
 * match"), and the factor is reported as "not enough information".
 *
 * Protected / sensitive characteristics (gender, religion, etc.) are NOT inputs to the score.
 * This is an estimate to help discovery — not a guarantee two people will get along.
 */
import type { RoommatePreference, StudentProfile } from '@prisma/client';

export type MatchFactor = 'budget' | 'location' | 'lifestyle' | 'moveIn' | 'accommodation';
export type Weights = Record<MatchFactor, number>;

export const DEFAULT_WEIGHTS: Weights = {
  budget: 30,
  location: 25,
  lifestyle: 20,
  moveIn: 15,
  accommodation: 10,
};

export function loadWeights(json?: string): Weights {
  if (!json) return DEFAULT_WEIGHTS;
  try {
    const parsed = JSON.parse(json);
    const w = { ...DEFAULT_WEIGHTS };
    for (const k of Object.keys(w) as MatchFactor[]) {
      if (typeof parsed[k] === 'number' && parsed[k] >= 0) w[k] = parsed[k];
    }
    return w;
  } catch {
    return DEFAULT_WEIGHTS;
  }
}

export type MatchInput = Pick<
  StudentProfile,
  'budgetMin' | 'budgetMax' | 'preferredLocationId' | 'collegeId' | 'moveInDate' | 'accommodationType' | 'roomSharing'
> & {
  preferredCity?: string | null;
  preference?: Partial<RoommatePreference> | null;
};

export interface FactorResult {
  factor: MatchFactor;
  label: string;
  value: number; // 0..1
  weight: number;
  known: boolean;
  note: string;
}

export interface MatchResult {
  score: number; // 0..100
  factors: FactorResult[];
  highlights: string[];
  completeness: number; // share of factors with enough data
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));

function budgetFactor(a: MatchInput, b: MatchInput): Omit<FactorResult, 'weight'> {
  const label = 'Budget';
  if (a.budgetMax == null || b.budgetMax == null) {
    return { factor: 'budget', label, value: 0, known: false, note: 'Budget not shared by both students' };
  }
  const aMin = a.budgetMin ?? 0;
  const bMin = b.budgetMin ?? 0;
  const overlap = Math.min(a.budgetMax, b.budgetMax) - Math.max(aMin, bMin);
  if (overlap >= 0) {
    const narrower = Math.max(1, Math.min(a.budgetMax - aMin, b.budgetMax - bMin));
    const value = clamp(0.7 + 0.3 * (overlap / narrower));
    return { factor: 'budget', label, value, known: true, note: value > 0.9 ? 'Very similar budget' : 'Overlapping budget range' };
  }
  const gap = -overlap;
  const scale = Math.max(1000, 0.3 * Math.max(a.budgetMax, b.budgetMax));
  const value = clamp(0.5 * (1 - gap / scale));
  return {
    factor: 'budget',
    label,
    value,
    known: true,
    note: value > 0 ? `Budgets are close (₹${gap.toLocaleString('en-IN')} apart)` : 'Budgets do not overlap',
  };
}

function locationFactor(a: MatchInput, b: MatchInput): Omit<FactorResult, 'weight'> {
  const label = 'Location';
  const areaKnown = Boolean(a.preferredLocationId && b.preferredLocationId);
  const collegeKnown = Boolean(a.collegeId && b.collegeId);
  if (!areaKnown && !collegeKnown) {
    return { factor: 'location', label, value: 0, known: false, note: 'Preferred area not shared by both students' };
  }
  let area = 0;
  if (areaKnown) {
    if (a.preferredLocationId === b.preferredLocationId) area = 1;
    else if (a.preferredCity && a.preferredCity === b.preferredCity) area = 0.35;
  }
  const college = collegeKnown && a.collegeId === b.collegeId ? 1 : 0;
  const value = clamp(0.75 * area + 0.25 * college);
  const notes: string[] = [];
  if (area === 1) notes.push('Same preferred area');
  else if (area > 0) notes.push('Same city, different area');
  else if (areaKnown) notes.push('Different preferred areas');
  if (college) notes.push('Same college');
  return { factor: 'location', label, value, known: true, note: notes.join(' · ') };
}

function moveInFactor(a: MatchInput, b: MatchInput): Omit<FactorResult, 'weight'> {
  const label = 'Move-in date';
  if (!a.moveInDate || !b.moveInDate) {
    return { factor: 'moveIn', label, value: 0, known: false, note: 'Move-in date not shared by both students' };
  }
  const days = Math.abs(new Date(a.moveInDate).getTime() - new Date(b.moveInDate).getTime()) / 86_400_000;
  const value = days <= 14 ? 1 : days <= 30 ? 0.8 : days <= 60 ? 0.5 : days <= 90 ? 0.25 : 0;
  const note = days <= 30 ? 'Compatible move-in dates' : days <= 90 ? `Move-in dates ${Math.round(days)} days apart` : 'Move-in dates far apart';
  return { factor: 'moveIn', label, value, known: true, note };
}

function pairScore<T>(x: T | null | undefined, y: T | null | undefined, anyValue?: T): number | null {
  if (x == null || y == null) return null;
  if (x === y) return x === anyValue ? 0.85 : 1;
  if (x === anyValue || y === anyValue) return 0.85;
  return 0.2;
}

function accommodationFactor(a: MatchInput, b: MatchInput): Omit<FactorResult, 'weight'> {
  const label = 'Accommodation';
  const parts = [pairScore(a.accommodationType, b.accommodationType, 'ANY'), pairScore(a.roomSharing, b.roomSharing, 'ANY')].filter(
    (v): v is number => v !== null,
  );
  if (!parts.length) return { factor: 'accommodation', label, value: 0, known: false, note: 'Accommodation preference not shared' };
  // Each missing sub-answer counts as 0 so incomplete profiles never look perfect.
  const value = parts.reduce((s, v) => s + v, 0) / 2;
  return { factor: 'accommodation', label, value, known: true, note: value >= 0.8 ? 'Similar accommodation preferences' : 'Different accommodation preferences' };
}

const ORDER = {
  sleep: { EARLY_BIRD: 0, FLEXIBLE: 1, NIGHT_OWL: 2 },
  social: { INTROVERT: 0, AMBIVERT: 1, EXTROVERT: 2 },
  guests: { RARELY: 0, SOMETIMES: 1, OFTEN: 2 },
} as const;

function ordinal(x: number | null | undefined, y: number | null | undefined, range: number): number | null {
  if (x == null || y == null) return null;
  return 1 - Math.abs(x - y) / range;
}

function lifestyleFactor(a: MatchInput, b: MatchInput): Omit<FactorResult, 'weight'> & { matched: string[] } {
  const label = 'Lifestyle';
  const p = a.preference ?? {};
  const q = b.preference ?? {};
  const checks: { name: string; v: number | null }[] = [];

  checks.push({ name: 'cleanliness', v: ordinal(p.cleanliness, q.cleanliness, 4) });
  checks.push({ name: 'noise tolerance', v: ordinal(p.noiseTolerance, q.noiseTolerance, 4) });
  checks.push({
    name: 'sleep schedule',
    v: p.sleepSchedule && q.sleepSchedule ? ordinal(ORDER.sleep[p.sleepSchedule], ORDER.sleep[q.sleepSchedule], 2) : null,
  });
  checks.push({
    name: 'social style',
    v: p.socialStyle && q.socialStyle ? ordinal(ORDER.social[p.socialStyle], ORDER.social[q.socialStyle], 2) : null,
  });
  checks.push({
    name: 'guests',
    v: p.guests && q.guests ? ordinal(ORDER.guests[p.guests], ORDER.guests[q.guests], 2) : null,
  });
  checks.push({ name: 'study habits', v: pairScore(p.studyHabit, q.studyHabit, 'FLEXIBLE') });

  // Smoking: conflict only when one smokes and the other is not OK with it.
  let smoke: number | null = null;
  if (p.smoking && q.smoking) {
    const conflict = (s: typeof p.smoking, ok: boolean | null | undefined) => s !== 'NON_SMOKER' && ok === false;
    if (p.smoking === q.smoking) smoke = 1;
    else if (conflict(p.smoking, q.okWithSmoker) || conflict(q.smoking, p.okWithSmoker)) smoke = 0;
    else smoke = 0.6;
  }
  checks.push({ name: 'smoking', v: smoke });

  // Food: same habit = 1; conflict when one cooks non-veg and the other is not OK with it.
  let food: number | null = null;
  if (p.food && q.food) {
    const nonVeg = (f: string) => f === 'NON_VEGETARIAN' || f === 'EGGETARIAN';
    if (p.food === q.food) food = 1;
    else if ((nonVeg(p.food) && q.okWithNonVeg === false) || (nonVeg(q.food) && p.okWithNonVeg === false)) food = 0.1;
    else food = 0.65;
  }
  checks.push({ name: 'food habits', v: food });

  let pets: number | null = null;
  if (p.pets && q.pets) {
    if (p.pets === q.pets) pets = 1;
    else if ((p.pets === 'HAVE_PETS' && q.pets === 'NO_PETS') || (q.pets === 'HAVE_PETS' && p.pets === 'NO_PETS')) pets = 0;
    else pets = 0.7;
  }
  checks.push({ name: 'pets', v: pets });

  const answered = checks.filter((c) => c.v !== null) as { name: string; v: number }[];
  if (answered.length === 0) {
    return { factor: 'lifestyle', label, value: 0, known: false, note: 'Lifestyle preferences not shared by both', matched: [] };
  }
  const avg = answered.reduce((s, c) => s + c.v, 0) / answered.length;
  const coverage = answered.length / checks.length;
  // Few shared answers lower confidence, so the factor is scaled down by coverage.
  const value = clamp(avg * (0.4 + 0.6 * coverage));
  const matched = answered.filter((c) => c.v >= 0.85).map((c) => c.name);
  const note =
    matched.length > 0
      ? `Similar ${matched.slice(0, 3).join(', ')}`
      : avg < 0.4
        ? 'Several lifestyle differences'
        : 'Some lifestyle differences';
  return { factor: 'lifestyle', label, value, known: true, note, matched };
}

export function computeCompatibility(a: MatchInput, b: MatchInput, weights: Weights = DEFAULT_WEIGHTS): MatchResult {
  const raw = [budgetFactor(a, b), locationFactor(a, b), lifestyleFactor(a, b), moveInFactor(a, b), accommodationFactor(a, b)];
  const total = Object.values(weights).reduce((s, w) => s + w, 0) || 1;
  const factors: FactorResult[] = raw.map((r) => ({
    factor: r.factor,
    label: r.label,
    value: Math.round(r.value * 100) / 100,
    known: r.known,
    note: r.note,
    weight: weights[r.factor],
  }));
  const score = Math.round((factors.reduce((s, f) => s + f.value * f.weight, 0) / total) * 100);
  const highlights = factors
    .filter((f) => f.known && f.value >= 0.7)
    .sort((x, y) => y.value * y.weight - x.value * x.weight)
    .map((f) => f.note);
  return { score, factors, highlights, completeness: factors.filter((f) => f.known).length / factors.length };
}
