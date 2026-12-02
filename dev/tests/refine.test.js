// Real pixels: node-canvas, seeded structured textures (not per-pixel noise, not flat fills).
const {createCanvas,Image}=require('canvas');const fs=require('fs');const vm=require('vm');
const {check,done}=require('./harness');
// Pull the real functions out of the built app source.
const src=fs.readFileSync('app.jsx','utf8');
const html=fs.readFileSync('app.html','utf8');const O='<script type="text/babel">';const jsx=html.slice(html.indexOf(O)+O.length,html.indexOf('</script>',html.indexOf(O)));
const pick=(name)=>{const i=jsx.indexOf('function '+name+'(');let d=0,j=jsx.indexOf('{',i);for(let k=j;k<jsx.length;k++){if(jsx[k]==='{')d++;else if(jsx[k]==='}'){d--;if(!d)return jsx.slice(i,k+1)}}};
const consts=jsx.split('\n').filter(l=>/^const REFINE_/.test(l)).join('\n');
const ctx={document:{createElement:()=>createCanvas(1,1)},Math,Map,Uint8Array,Array,Number};
vm.createContext(ctx);
vm.runInContext(consts+'\n'+['clamp01','estimateBackground','runAround','refinePhotoBox'].map(pick).join('\n')+'\nthis.refinePhotoBox=refinePhotoBox;',ctx);
let seed=7;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff};
function photo(g,x,y,w,h,opts={}){ // structured texture: gradient sky, blobs, a figure
  g.save();g.beginPath();const r=opts.radius??12;g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();g.clip();
  const gr=g.createLinearGradient(x,y,x,y+h);gr.addColorStop(0,opts.sky||'#7fa8d8');gr.addColorStop(0.55,'#c9b89a');gr.addColorStop(1,'#4d5b3a');g.fillStyle=gr;g.fillRect(x,y,w,h);
  for(let i=0;i<40;i++){g.fillStyle=`hsl(${Math.floor(rnd()*360)},${30+rnd()*40}%,${25+rnd()*45}%)`;g.beginPath();g.arc(x+rnd()*w,y+h*0.4+rnd()*h*0.6,4+rnd()*w*0.08,0,7);g.fill();}
  g.fillStyle='#3b2a20';g.beginPath();g.ellipse(x+w/2,y+h*0.3,w*0.09,h*0.07,0,0,7);g.fill(); // head
  g.fillStyle='#8a2f3c';g.fillRect(x+w*0.4,y+h*0.37,w*0.2,h*0.5); // body
  g.restore();
}
function text(g,x,y,w){g.fillStyle='#222';for(let i=0;i<3;i++){let cx=x;while(cx<x+w){const lw=10+rnd()*40;g.fillRect(cx,y+i*22,lw,12);cx+=lw+8}}}
function load(cv){const im=new Image();im.src=cv.toBuffer('image/png');im.naturalWidth=im.width;im.naturalHeight=im.height;return im}
function jpeg(cv){const im=new Image();im.src=cv.toBuffer('image/jpeg',{quality:0.7});im.naturalWidth=im.width;im.naturalHeight=im.height;return im}
const W=1080;
function err(r,t,cvW,cvH){return Math.max(Math.abs(r.x*cvW-t[0]),Math.abs(r.y*cvH-t[1]),Math.abs((r.x+r.width)*cvW-t[0]-t[2]),Math.abs((r.y+r.height)*cvH-t[1]-t[3]))}
const fr=(t,cvW,cvH,d)=>({x:(t[0]+d[0])/cvW,y:(t[1]+d[1])/cvH,width:(t[2]+d[2]-d[0])/cvW,height:(t[3]+d[3]-d[1])/cvH});

// 1. Portrait photo on white page, caption below; model box tight on top/left, loose right/bottom
{const H=2400,cv=createCanvas(W,H),g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,W,H);
 const t=[48,200,984,1300];photo(g,...t);text(g,60,1540,900);
 const im=load(cv);const r=ctx.refinePhotoBox(im,fr(t,W,H,[40,50,30,40]));
 check(err(r,t,W,H)<=6,'portrait on white: tight/loose box snaps to true edges (max err '+err(r,t,W,H).toFixed(1)+'px)');}
// 2. Landscape photo (not square), dark mode page
{const H=1800,cv=createCanvas(W,H),g=cv.getContext('2d');g.fillStyle='#121212';g.fillRect(0,0,W,H);
 const t=[40,400,1000,560];photo(g,...t);text(g,60,1000,800);
 const im=load(cv);const r=ctx.refinePhotoBox(im,fr(t,W,H,[-30,-25,-35,-20]));
 check(err(r,t,W,H)<=6,'landscape on dark page: loose box shrinks to the photo (max err '+err(r,t,W,H).toFixed(1)+'px)');
 check(r.width*W/(r.height*H)>1.6,'landscape keeps its landscape shape');}
// 3. Row of three portrait thumbnails with 12px gaps; box for middle one strays into both neighbours
{const H=1400,cv=createCanvas(W,H),g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,W,H);
 const tw=344,th=460;const ts=[[24,300,tw,th],[24+tw+12,300,tw,th],[24+2*(tw+12),300,tw,th]];ts.forEach(t=>photo(g,...t,{radius:8}));
 const im=jpeg(cv);const r=ctx.refinePhotoBox(im,fr(ts[1],W,H,[-30,-10,30,10]));
 check(err(r,ts[1],W,H)<=6,'thumbnail grid (JPEG): loose box stops at the gaps, neighbours excluded (max err '+err(r,ts[1],W,H).toFixed(1)+'px)');}
