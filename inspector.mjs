/**
 * WebGL Inspector — opt-in frame instrumentation.
 * No network requests or automatic collection.
 * Call beginFrame/endFrame around your renderer.
 */
export function createInspector(gl) {
  const frames = [];
  let start = null, last = null, calls = 0, triangles = 0;
  const originals = new Map();
  const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const pending = [];
  let query = null, active = null;
  function collect() {
    if (!ext) return;
    const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
    for (let i = pending.length - 1; i >= 0; i--) {
      const p = pending[i];
      if (disjoint || gl.getQueryParameter(p.query, gl.QUERY_RESULT_AVAILABLE)) {
        p.frame.gpuMs = disjoint ? null : gl.getQueryParameter(p.query, gl.QUERY_RESULT) / 1e6;
        gl.deleteQuery(p.query); pending.splice(i, 1);
      }
    }
  }
  for (const name of ["drawArrays","drawElements","drawArraysInstanced","drawElementsInstanced"]) {
    if (typeof gl[name] !== "function") continue;
    const original = gl[name];
    originals.set(name, original);
    gl[name] = function(...args) {
      const result = original.apply(this,args);
      if (start !== null) {
        calls++;
        const count = name.includes("Elements") ? args[1] : args[2];
        const instances = name.endsWith("Instanced") ? args.at(-1) : 1;
        if (args[0] === gl.TRIANGLES) triangles += Math.floor(count / 3) * instances;
        else if ([gl.TRIANGLE_STRIP,gl.TRIANGLE_FAN].includes(args[0])) triangles += Math.max(0,count-2)*instances;
      }
      return result;
    };
  }
  return {
    beginFrame() {
      if (start !== null) throw new Error("Frame already active");
      collect(); calls=0; triangles=0;
      const now=performance.now();
      active={intervalMs:last===null?null:now-last,gpuMs:null}; last=now;
      if(ext && pending.length<32 && !gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)) {
        query=gl.createQuery(); if(query) gl.beginQuery(ext.TIME_ELAPSED_EXT,query);
      }
      start=performance.now();
    },
    endFrame() {
      if(start===null) throw new Error("No active frame");
      Object.assign(active,{cpuSubmissionMs:performance.now()-start,drawCalls:calls,estimatedTriangles:triangles});
      if(query){gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push({query,frame:active});query=null;}
      frames.push(active); start=null; active=null;
    },
    report() {
      collect();
      const intervals=frames.map(f=>f.intervalMs).filter(x=>x>0).sort((a,b)=>a-b);
      const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
      const m=mean(intervals);
      return {version:1,averageFps:m?1000/m:null,p95FrameMs:intervals.length?intervals[Math.ceil(intervals.length*.95)-1]:null,averageDrawCalls:mean(frames.map(f=>f.drawCalls)),averageGpuMs:mean(frames.map(f=>f.gpuMs).filter(x=>x!==null)),frames:frames.map(f=>({...f}))};
    },
    dispose() {
      if(start!==null) this.endFrame();
      for(const [name,fn] of originals) gl[name]=fn;
      for(const p of pending) gl.deleteQuery(p.query);
      pending.length=0;
    }
  };
}
export async function measureCadence(durationMs=5000) {
  const intervals=[]; let last=null, first=null;
  await new Promise(resolve=>{
    function tick(t){if(first===null)first=t;if(last!==null)intervals.push(t-last);last=t;if(t-first>=durationMs)resolve();else requestAnimationFrame(tick);}
    requestAnimationFrame(tick);
  });
  const sorted=[...intervals].sort((a,b)=>a-b);
  const median=sorted[Math.floor(sorted.length/2)];
  return {medianCallbackHz:1000/median,intervals,visibility:document.visibilityState};
}
