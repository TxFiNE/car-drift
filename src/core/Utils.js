export const clamp=(v,a,b)=>v<a?a:v>b?b:v;
export const lerp=(a,b,t)=>a+(b-a)*t;
export const damp=(cur,target,k,dt)=>lerp(cur,target,1-Math.exp(-k*dt));
export const kmh=v=>v*3.6;
export const fmtTime=s=>{if(s==null||!isFinite(s))return'—';const m=Math.floor(s/60);return(m>0?m+':':'')+(s-m*60).toFixed(3).padStart(m>0?6:0,'0');};
export const rand=(a,b)=>a+Math.random()*(b-a);
export const $=id=>document.getElementById(id);
export function loadJSON(k,def){try{const v=localStorage.getItem(k);return v?{...def,...JSON.parse(v)}:{...def};}catch{return{...def};}}
export function saveJSON(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch{}}
export function polar(cx,cy,r,deg){const a=(deg-90)*Math.PI/180;return[cx+r*Math.cos(a),cy+r*Math.sin(a)];}
export function arcPath(cx,cy,r,a0,a1){const[x0,y0]=polar(cx,cy,r,a0),[x1,y1]=polar(cx,cy,r,a1);const large=(a1-a0)>180?1:0;return`M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`;}