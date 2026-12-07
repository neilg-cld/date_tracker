// v4: the essentials up front. Two attraction ratings are required for anyone
// added; what he wants comes from Settings (synced) unless set for her; the
// coaches read her as soon as she is saved, using both.
const {createCanvas}=require('canvas');
const {boot,check,done}=require('./harness');
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)};
const reply=o=>({ok:true,status:200,json:async()=>({content:[{type:'text',text:JSON.stringify(o)}],stop_reason:'end_turn'})});
const COACH_REPLY={interestLevel:50,vibe:'Too early to call',status:'Opening read.',recommendation:'Open with her hike.',nextSteps:[],flags:[],coachViews:[],dateNotes:[]};

function chatImage(){const W=1080,H=1400,cv=createCanvas(W,H),g=cv.getContext('2d');g.fillStyle='#ece5dd';g.fillRect(0,0,W,H);
  for(let y=120;y<H-120;y+=150){const mine=(y/150)%2>1;g.fillStyle=mine?'#dcf8c6':'#ffffff';g.fillRect(mine?600:40,y,440,100);g.fillStyle='#333';g.fillRect(mine?620:60,y+30,380,16)}
  return cv.toBuffer('image/png')}

function api(){
  const calls={coach:[],order:[]};
  const fetch=async(w,url,init)=>{const blocks=JSON.parse(init.body).messages[0].content;const prompt=blocks.filter(b=>b.type==='text').map(b=>b.text).join('\n');
    const panels=blocks.filter(b=>b.type==='text').map(b=>(b.text.match(/Panel (\d+)/)||[])[1]).filter(Boolean).map(Number);
    if(/You are this man's dating coach/.test(prompt)){calls.coach.push(prompt);calls.order.push('coach');return reply(COACH_REPLY);}
    if(/You are condensing his private record/.test(prompt)){const ds=[...prompt.matchAll(/^DAY (\d{4}-\d{2}-\d{2}):/gm)].map(m=>m[1]);return reply({days:ds.map(d=>({date:d,summary:'They talked about her week.',remember:[],followUp:null}))});}
    if(/Your ONLY job is to find dates/.test(prompt))return reply({markers:[],yearEvidence:null});
    if(/SPLIT THE CHAT INTO SESSIONS/.test(prompt)){calls.order.push('chat');
      return reply({panelsRead:panels,contactName:'Aoife',userSide:'right',attributionConfidence:'high',appName:'WhatsApp',matchedDate:null,threadStart:true,
        relativeDayMarkers:[],sessions:[{panel:1,dayLabel:null,date:day(-1),summary:'You and she talked about her week in Galway.',facts:['She is in Galway this week'],points:[{from:'she',point:'Back from Galway Sunday',timeLabel:'20:10'}]}],
        dateEvents:[],summary:'Friendly.',phoneNumbers:[],dateEvidence:[]});}
    return reply({});
  };
  return {fetch,calls};
}
const person=(extra={})=>({id:'p1',name:'Test Match',stage:'Talking Stage',dateMet:day(-5),dates:[],
  conversationDays:[{date:day(-2),headline:'Easy chat about walking.',highlights:[],condensed:'model',summary:'x',points:[{id:'a1',from:'she',point:'Hi',date:day(-2)}]}],...extra});
const openPerson=async(u,re=/Test Match/)=>{await u.wait(400);await u.click(u.byText('button',re));await u.wait(250);};
const openSettings=async u=>{await u.click(u.doc.querySelector('[aria-label="Settings"]')||u.byText('button',/Settings/));await u.until(()=>u.doc.querySelector('[data-objective-panel]'));};
const closeModal=async u=>{const h=u.byText('h3',/Settings/);await u.click(h.parentElement.querySelector('button'));await u.wait(150);};

(async()=>{
  // ===== 1. the seed formula =====
  console.log('starting interest from the ratings');
  let u=boot([]);await u.wait(300);
  const seed=u.w.seedInterest;
  check(seed(1,1)===10&&seed(3,3)===50&&seed(5,5)===90,'1/1 → 10%, 3/3 → 50%, 5/5 → 90%');
  check(seed(5,1)===60&&seed(1,5)===40,'looks weigh a little more at the start (5 physical/1 profile → 60%, the reverse → 40%)');
  check(seed(0,0)===null&&seed(4,0)===70,'nothing rated → no number; one rating alone is used as it is');
  const r1=u.w.reseedInterest({...u.w.emptyMyRead(),attractionPhysical:2,attractionProfile:2,interest:80,interestSource:'manual'});
  check(r1.interest===80,'once he has set his interest himself, the ratings never overwrite it');
  check(u.w.firstImpressionsMissing({physical:3,profile:0})&&!u.w.firstImpressionsMissing({physical:3,profile:2}),'both ratings required, nothing else');

  // ===== 2. what he wants: Settings default, synced =====
  console.log('what you want, in Settings');
  let a=api();u=boot([person()],{apiKey:'sk-test',fetch:a.fetch});await u.wait(400);
  await openSettings(u);
  check(/Not set yet/.test(u.doc.querySelector('[data-objective-panel]').textContent),'not set: says so');
  check(!u.doc.querySelector('[data-objective-panel] [data-intention-key="friendship"]')&&!u.doc.querySelector('[data-objective-panel] [data-intention-key="winding_down"]'),'friendship and winding down are per person only, not a default');
  await u.click(u.doc.querySelector('[data-objective-panel] [data-intention-key="partner"]'));
  u.type(u.doc.querySelector('[data-objective-panel] textarea'),'Someone local who wants a partner');
  await u.click(u.byText('[data-objective-panel] button',/Save words/));
  const prefs=JSON.parse(u.w.localStorage.getItem('rt:prefs'));
  check(prefs.objectives.join()==='partner'&&prefs.objectiveNote==='Someone local who wants a partner'&&!!prefs.updatedAt,'saved with its own timestamp');
  await closeModal(u);
  await openPerson(u);
  const side=u.doc.querySelector('[data-objective]');
  check(side&&side.getAttribute('data-objective')==='default'&&/A life partner/.test(side.textContent)&&/your default/.test(side.textContent),'her page shows the default, labelled as the default');
  check(!!u.doc.querySelector('[data-attraction-missing]'),'an older record with no ratings is asked for them');
  await u.click(u.byText('[data-next-up] button',/Get the coaches' read/));
  await u.until(()=>u.stored()[0].coachRead);
  check(/your default for everyone.*A life partner/.test(a.calls.coach[0])&&/In your own words, what you want from dating: Someone local who wants a partner/.test(a.calls.coach[0]),'the coaches are told the default and his words');
  check(!/THIS IS THE OPENING READ/.test(a.calls.coach[0]),'someone with history is not given an opening read');
  check(!u.doc.querySelector('[data-next-up][data-stale="1"]')&&!u.doc.querySelector('[data-next-up] [data-stale]'),'fresh read is not out of date');

  // changing the default makes the read out of date
  await u.click(u.byText('button',/All people/));await u.wait(150);
  await openSettings(u);
  await u.click(u.doc.querySelector('[data-objective-panel] [data-intention-key="casual"]'));
  await closeModal(u);await openPerson(u);
  const nu=u.doc.querySelector('[data-next-up]');
  check(/Out of date/.test(nu.textContent),'changing what you want in Settings marks the read out of date');

  // her own setting overrides the default
  await u.click(u.byText('button',/^\s*(Edit|Set it)\s*$/));
  await u.click(u.doc.querySelector('[data-intention-picker] [data-intention-key="relationship"]'));
  await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(200);
  const side2=u.doc.querySelector('[data-objective]');
  check(side2.getAttribute('data-objective')==='own'&&/A relationship/.test(side2.textContent)&&/set for her/.test(side2.textContent),'set for her: overrides the default');
  await u.click(u.byText('[data-next-up] button',/Refresh/));
  await u.until(()=>a.calls.coach.length===2);await u.wait(200);
  check(/What you want with her \(set for her specifically\): A relationship/.test(a.calls.coach[1])&&!/your default for everyone/.test(a.calls.coach[1]),'the coaches are told her setting, not the default');
  check(u.stored()[0].myRead.intentions.join()==='relationship','saved on her record');
  // back to the default
  await u.click(u.byText('button',/^\s*Edit\s*$/));
  await u.click(u.doc.querySelector('[data-use-default]'));
  await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(200);
  check(u.stored()[0].myRead.intentions===null&&u.doc.querySelector('[data-objective]').getAttribute('data-objective')==='default','"My default" clears her own setting');
  check(!u.errs.length,'no runtime errors '+JSON.stringify(u.errs.slice(0,2)));

  // ===== 3. the setting travels with sync, newest wins =====
  console.log('sync');
  u=boot([]);await u.wait(300);
  const P=u.w.eval('Prefs');
  P.set({objectives:['partner']});const mine=P.get();
  check(P.adopt({objectives:['casual'],updatedAt:'2000-01-01T00:00:00Z'})===false&&P.get().objectives.join()==='partner','an older synced copy does not overwrite this device');
  check(P.adopt({objectives:['relationship'],objectiveNote:'x',updatedAt:'2999-01-01T00:00:00Z'})===true&&P.get().objectives.join()==='relationship','a newer synced copy is taken');
  check(P.adopt(null)===false&&P.adopt({objective:'x'})===false,'a copy from an older version (no setting) changes nothing');
  const parsed=await u.w.eval('parseSyncContent')(JSON.stringify({updatedAt:'t',people:[],prefs:{objectives:['partner'],updatedAt:'t'}}));
  check(parsed.prefs&&parsed.prefs.objectives.join()==='partner','read from the synced file');
  // ghPush includes it
  let pushed=null;
  u=boot([],{local:{'rt:gh-token':'tok','rt:gist-id':'g1','rt:prefs':JSON.stringify({objectives:['partner'],objectiveNote:'',updatedAt:'2026-01-01T00:00:00Z'})},
    fetch:async(w,url,init)=>{if(init&&init.method==='PATCH'){pushed=JSON.parse(JSON.parse(init.body).files['relationship-tracker-data.json'].content);return {ok:true,status:200,json:async()=>({})};}
      return {ok:true,status:200,json:async()=>({files:{'relationship-tracker-data.json':{content:JSON.stringify({updatedAt:'',people:[]})}}})};}});
  await u.wait(500);
  await u.w.eval('ghPush')([]);
  check(pushed&&pushed.prefs&&pushed.prefs.objectives.join()==='partner','pushed with the data');

  // ===== 4. a new person from a chat import =====
  console.log('new person from a chat');
  a=api();u=boot([],{apiKey:'sk-test',fetch:a.fetch,resources:'usable',local:{'rt:prefs':JSON.stringify({objectives:['partner'],objectiveNote:'',updatedAt:'2026-01-01T00:00:00Z'})}});
  await u.wait(400);
  await u.click(u.byText('button',/^\s*Chats\s*$/));
  const input=await u.until(()=>u.doc.querySelector('input[type=file][accept="image/*"][multiple]'));
  const buf=chatImage();const f=new u.w.File([buf],'chat.png',{type:'image/png'});f.__dataUrl='data:image/png;base64,'+buf.toString('base64');
  u.setFiles(input,[f]);
  await u.until(()=>u.doc.querySelector('[data-first-impressions]'),60000);
  check(/A life partner/.test(u.doc.querySelector('[data-first-impressions]').textContent)&&/your default/.test(u.doc.querySelector('[data-first-impressions]').textContent),'the default is shown where she is added');
  await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(300);
  check(!(u.stored()||[]).length&&/Rate both kinds of attraction/.test(u.root().textContent),'no ratings: not saved, told why');
  await u.click(u.doc.querySelector('[data-rating=physical] button[aria-label="3 stars"]'));
  await u.click(u.doc.querySelector('[data-rating=profile] button[aria-label="4 stars"]'));
  await u.click(u.byText('[data-first-impressions] button',/Something different with her/));
  await u.click(u.doc.querySelector('[data-first-impressions] [data-intention-key="casual"]'));
  await u.click(u.byText('button',/^\s*Save\s*$/));
  await u.until(()=>(u.stored()||[])[0]&&u.stored()[0].coachRead,30000);
  const s=u.stored()[0];
  check(s.stage==='New match'&&s.myRead.attractionPhysical===3&&s.myRead.attractionProfile===4&&s.myRead.interest===60&&s.myRead.intentions.join()==='casual','saved: ratings, interest 60%, her own setting');
  check(a.calls.coach.length===1&&a.calls.order.indexOf('coach')>a.calls.order.indexOf('chat'),'one first read, after the chat was read');
  check(/her week in Galway|They talked about her week/.test(a.calls.coach[0]),'and it sees the chat');
  check(/set for her specifically\): Something casual/.test(a.calls.coach[0])&&/physical attraction: 3\/5; profile attraction: 4\/5/.test(a.calls.coach[0]),'with her setting and both ratings');
  check(!u.errs.length,'no runtime errors '+JSON.stringify(u.errs.slice(0,2)));

  // ===== 5. an existing person gets no gate =====
  console.log('existing records');
  u=boot([person({myRead:{intentions:['partner']}})],{local:{'rt:prefs':JSON.stringify({objectives:['partner'],updatedAt:'2026-01-01T00:00:00Z'})}});await u.wait(400);
  check(!/life partner/i.test(u.byText('button',/Test Match/).textContent),'home card: no badge when her setting equals the default');
  u=boot([person({myRead:{intention:'friendship'}})],{local:{'rt:prefs':JSON.stringify({objectives:['partner'],updatedAt:'2026-01-01T00:00:00Z'})}});await u.wait(400);
  await openPerson(u);
  check(/Just friends/.test(u.doc.querySelector('[data-objective]').textContent),'an older record with its own intention keeps it as her setting');
  done();
})().catch(e=>{console.error(e);process.exit(1)});
