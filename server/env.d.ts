/// <reference types="@cloudflare/workers-types" />
declare module '*.wasm' { const m: WebAssembly.Module; export default m; }
declare module '@dimforge/rapier3d/rapier_wasm3d_bg.js' { export function __wbg_set_wasm(e: WebAssembly.Exports): void; }
