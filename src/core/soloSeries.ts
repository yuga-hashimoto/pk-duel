export const SOLO_LENGTHS=[3,5,10] as const;
export type SoloLength=typeof SOLO_LENGTHS[number];

/** Old saves, other match formats and invalid values keep the original ten-kick series. */
export const soloLength=(value:unknown):SoloLength=>value===3||value===5||value===10?value:10;
export const soloSeriesGood=(kicks:readonly boolean[]):boolean=>kicks.length>0&&kicks.filter(Boolean).length>=Math.ceil(kicks.length/2);
