/** The only words the anonymous daily counts know, shared by the game and the server. */
export const COUNT_EVENTS=['new','open','d1','d7','dare_open','dare_play','dare_done','join_open','tutorial','match','share'] as const;
export type CountEvent=(typeof COUNT_EVENTS)[number];
export const COUNT_PLACES=['web','app'] as const;
