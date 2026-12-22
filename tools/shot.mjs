import { createRequire } from 'module'; import http from 'http'; import fs from 'fs';
const { chromium } = createRequire('/usr/local/lib/node_modules/x')(process.env.PW);
const srv = http.createServer((q,r)=>{ const u=q.url.split('?')[0], f='site'+(u==='/'?'/index.html':u); if(!fs.existsSync(f)){r.writeHead(404);return r.end();} r.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':'text/html'}); r.end(fs.readFileSync(f)); }).listen(4180);
const br = await chromium.launch({ executablePath:'/usr/bin/google-chrome', args:['--no-proxy-server','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const go = async (w,h,name) => { const p = await br.newPage({ viewport:{width:w,height:h}, hasTouch:true, isMobile:true });
  p.on('pageerror',e=>console.log('ERR',e.message)); p.on('console',m=>m.type()==='error'&&console.log('console',m.text()));
  await p.route('**/*', r=>{ const u=r.request().url(); if(u.includes('three.module.js')) return r.fulfill({contentType:'text/javascript',body:fs.readFileSync('node_modules/three/build/three.module.js')}); if(u.includes('localhost')) return r.continue(); return r.abort(); });
  await p.goto('http://localhost:4180/'); await p.waitForFunction('window.__c5'); await p.evaluate(()=>{__c5.stop=true}); return p; };
const adv = (p,n,js='') => p.evaluate(([n,js])=>{ const f=new Function('M','i',js+';return i'); for(let k=0;k<n;k++){ const M=__c5.M; M.step(1/60,f(M,__c5.input())); __c5.events(); } for(let k=0;k<40;k++) window.__n=k; __c5.hud(true); for(let k=0;k<12;k++) __c5.draw(.05,1); },[n,js]);
const p = await go(915,412); await adv(p,400); await p.screenshot({path:'s1.png'});
await p.tap('#play'); await p.screenshot({path:'s2.png'}); await p.tap('#helpok'); console.log('state',await p.evaluate('__c5.state')); await adv(p,200,'i.x=1;i.sprint=true'); await p.screenshot({path:'s3.png'});
// real multi-touch: stick + shoot
const c = await p.context().newCDPSession(p); const T=(type,pts)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
await T('touchStart',[{x:120,y:300,id:1}]); await T('touchMove',[{x:165,y:300,id:1}]); await T('touchStart',[{x:165,y:300,id:1},{x:850,y:300,id:2}]);
console.log('input',JSON.stringify(await p.evaluate('__c5.input()'))); await T('touchEnd',[{x:165,y:300,id:1}]); console.log('after lift',JSON.stringify(await p.evaluate('__c5.input()'))); await T('touchEnd',[]); console.log('rest',JSON.stringify(await p.evaluate('__c5.input()')));
await p.evaluate(()=>{ const M=__c5.M; M.phase='play'; const q=M.P[4]; q.x=14;q.z=2;q.px=14;q.pz=2; M.b.x=14.6;M.b.z=2; M.gain(q); M.shoot(q,.6,-.8,0); }); await adv(p,24); await p.screenshot({path:'s4.png'});
await p.evaluate(()=>{ const M=__c5.M; M.phase='play'; M.P[5].z=-2; M.P[5].cd=9; const q=M.P[4]; q.x=15;q.z=1;q.cd=0; M.b.x=15.6;M.b.z=1;M.b.y=.13; M.gain(q); M.shoot(q,.6,.9,0); }); await adv(p,75); console.log('score',await p.evaluate('__c5.M.score+" "+__c5.M.phase')); await p.screenshot({path:'s5.png'}); await adv(p,260); console.log('restart',await p.evaluate('__c5.M.phase+" owner team "+__c5.M.owner?.team'));
await p.evaluate(()=>{__c5.stop=false}); await p.waitForTimeout(2500); console.log('live time',await p.evaluate('__c5.M.time')); await p.tap('#pause'); console.log(await p.evaluate('__c5.state')); await p.tap('#quit'); console.log(await p.evaluate('__c5.state'));
await br.close(); srv.close();