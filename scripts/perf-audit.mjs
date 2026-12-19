// Lighthouse-style budget audit (no deps): node scripts/perf-audit.mjs [baseUrl]
const base=(process.argv[2]||"https://zayy-eg.vercel.app").replace(/\/$/,"");
const budgets={"/":{ttfb:800,html:320000},"/shop":{ttfb:1000,html:260000},"/cart":{ttfb:800,html:120000}};
let fail=0;
for(const[path,b]of Object.entries(budgets)){const times=[];let size=0,cache="";
 for(let i=0;i<3;i++){const t=performance.now();const res=await fetch(base+path);const buf=await res.arrayBuffer();times.push(performance.now()-t);size=buf.byteLength;cache=res.headers.get("x-vercel-cache")||"";}
 const med=times.sort((a,b)=>a-b)[1];const ok=med<=b.ttfb&&size<=b.html;if(!ok)fail++;
 console.log(`${path} median=${Math.round(med)}ms html=${Math.round(size/1024)}KB cache=${cache} budget=${b.ttfb}ms/${Math.round(b.html/1024)}KB ${ok?"OK":"OVER"}`);}
process.exit(fail?1:0);