// 4. Full-bleed photo touching both screen edges: nothing to snap to sideways, must not shrink
{const H=2000,cv=createCanvas(W,H),g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,W,H);
 const t=[0,100,1080,1400];photo(g,...t,{radius:0});text(g,40,1560,900);
 const im=load(cv);const r=ctx.refinePhotoBox(im,fr(t,W,H,[10,20,-10,-60]));
 check(r.x<=0.002&&r.x+r.width>=0.998,'full-bleed: stays full width');
 check(Math.abs((r.y+r.height)*H-1500)<=6,'full-bleed: tight bottom edge grows to the real end (err '+Math.abs((r.y+r.height)*H-1500).toFixed(1)+'px)');}
// 5. Bright near-white sky at the top of a photo on a white page: may trim, but never more than the cap
{const H=2000,cv=createCanvas(W,H),g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,W,H);
 const t=[60,200,960,1200];photo(g,...t,{sky:'#fdfdfd'});
 const im=load(cv);const r=ctx.refinePhotoBox(im,fr(t,W,H,[0,0,0,0]));
 const topMove=r.y*H-200;
 check(topMove<=1200*0.15+2,'washed-out sky: top trimmed at most 15% ('+topMove.toFixed(0)+'px)');
 check(Math.abs((r.y+r.height)*H-1400)<=6&&Math.abs(r.x*W-60)<=6,'washed-out sky: other edges unaffected');}
// 6. Busy surroundings (photo inside another photo): returns the model box unchanged
{const H=1600,cv=createCanvas(W,H),g=cv.getContext('2d');photo(g,0,0,W,H,{radius:0});
 const b={x:0.3,y:0.3,width:0.3,height:0.3};const r=ctx.refinePhotoBox(load(cv),b);
 check(r.x===0.3&&r.width===0.3,'no clear page colour: box left as the model drew it');}
// 7. Tiny or degenerate box: unchanged, no throw
{const cv=createCanvas(400,400),g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,400,400);
 const b={x:0.1,y:0.1,width:0.01,height:0.01};check(ctx.refinePhotoBox(load(cv),b)===b,'degenerate box: returned untouched');}
// 8. Caption text starting 4px under the photo (no real gap): text is not photo
{const H=2000,cv=createCanvas(W,H),g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,W,H);
 const t=[60,200,960,1000];photo(g,...t,{radius:0});g.fillStyle='#222';for(let cx=60;cx<1000;cx+=34)g.fillRect(cx,1200,9,13); // sparse glyphs, touching
 const im=load(cv);const r=ctx.refinePhotoBox(im,fr(t,W,H,[0,0,0,60]));
 const e=Math.abs((r.y+r.height)*H-1200);
 check(e<=6,'caption butting against the photo is not swallowed into it (bottom err '+e.toFixed(1)+'px)');}
// 9. Top 30% of the photo is pure page-white (overexposed): trim is capped at 15%
{const H=2000,cv=createCanvas(W,H),g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,W,H);
 const t=[60,200,960,1200];photo(g,...t);g.fillStyle='#fff';g.fillRect(60,200,960,360);
 const im=load(cv);const r=ctx.refinePhotoBox(im,fr(t,W,H,[0,0,0,0]));
 const topMove=r.y*H-200;
 check(topMove<=1200*0.15+2&&topMove>=1200*0.15-4,'overexposed top: trimmed exactly to the 15% cap, no further ('+topMove.toFixed(0)+'px)');}
// 10. Pale grey band (not page white) along the top of the photo is photo, not page
{const H=2000,cv=createCanvas(W,H),g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,W,H);
 const t=[60,200,960,1200];photo(g,...t,{radius:0});g.fillStyle='#e6e6e6';g.fillRect(60,200,960,120);
 const r=ctx.refinePhotoBox(load(cv),fr(t,W,H,[0,0,0,0]));
 check(Math.abs(r.y*H-200)<=4,'pale grey photo edge kept, not mistaken for white page (top err '+Math.abs(r.y*H-200).toFixed(1)+'px)');}
// 11. Bumble-style: light-grey page, white header above, a white card overlapping the photo's bottom
{const H=2000,cv=createCanvas(W,H),g=cv.getContext('2d');g.fillStyle='#f2f2f2';g.fillRect(0,0,W,H);
 g.fillStyle='#ffffff';g.fillRect(0,0,W,180);g.fillStyle='#222';g.fillRect(50,60,300,70); // header + logo
 const t=[25,190,1030,1580];photo(g,...t,{radius:30});
 g.fillStyle='#ffffff';g.fillRect(60,1500,960,260);g.fillStyle='#eeeeee';g.fillRect(100,1600,600,90); // overlay card + pill
 const r=ctx.refinePhotoBox(load(cv),fr([25,190,1030,1500-190],W,H,[40,60,-40,150]));
 const top=Math.abs(r.y*H-190),bot=Math.abs((r.y+r.height)*H-1500);
 check(top<=6,'white header above a photo on a grey page is not taken as photo (top err '+top.toFixed(1)+'px)');
 check(bot<=6,'white card overlapping the photo bottom is excluded (bottom err '+bot.toFixed(1)+'px)');}
// 12. A neighbouring photo in the frame is never adopted as "background"
{const H=1400,cv=createCanvas(W,H),g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,W,H);
 const a=[24,300,500,600],b=[540,300,500,600];photo(g,...a,{radius:0});g.fillStyle='#1a3a8a';g.fillRect(...b);photo(g,b[0],b[1]+200,b[2],400,{radius:0});
 const r=ctx.refinePhotoBox(load(cv),fr(a,W,H,[0,0,0,0]));
 check(Math.abs((r.x+r.width)*W-524)<=6&&Math.abs(r.x*W-24)<=6,'coloured neighbour photo in the search area does not distort the edges');}
done();
