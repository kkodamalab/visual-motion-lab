export const mean=a=>a.reduce((s,v)=>s+v,0)/a.length
export const rms=a=>Math.sqrt(mean(a.map(x=>x*x)))
export const sd=a=>{const m=mean(a);return rms(a.map(x=>x-m))}
export function shuffle(list,rand){
let a=list.slice()
for(let i=a.length-1;i>0;i--){let j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
return a}
export function sample(rows,keys,gap=.2){
let i=0
return t=>{
while(i+1<rows.length&&rows[i+1].t<=t)i++
const a=rows[i],b=rows[i+1],exact=a&&Math.abs(a.t-t)<1e-7
if(!a||t<a.t||(!exact&&(!b||b.t-a.t>gap)))return {}
let out={interpolated:!exact}
for(const k of keys)out[k]=Number.isFinite(a[k])&&(exact||Number.isFinite(b[k]))?exact?a[k]:a[k]+(b[k]-a[k])*(t-a.t)/(b.t-a.t):null
return out}}
export function sync(trial,rate=30,from=0){
const {frames,poses,c}=trial
const body=sample(poses,['head','hip','shoulder','trunk','bodyAngle','trunkAngle','hipFoot','headFoot','confidence','cameraFPS','poseFPS','rtt','offset','jitter','loss','rawTarget'])
const stim=sample(frames,['x','velocity','angle','displacement'])
let rows=[]
for(let i=Math.max(0,Math.floor(from*rate));i/rate<frames.at(-1)?.t;i++){
let t=i/rate,p=body(t),s=stim(t)
rows.push({participant_id:c.id,session_id:c.session,trial_id:c.trial,condition:c.condition,source:c.source,hz:c.hz,t,timestamp_ms:trial.start+t*1000,...s,...p,y:p[c.target]??null,pose_valid:Number.isFinite(p[c.target]),quality:p.rtt>100||p.jitter>25?'clock':!Number.isFinite(p[c.target])?'missing':'ok'})}
return rows}
export function correlation(x,y,fs,limit){
let curve=[]
for(let j=-Math.floor(fs*limit);j<=Math.floor(fs*limit);j++){
let sx=0,sy=0,xx=0,yy=0,xy=0,n=0
for(let i=Math.max(0,-j);i<Math.min(x.length,y.length-j);i++){
let a=x[i],b=y[i+j];if(!Number.isFinite(a)||!Number.isFinite(b))continue
sx+=a;sy+=b;xx+=a*a;yy+=b*b;xy+=a*b;n++}
const d=Math.sqrt(Math.max(0,n*xx-sx*sx)*Math.max(0,n*yy-sy*sy))
if(n>=Math.max(4,.4*x.length)&&d>1e-10)curve.push({lag:j/fs,r:(n*xy-sx*sy)/d,n})}
const sorted=curve.slice().sort((a,b)=>b.r-a.r),best=sorted[0]
return {curve,peak:best?.r,lag:best?.lag,n:best?.n,absoluteSigned:sorted.sort((a,b)=>Math.abs(b.r)-Math.abs(a.r))[0]?.r,zero:curve.find(v=>v.lag===0)?.r}}
export function basic(rows,c){
const x=rows.map(r=>r[c.first||'x']),y=rows.map(r=>r[c.second||'y']),a=y.filter(Number.isFinite)
if(a.length<5)return {}
let dif=[]
y.forEach((v,i)=>{if(Number.isFinite(v)&&Number.isFinite(y[i-1]))dif.push(Math.abs(v-y[i-1])*30)})
return {mean:mean(a),SD:sd(a),RMS:rms(a),centeredRMS:sd(a),range:Math.max(...a)-Math.min(...a),maximum:Math.max(...a.map(Math.abs)),speed:mean(dif),...correlation(x,y,30,c.search||Math.min(2,.5/c.hz))}}
export function filter(a,cut,zero=false){
const alpha=1-Math.exp(-2*Math.PI*cut/30)
function pass(values){let prev=null;return values.map(v=>prev=!Number.isFinite(v)?null:prev==null?v:prev+alpha*(v-prev))}
const y=pass(a)
return zero?pass(y.reverse()).reverse():y}
