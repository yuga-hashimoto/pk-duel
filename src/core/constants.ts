/** World dimensions (metres) and physical constants. See docs/DESIGN.md §1. */
export const DT = 1 / 120;
export const GOAL_HALF_W = 3.66;
export const GOAL_H = 2.44;
export const POST_R = 0.06;
export const NET_DEPTH = 2.0;
export const SPOT_Z = 11;
export const BALL_R = 0.11;
export const BALL_M = 0.43;
export const GRAVITY = 9.81;
/** Keeper stands with the heels on the line. */
export const KEEPER_Z = 0.28;

/** Shooter timeline, seconds relative to contact. */
export const PLANT_T = -0.2;
export const IDEAL_RELEASE = -0.12;
export const LAST_RELEASE = -0.02;
/** Hold time that maps to power 1.0. */
export const FULL_CHARGE = 0.75;
export const MAX_CHARGE = 1.3;
