import { casual } from './casual.mjs';
const { Match } = await import('../src/sim.js'); const N=+process.argv[2]||40, size=+process.argv[3]||5; let far=0;
for(const level of [0,1,2]){ let g=[0,0],s=0,w=[0,0,0]; for(let k=0;k<N;k++){ const m=new Match({level,size,seed:k*77+5}),b=casual(); let n=0; while(m.phase!=='over'&&n++<54000){m.step(1/60,b(m,n));for(const e of m.ev)far+=e.type==="far";m.ev.length=0;} if(m.phase!=='over')throw Error('stuck'); g[0]+=m.score[0];g[1]+=m.score[1];s+=m.stats[0].shots;w[m.score[0]>m.score[1]?0:m.score[0]<m.score[1]?2:1]++; }
 console.log(['Easy','Normal','Hard'][level],'goals',(g[0]/N).toFixed(1),'-',(g[1]/N).toFixed(1),'shots',(s/N).toFixed(1),'conversion',(g[0]/s*100).toFixed(0)+'%','W/D/L',w.join('/')); }
console.log('disallowed from too far out', far);
