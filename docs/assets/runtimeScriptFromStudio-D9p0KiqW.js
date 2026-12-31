import{aB as r}from"./index-CUGY62tG.js";async function i(){const t=await r("/api/runtime.js");if(!t.ok)throw new Error(`HTTP ${t.status}`);return t.text()}export{i as getHyperframeRuntimeScript};
