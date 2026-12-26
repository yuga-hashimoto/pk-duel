/** Four kinds of match day. The light changes, the visibility of the body never does. */
export type AmbienceName = 'night' | 'dusk' | 'day' | 'rain';
export interface Ambience {
  sky: readonly [top: string, horizon: string]; haze: string;
  hemi: readonly [sky: string, ground: string, power: number];
  key: { color: string; power: number; at: readonly [number, number, number] };
  fill: { color: string; power: number; at: readonly [number, number, number] };
  /** brightness and tint of people and concrete */
  crowd: string; crowdPower: number; boards: number; lamps: number;
  grass: string; wet: number; exposure: number; reflect: number;
}
export const AMBIENCES: Readonly<Record<AmbienceName, Ambience>> = {
  night: { sky: ['#04070f', '#0d1730'], haze: '#0c1428', hemi: ['#c9d9ff', '#31491f', 0.95], key: { color: '#fff6e6', power: 3.1, at: [9, 17, 20] }, fill: { color: '#e2ebff', power: 1.9, at: [-13, 16, -6] },
    crowd: '#b9c6e6', crowdPower: 0.82, boards: 1.25, lamps: 16, grass: '#5b7643', wet: 0.08, exposure: 0.92, reflect: 0.55 },
  dusk: { sky: ['#263a72', '#f0905a'], haze: '#8c6470', hemi: ['#b9b8f0', '#4a4a24', 1.05], key: { color: '#ffb877', power: 3.4, at: [-17, 9, 17] }, fill: { color: '#cfdcff', power: 1.5, at: [12, 15, -5] },
    crowd: '#e0b2a4', crowdPower: 0.8, boards: 1.1, lamps: 9, grass: '#5a8044', wet: 0, exposure: 0.92, reflect: 0.6 },
  day: { sky: ['#3f7fd0', '#c9dff2'], haze: '#b4cbe0', hemi: ['#cfe4ff', '#5c7a34', 1.35], key: { color: '#fff3d8', power: 4, at: [11, 20, 13] }, fill: { color: '#d6e6ff', power: 0.8, at: [-10, 12, -8] },
    crowd: '#fff4e4', crowdPower: 1.1, boards: 0.85, lamps: 1.2, grass: '#688246', wet: 0, exposure: 0.74, reflect: 0.75 },
  rain: { sky: ['#0b1018', '#2a3646'], haze: '#26313f', hemi: ['#c3d2e6', '#2c4020', 1.15], key: { color: '#eef4ff', power: 2.4, at: [8, 18, 19] }, fill: { color: '#dbe7ff', power: 1.9, at: [-12, 16, -6] },
    crowd: '#a9b8cc', crowdPower: 0.7, boards: 1.2, lamps: 18, grass: '#506d40', wet: 1, exposure: 0.96, reflect: 0.95 },
};
export const AMBIENCE_ORDER = ['night', 'day', 'dusk', 'rain'] as const satisfies readonly AmbienceName[];
/** What chance may bring. Rain only falls when somebody asks for it. */
const FAIR = ['night', 'day', 'dusk'] as const;
/** `r`: a random number from 0 up to 1. */
export const pickAmbience = (want: AmbienceName | 'auto', r: number): AmbienceName => (want === 'auto' ? FAIR[Math.floor(r * FAIR.length)]! : want);
