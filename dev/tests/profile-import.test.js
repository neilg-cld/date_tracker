const {createCanvas}=require('canvas');
const {boot,check,done}=require('./harness');
// ---------- a synthetic profile screenshot, real pixels ----------
let seed=11;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff};
function photo(g,x,y,w,h,hue,face=true){g.save();g.beginPath();const r=14;g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath();g.clip();
  const gr=g.createLinearGradient(x,y,x,y+h);gr.addColorStop(0,`hsl(${hue},45%,62%)`);gr.addColorStop(1,`hsl(${(hue+60)%360},35%,28%)`);g.fillStyle=gr;g.fillRect(x,y,w,h);
  for(let i=0;i<50;i++){g.fillStyle=`hsl(${Math.floor(rnd()*360)},40%,${30+rnd()*40}%)`;g.beginPath();g.arc(x+rnd()*w,y+rnd()*h,3+rnd()*w*0.06,0,7);g.fill()}
  if(face){g.fillStyle='#e0b496';g.beginPath();g.ellipse(x+w/2,y+h*0.3,w*0.1,h*0.08,0,0,7);g.fill();g.fillStyle='#6b2737';g.fillRect(x+w*0.38,y+h*0.39,w*0.24,h*0.55)}
  g.restore()}
function text(g,x,y,w,lines){g.fillStyle='#333';for(let i=0;i<lines;i++){let cx=x;while(cx<x+w){const lw=12+rnd()*50;g.fillRect(cx,y+i*30,lw,14);cx+=lw+10}}}
const W=1080,H=3000;
function makeProfile(hueShift=0){const cv=createCanvas(W,H),g=cv.getContext('2d');g.fillStyle='#ffffff';g.fillRect(0,0,W,H);
  text(g,48,60,500,2);
  const truth={A:[48,160,984,1240],B:[48,1600,480,640],C:[552,1600,480,640],D:[48,2320,984,560]};
  photo(g,...truth.A,20+hueShift);text(g,48,1440,900,3);photo(g,...truth.B,200+hueShift);photo(g,...truth.C,120+hueShift);
  text(g,48,2260-0,600,1);photo(g,...truth.D,90+hueShift,false);text(g,48,2920,700,1);
  return {buf:cv.toBuffer('image/png'),truth};}
