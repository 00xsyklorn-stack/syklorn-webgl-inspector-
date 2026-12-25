# SYKLORN WebGL Inspector

Experimental opt-in browser rendering profiler.

```js
import { createInspector, measureCadence } from './inspector.mjs';
const profiler = createInspector(gl);
// Inside your existing animation loop:
profiler.beginFrame();
try { renderer.render(scene, camera); } finally { profiler.endFrame(); }
// After sampling:
console.log(JSON.stringify(profiler.report(), null, 2));
profiler.dispose();
// Separate browser cadence test:
console.log(await measureCadence(5000));
```

CPU submission time is not GPU execution time. GPU timing requires the WebGL2 timer query extension and may be unavailable. Triangle counts are estimates and exclude extension-based multi-draw. Install before the renderer caches draw functions. Do not nest GPU timer queries. Run a baseline without instrumentation to measure overhead. Keep the tab visible during cadence tests. No data is sent to a server. Experimental implementation; browser validation pending.
