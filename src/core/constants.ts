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
/** The advertising boards round the pitch, as they are drawn: the one behind the goal, the two at the sides, the one at the far end, their height. */
export const BOARD_Z = -6;
export const BOARD_X = 37.5;
export const BOARD_FRONT_Z = 110;
export const BOARD_H = 0.92;
/** The front row of the crowd behind the goal. */
export const STAND_Z = -9.5;
/** Keeper stands with the heels on the line. */
export const KEEPER_Z = 0.28;

/** Shooter timeline, seconds relative to contact. */
export const PLANT_T = -0.2;
/** A flick up to here is struck cleanly; later ones get scruffier until LAST_RELEASE. */
export const IDEAL_RELEASE = -0.1;
export const LAST_RELEASE = -0.02;
/** A flick before this moment is ignored: the taker is still far from the ball. */
export const ARMED_FROM = -1;
