import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const require = createRequire('/home/user/unc9/planning/proto/w1/package.json'); const { chromium } = require('playwright');
const W1='/home/user/unc9/planning/proto/w1';
const MODE=process.env.MODE||'B';
const srv=http.createServer((q,r)=>{const p=new URL(q.url,'http://x').pathname;const f=path.join(W1,p==='/'?'index.html':p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory())return void r.writeHead(404).end();
 let body=fs.readFileSync(f,'utf8');
 if(MODE==='B'&&p.endsWith('/core/constants.js')){
   body=body.replace('const HORIZON_Y = 185;','const HORIZON_Y = 300;').replace('floorScale: THUMB_ZONE_TOP - HORIZON_Y,','floorScale: 304,').replace('lateralScale: 95,','lateralScale: 190,');
 }
 r.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html':'text/javascript'});r.end(body)});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));
const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1000,height:900},deviceScaleFactor:2}); const pg=await ctx.newPage();
pg.on('pageerror',e=>console.log('ERR',e.message));
await pg.clock.install({time:0});
await pg.goto(`http://127.0.0.1:${srv.address().port}/index.html?seed=1&sound=0&dev=0&t=stepLimit:99`);
for (const t of [6.5,12]) { await pg.clock.runFor(t*1000-(await pg.evaluate(()=>performance.now()))); await pg.locator('#frame').screenshot({path:`cam${MODE}-${t}.png`}); }
await b.close(); srv.close(); console.log('ok');
