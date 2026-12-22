/**
 * What professionals really do, used to calibrate the CPU players and quoted in the statistics screen.
 *
 * Own aggregation of 1026 penalties (689 in matches, 337 in 33 shootouts) from StatsBomb Open Data
 * (https://github.com/statsbomb/open-data): World Cups 2018 and 2022, Euros 2020 and 2024, Copa America 2024, AFCON 2023,
 * women's World Cups and Euros, and top league seasons. Only these totals are stored here, no event data.
 * `watching` and `earlyDive`: 7872 penalties, Bransen et al. 2025 (arXiv 2505.24629).
 * `staysCentral`: 286 penalties, Bar-Eli et al. 2007.
 */
export const REAL = {
  kicks: 1026, shootouts: 33,
  goal: 0.721, saved: 0.192, post: 0.041, off: 0.046,
  /** share of kicks per zone: low natural side, low centre, low far side, then the same three high. Natural = left for a right-footer. */
  zones: [0.385, 0.048, 0.252, 0.139, 0.071, 0.104],
  zoneGoal: [0.69, 0.8, 0.69, 0.83, 0.71, 0.72],
  zoneSaved: [0.24, 0.2, 0.28, 0.07, 0.03, 0.09],
  /** average flight speed of scored penalties, m/s: 5, 25, 50, 75, 95 % */
  speed: [13.8, 18.3, 21.3, 24.5, 30.4],
  savesWith: { bothHands: 0.52, oneHand: 0.4, feet: 0.07 }, caught: 0.1,
  watching: 0.206, earlyDive: 0.615, staysCentral: 0.063,
} as const;

/** Zone weights in world order (column -1, 0, +1; low row first) for a kicker's foot. */
export const zonesFor = (z: readonly number[], foot: 'right' | 'left'): number[] =>
  foot === 'right' ? [...z] : [z[2]!, z[1]!, z[0]!, z[5]!, z[4]!, z[3]!];
