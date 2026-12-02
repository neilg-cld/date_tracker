// Gap snapping must work at any capture width, using real pixels.
const {createCanvas}=require('canvas');const {boot,check,done}=require('./harness');
(async()=>{const u=boot([],{resources:'usable'});await u.wait(400);const w=u.w;
 for(const W of [1080,215]){const k=W/1080,H=Math.round(5200*k),cv=createCanvas(W,H),g=cv.getContext('2d');g.fillStyle='#f2f2f2';g.fillRect(0,0,W,H);
  let seed=3;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff};
  const blocks=[];let y=Math.round(60*k);while(y<H-1000*k){const h=Math.round((500+rnd()*350)*k);blocks.push([y,y+h]);
   const gr=g.createLinearGradient(40*k,0,1040*k,0);gr.addColorStop(0,`hsl(${rnd()*360},45%,25%)`);gr.addColorStop(1,`hsl(${rnd()*360},45%,75%)`);g.fillStyle=gr;g.fillRect(40*k,y,1000*k,h);
   for(let i=0;i<120;i++){g.fillStyle=`hsl(${rnd()*360},40%,${30+rnd()*40}%)`;g.fillRect(40*k+rnd()*960*k,y+rnd()*(h-40*k),40*k,40*k)}y+=h+Math.round(45*k)}
  const img=new w.Image();img.src=cv.toDataURL();await u.until(()=>img.complete&&img.naturalWidth);
  const cuts=w.computeProfileCuts(img).slice(1,-1);
  if(process.env.DBG)console.log(W,'blocks',JSON.stringify(blocks),'cuts',cuts.map(Math.round),'ideal step',(H/(cuts.length+1)).toFixed(0));
  const inGap=cuts.filter(c=>!blocks.some(([a,b])=>c>a+2&&c<b-2)).length;
  check(inGap>=Math.ceil(cuts.length*0.75),W+'px wide: '+inGap+' of '+cuts.length+' cuts land in the gaps between blocks');}
 done();})().catch(e=>{console.error(e);process.exit(1)});
