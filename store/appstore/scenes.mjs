// What capture.mjs takes and compose.mjs lays out.
export const DEVICES = { iphone: [440, 956, 3], ipad: [1032, 1376, 2] }
export const DEVICE_NAMES = Object.keys(DEVICES)
/** In the order they appear in the store: the first three say what the game is and why it is fun. */
export const SCENES = ['shoot', 'read', 'save', 'duel', 'team', 'daily']
/** The app's language for a store locale: what the page calls itself once it has loaded. */
export const appLang = (ui) => (ui === 'zh-CN' ? 'zh-Hans' : ui === 'zh-TW' ? 'zh-Hant' : ui.split('-')[0])