// ---------- the mocked Anthropic API ----------
function mkApi(truth,{verify='ok',appName='Hinge',appEvidence='"Most Compatible" banner'}={}){
  const calls={extract:0,scan:0,verify:0,coach:0,coachPrompts:[]};let plans=null;
  const reply=(obj,status=200)=>({ok:status===200,status,json:async()=>status===200?{content:[{type:'text',text:JSON.stringify(obj)}],stop_reason:'end_turn'}:obj});
  async function fetch(w,url,init){
    const body=JSON.parse(init.body);const blocks=body.messages[0].content;const prompt=blocks[blocks.length-1].text||'';
    if(/PANELS of ONE tall scrolling screenshot of a dating app profile/.test(prompt)){
      calls.extract++;const nums=blocks.filter(b=>b.type==='text').map(b=>(b.text.match(/^Panel (\d+) of/)||[])[1]).filter(Boolean).map(Number);
      const first=calls.extract===1;
      return reply({panelsRead:nums,name:'Sinead',age:'41',location:'Dublin',hometown:'Dublin',jobTitle:'Architect',bio:'Hiking, sea swims and good coffee.',app:appName,appEvidence:appName?appEvidence:null,sheLikedFirst:first,likeComment:first?'Love the hiking photo':null,
        prompts:[{question:"I'm looking for",answer:first?"someone kind and fun":"someone kind"}],interests:first?['Hiking','Sea swimming']:['hiking'] });
    }
    if(/Your ONLY job is to locate every PHOTOGRAPH OF THE PERSON/.test(prompt)){
      const chunkStart=calls.scan*2;calls.scan++;const imgs=blocks.filter(b=>b.type==='image').length;
      const photos=[];
      for(let k=0;k<imgs;k++){const pl=plans[chunkStart+k];if(!pl)continue;const sy=pl.sy,sh=pl.sh;
        for(const [key,t] of Object.entries(truth)){const top=Math.max(t[1],sy),bot=Math.min(t[1]+t[3],sy+sh);if(bot-top<20)continue;
          // sloppy but honest
          // tight on every side: 5% in from the left, 3% short of the right, 4% in at top, 6% short at the bottom
          const x=(t[0]+t[2]*0.05)/W,wd=(t[2]*0.92)/W;const tIn=t[1]>=sy?t[3]*0.04:0,bIn=(t[1]+t[3]<=sy+sh)?t[3]*0.06:0;
          const ly=(top-sy+tIn)/sh,lh=(bot-top-tIn-bIn)/sh;
          photos.push({slice:k+1,x,y:ly,width:wd,height:Math.min(1-ly,lh),subject:key==='D'?'other':'her',shot:key==='A'?'upper body':'full length',quality:'clear',cutAtEdge:false,faceVisible:key!=='D',description:'photo '+key});}}
      return reply({photos});
    }
    if(/Each image above is ONE photo cropped from a dating profile/.test(prompt)){
      calls.verify++;
      if(verify==='fail')return reply({error:{type:'overloaded_error',message:'Overloaded'}},529);
      if(verify==='credit')return reply({error:{type:'invalid_request_error',message:'Your credit balance is too low'}},400);
      const {Image}=require('canvas');const out=[];let n=0;
      for(const b of blocks){if(b.type!=='image')continue;n++;const im=new Image();im.src=Buffer.from(b.source.data,'base64');const ar=im.width/im.height;
        const landscape=ar>1.3;out.push({n,faceVisible:!landscape,faceBox:landscape?null:{x:0.4,y:0.22,width:0.2,height:0.16},people:landscape?0:1,shot:landscape?'other':(ar>0.77?'upper body':'full body'),isPhotograph:true,cutOff:[]});}
      return reply({photos:out});
    }
    if(/You are this man's dating coach/.test(prompt)){calls.coach++;calls.coachPrompts.push(prompt);
      return reply({interestLevel:55,vibe:'Too early to call',status:'Opening read.',recommendation:'Send a short opener about the hiking.',nextSteps:[{step:'Ask about her favourite hike',why:'She led with it.'}],flags:[],coachViews:[],dateNotes:[]});}
    if(/say what it is/.test(prompt))return reply({kind:'profile',name:'Sinead',app:appName});
    return reply({error:{message:'unexpected prompt'}},400);
  }
  return {fetch,calls,setPlans:p=>plans=p};
}
async function openImport(u,buf){
  // the app's own slicer decides the panels; the mock reads coordinates against them
  const im=new u.w.Image();im.src='data:image/png;base64,'+buf.toString('base64');await u.until(()=>im.complete&&im.naturalWidth);
  u.api.setPlans(u.w.sliceProfileImageToPanels(im));
  await u.click(u.byText('button',/^\s*Profile\s*$/));
  const input=await u.until(()=>u.doc.querySelector('input[type=file][accept="image/*"]'));
  const f=new u.w.File([buf],'profile.png',{type:'image/png'});f.__dataUrl='data:image/png;base64,'+buf.toString('base64');
  u.setFiles(input,[f]);
}
const pressed=(u,re)=>!!u.byText('[data-origin-fields] button[aria-pressed="true"]',re);
(async()=>{
  const {buf,truth}=makeProfile();
  // ===== 1. brand-new profile =====
  console.log('new profile');
  let api=mkApi(truth);let u=boot([],{apiKey:'sk-test',fetch:api.fetch,resources:'usable'});u.api=api;await u.wait(400);
  await openImport(u,buf);
  await u.until(()=>/Add as new match/.test(u.root().textContent),60000);
  const name=u.doc.querySelector('input[value="Sinead"]');
  check(!!name,'name prefilled from the profile');
  check(/41 · Dublin · Architect/.test(u.root().textContent),'key facts shown under the name');
  check(pressed(u,/^Dating app$/)&&pressed(u,/^Hinge/),'Dating app → Hinge pre-selected');
  check(!!u.byText('[data-origin-fields] button',/Hinge\s*on screen/),'Hinge marked as on screen (proved by the screenshot)');
  check(pressed(u,/^She did$/),'she liked first detected');
  check(!!u.doc.querySelector('input[value="Love the hiking photo"]'),'her like comment captured');
  check(pressed(u,/^Today$/),'match date defaults to today');
  check(/Photos \(3\)/.test(u.root().textContent),'three photos with faces kept');
  check(/1 left out — no face visible/.test(u.root().textContent),'landscape view with no face left out');
  check(/Profile details \(\d+ found\)/.test(u.root().textContent)&&!/Bio \(extracted/.test(u.root().textContent),'details collapsed by default');
  check(!/Stage/.test([...u.root().querySelectorAll('label')].map(l=>l.textContent).join('|')),'no stage picker');
  // The two attraction ratings are required before anything is saved.
  check(!!u.doc.querySelector('[data-first-impressions]')&&/Required/.test(u.doc.querySelector('[data-first-impressions]').textContent),'first impressions asked for, marked required');
  await u.click(u.byText('button',/Add as new match/));await u.wait(300);
  check(u.stored().length===0&&/Rate both kinds of attraction/.test(u.root().textContent),'no ratings: not saved, and told why');
  await u.click(u.doc.querySelector('[data-rating=physical] button[aria-label="4 stars"]'));
  await u.click(u.byText('button',/Add as new match/));await u.wait(300);
  check(u.stored().length===0&&/Rate profile attraction/.test(u.root().textContent),'one rating only: still not saved');
  await u.click(u.doc.querySelector('[data-rating=profile] button[aria-label="3 stars"]'));
  check(/Your starting interest: 60%/.test(u.root().textContent),'starting interest shown from the ratings (4 and 3 → 60%)');
  await u.click(u.byText('button',/Add as new match/));await u.wait(400);
  let s=u.stored()[0];
  check(s&&s.stage==='New match','saved as New match');
  check(s.myRead.attractionPhysical===4&&s.myRead.attractionProfile===3&&s.myRead.interest===60&&s.myRead.interestSource==='seeded'&&s.myRead.intention==='','ratings saved, interest seeded at 60%, what he wants left to the default');
  await u.until(()=>u.stored()[0].coachRead,20000);
  s=u.stored()[0];
  check(api.calls.coach===1&&s.coachRead.interestLevel===55,'the coaches\' first read ran on saving, once');
  check(/First impressions — physical attraction: 4\/5; profile attraction: 3\/5/.test(api.calls.coachPrompts[0]),'the first read is given both ratings');
  check(/THIS IS THE OPENING READ/.test(api.calls.coachPrompts[0])&&/starting point worked out from your attraction ratings/.test(api.calls.coachPrompts[0]),'and told it is the opening read, with the seeded interest flagged');
  check(!!s.coachRead.inputsKey,'the read records what it was given');
  check(s.stageHistory.length===1&&s.stageHistory[0].stage==='New match','stage history starts at New match');
  check(s.origin.how==='app'&&s.origin.app==='Hinge'&&s.origin.firstMove==='her'&&s.origin.opener==='Love the hiking photo'&&s.origin.source==='profile','origin recorded: Hinge, she liked first, her comment, from a profile import');
  check(s.meetingChannel==='Hinge','channel derived from origin');
  check(s.photos.length===3&&!s.photos.some(p=>p.noFace),'3 photos saved, none without a face');
  check(s.profile.prompts.length===1&&s.profile.prompts[0].answer==='someone kind and fun','prompt cut at a panel seam merged, full answer kept');
  check(s.profile.interests.length===2,'interests deduped across panels ("Hiking" / "hiking")');
  check(!s.profile.hometown&&s.profile.location==='Dublin','same place in hometown and location kept once');
  const dims=s.photos.map(p=>p.width+'x'+p.height).sort();
  const want=[truth.A,truth.B,truth.C].map(t=>t[2]+'x'+t[3]).sort();
  const close=s.photos.every(p=>[truth.A,truth.B,truth.C].some(t=>Math.abs(p.width-t[2])<=t[2]*0.02&&Math.abs(p.height-t[3])<=t[3]*0.02));
  check(close,'crops match the true photo sizes within 2% despite sloppy boxes ('+dims.join(', ')+' vs '+want.join(', ')+')');
  check(s.photos.some(p=>p.height>p.width*1.2)&&!s.photos.every(p=>Math.abs(p.width-p.height)<10),'portrait crops stay portrait, not squared');
  check(s.photos.every(p=>p.faceBox),'face position stored for framing tiles');
  check(/Matched on Hinge, \d{1,2} \w{3} \d{4} · she liked you first/.test(u.root().textContent),'person page says how it started');
  check(!u.errs.length,'no runtime errors '+JSON.stringify(u.errs.slice(0,2)));

  // ===== 2. same profile again → recognised by photos =====
  console.log('re-import');
  const saved=u.stored();api=mkApi(truth);u=boot(saved,{apiKey:'sk-test',fetch:api.fetch,resources:'usable'});u.api=api;await u.wait(400);
  await openImport(u,buf);
  await u.until(()=>/Add as new match|Add to/.test(u.root().textContent),60000);
  check(/Same photos? as Sinead/.test(u.root().textContent),'re-import recognised by its photos');
  check(!!u.byText('button',/^\s*Add to Sinead/),'set to update her, not create a second Sinead');

  // ===== 3. a different woman with the same name → new person =====
  console.log('same name, different photos');
  const other=makeProfile(150);
  const other0=JSON.parse(JSON.stringify(saved));
  api=mkApi(other.truth);u=boot(other0,{apiKey:'sk-test',fetch:api.fetch,resources:'usable'});u.api=api;await u.wait(400);
  await openImport(u,other.buf);
  await u.until(()=>/Add as new match|Add to/.test(u.root().textContent),60000);
  check(/none of her photos match/.test(u.root().textContent)&&!!u.byText('button',/Add as new match/),'same name but different photos → treated as someone new, with a note');

  // ===== 4. face check fails → nothing dropped =====
  console.log('face check failure');
  api=mkApi(truth,{verify:'fail'});u=boot([],{apiKey:'sk-test',fetch:api.fetch,resources:'usable'});u.api=api;await u.wait(400);
  await openImport(u,buf);
  await u.until(()=>/Add as new match/.test(u.root().textContent),90000);
  check(/Photos \(4\)/.test(u.root().textContent)&&/face check couldn't run/.test(u.root().textContent),'face check down: all 4 photos shown, with a note');
  check(api.calls.verify===1,'a failed face check is not blindly repeated ('+api.calls.verify+' call)');

  // ===== 5. out of credit during the face check → clear error, not a silent pass =====
  console.log('out of credit');
  api=mkApi(truth,{verify:'credit'});u=boot([],{apiKey:'sk-test',fetch:api.fetch,resources:'usable'});u.api=api;await u.wait(400);
  await openImport(u,buf);
  await u.until(()=>/out of credit|Add as new match/.test(u.root().textContent),60000);
  check(/out of credit/.test(u.root().textContent),'billing error surfaces as the credit message');
  check(api.calls.verify===1,'billing error not retried');

  // ===== 6. manual Add =====
  console.log('manual add');
  u=boot([{id:'p1',name:'Orla',stage:'Dating',phone:'+353 87 123 4567',dates:[]}]);await u.wait(400);
  await u.click(u.byText('button',/^\s*Add\s*$/));
  check(!u.doc.querySelector('select option[value="Relationship"]'),'no stage picker on a new person');
  check(/starts as a New match/.test(u.root().textContent),'says she starts as New match');
  u.type(u.doc.querySelector('input[autocomplete="off"]'),'Ciara');
  await u.click(u.byText('[data-origin-fields] button',/^Met in person$/));
  u.type(await u.until(()=>u.doc.querySelector('input[placeholder^="Where?"]')),'Kaph, Drury St');
  await u.click(u.byText('[data-origin-fields] button',/^I did$/));
  await u.click(u.byText('[data-origin-fields] button',/^Yesterday$/));
  await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(300);
  check(!u.stored().find(p=>p.name==='Ciara'),'manual add without ratings is not saved');
  await u.click(u.doc.querySelector('[data-rating=physical] button[aria-label="5 stars"]'));
  await u.click(u.doc.querySelector('[data-rating=profile] button[aria-label="5 stars"]'));
  check(/How she came across/.test(u.doc.querySelector('[data-first-impressions]').textContent),'met in person: profile rating is about how she came across');
  await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(300);
  s=u.stored().find(p=>p.name==='Ciara');
  check(s&&s.myRead.interest===90&&s.myRead.attractionPhysical===5,'5 and 5 seeds 90%');
  check(/Add your Anthropic API key in Settings to get the coaches' first read/.test(u.root().textContent),'no API key: saved, and told why there is no first read');
  check(!!u.doc.querySelector('[data-next-up]'),'her page opens after adding her');
  check(s&&s.stage==='New match'&&s.origin.how==='in person'&&s.origin.where==='Kaph, Drury St'&&s.origin.firstMove==='me'&&s.origin.source==='manual','manual add: New match, met in person at Kaph, I moved first');
  check(s.meetingChannel==='In person'&&s.dateMet===(()=>{const d=new Date();d.setDate(d.getDate()-1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})(),'channel and date recorded');
  // duplicate phone blocked
  await u.click(u.byText('button',/All people/));await u.wait(200);
  await u.click(u.byText('button',/^\s*Add\s*$/));
  u.type(u.doc.querySelector('input[autocomplete="off"]'),'O');
  await u.click(u.doc.querySelector('[data-rating=physical] button[aria-label="2 stars"]'));
  await u.click(u.doc.querySelector('[data-rating=profile] button[aria-label="2 stars"]'));
  u.type(u.doc.querySelector('input[type=tel]'),'087 123 4567');
  await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(300);
  check(u.stored().length===2&&/already saved for Orla/.test(u.root().textContent),'same phone number as Orla → blocked with a clear message');
  check(!u.errs.length,'no runtime errors '+JSON.stringify(u.errs.slice(0,2)));

  // ===== 7. records from older versions =====
  console.log('older records');
  check(JSON.stringify(u.w.inferOrigin('hinge'))===JSON.stringify({...u.w.emptyOrigin(),how:'app',app:'Hinge'}),'old "hinge" channel read back as Hinge');
  check(u.w.inferOrigin('Other').how==='other'&&u.w.inferOrigin('Through friends').how==='introduced'&&u.w.inferOrigin('').how==='','old Other / Through friends / blank channels read correctly ("Other" is not an app)');
  check(u.w.findPersonMatch([{name:'Orla',phone:'+353871234567'}],{name:'X',phones:['0871234567']}).kind==='phone','phone match ignores formatting and country code');

  // ===== 8. the usual app, and no guessing which app =====
  console.log('usual app');
  api=mkApi(truth,{appEvidence:null});u=boot([],{apiKey:'sk-test',fetch:api.fetch,resources:'usable'});u.api=api;await u.wait(400);
  await openImport(u,buf);
  await u.until(()=>/Add as new match/.test(u.root().textContent),60000);
  check(!pressed(u,/^Hinge/)&&!u.byText('[data-origin-fields] button',/on screen/),'the model says Hinge without proof: ignored, nothing marked "on screen"');
  check(pressed(u,/^Dating app$/)&&!!u.byText('[data-origin-fields] button[aria-pressed="true"]',/^Bumble\s*usual$/),'your usual app (Bumble) filled in instead, marked "usual"');
  check(JSON.parse(u.w.localStorage.getItem('rt:prefs')||'null')===null,'Bumble is the usual app before anything is set');
  u.w.localStorage.setItem('rt:prefs',JSON.stringify({objective:'longterm',objectiveNote:'',updatedAt:'2026-12-05T00:00:00Z'}));
  check(u.w.eval('Prefs').get().usualApp==='Bumble'&&u.w.eval('Prefs').get().objective==='longterm','settings saved by 4.0 (no usual app yet): Bumble, and what you want is kept');
  u.w.localStorage.removeItem('rt:prefs');
  await u.click(u.byText('button',/^\s*Cancel\s*$/));await u.wait(150);
  await u.click(u.byText('button',/^\s*Add\s*$/));await u.wait(150);
  check(pressed(u,/^Dating app$/)&&pressed(u,/^Bumble/),'adding by hand: Bumble filled in too');
  await u.click(u.byText('button',/^\s*Cancel\s*$/));await u.wait(150);
  await u.click(u.doc.querySelector('[aria-label="Settings"]'));
  await u.until(()=>u.doc.querySelector('[data-usual-app]'));
  check(!!u.byText('[data-usual-app] button[aria-pressed="true"]',/^Bumble$/),'Settings shows Bumble as the usual app');
  await u.click(u.byText('[data-usual-app] button',/^Tinder$/));
  check(JSON.parse(u.w.localStorage.getItem('rt:prefs')).usualApp==='Tinder','changed in Settings, saved with the synced settings');
  await u.click(u.byText('[data-usual-app] button',/^None$/));
  const h=u.byText('h3',/Settings/);await u.click(h.parentElement.querySelector('button'));await u.wait(150);
  await u.click(u.byText('button',/^\s*Add\s*$/));await u.wait(150);
  check(!pressed(u,/^Dating app$/),'usual app set to None: nothing assumed');
  check(!u.errs.length,'no runtime errors '+JSON.stringify(u.errs.slice(0,2)));
  done();
})().catch(e=>{console.error(e);process.exit(1)});
