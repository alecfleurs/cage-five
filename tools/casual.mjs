// A casual player: runs at goal, never picks a corner, imprecise power, passes under pressure
export const casual = () => { let hold=0, wait=0; return (m,n)=>{ const c=m.ctrl,o=m.owner,i={x:0,z:0,sprint:false,pass:false,shoot:false};
  if(o===c){ const d=Math.hypot((m.L ?? 23)-c.x,c.z); i.x=1; i.z=-c.z*.04; i.sprint=n%240<100; if(wait>0) wait--;
    if(hold>0){ hold--; i.shoot=hold>0; if(!hold) wait=40; } else if(d<12&&!wait){ hold=8+Math.floor(((n*7919)%100)/100*42); i.shoot=true; } else if(m.open(c.x,c.z,0)<1.5) i.pass=n%40<6; }
  else { hold=0; const dx=m.b.x-c.x-.6,dz=m.b.z-c.z,d=Math.hypot(dx,dz)||1; i.x=dx/d;i.z=dz/d;i.sprint=d>3; if(o&&o.team===1&&d<1.7) i.shoot=n%50<4; } return i; }; };
