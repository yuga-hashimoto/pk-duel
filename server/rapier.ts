/** Workers may not compile WebAssembly from bytes, so the engine is linked to the precompiled module instead. Same version, same binary. */
import * as RAPIER from '@dimforge/rapier3d';
import * as glue from '@dimforge/rapier3d/rapier_wasm3d_bg.js';
import engine from '@dimforge/rapier3d/rapier_wasm3d_bg.wasm';

glue.__wbg_set_wasm(new WebAssembly.Instance(engine, { './rapier_wasm3d_bg.js': glue as unknown as WebAssembly.ModuleImports }).exports);
export * from '@dimforge/rapier3d';
export default { ...RAPIER, init: async (): Promise<void> => undefined };
