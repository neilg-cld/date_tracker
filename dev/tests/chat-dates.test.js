// Chat dates: relative dividers are dated by the app from the capture day he
// confirms, never by the reader's guess against the day of the import.
const {createCanvas}=require('canvas');
const {boot,check,done}=require('./harness');

const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const dayOffset=n=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)};
const TODAY=dayOffset(0),YESTERDAY=dayOffset(-1),TWO_AGO=dayOffset(-2);

// A plain chat-like screenshot: real pixels, structured bubbles.
function chatImage(){const W=1080,H=2200,cv=createCanvas(W,H),g=cv.getContext('2d');g.fillStyle='#ece5dd';g.fillRect(0,0,W,H);
  let seed=5;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff};
  for(let y=120;y<H-120;y+=150){const mine=rnd()>0.5,w=300+rnd()*400;g.fillStyle=mine?'#dcf8c6':'#ffffff';g.fillRect(mine?W-w-40:40,y,w,100);g.fillStyle='#333';for(let l=0;l<2;l++)g.fillRect((mine?W-w-20:60),y+20+l*36,w-60-rnd()*80,16)}
  g.fillStyle='#d1d7db';g.fillRect(440,60,200,40);return cv.toBuffer('image/png')}

// The reader as it used to behave: it dates "Today"/"Yesterday" against the
// real current date — the guess that caused the bug. The fix must not depend
// on the reader behaving better.
function mkApi({dividers,events=[]}){
  const reply=o=>({ok:true,status:200,json:async()=>({content:[{type:'text',text:JSON.stringify(o)}],stop_reason:'end_turn'})});
  return async(w,url,init)=>{const body=JSON.parse(init.body);const blocks=body.messages[0].content;const prompt=blocks.filter(b=>b.type==='text').map(b=>b.text).join('\n');
    const panels=blocks.filter(b=>b.type==='text').map(b=>(b.text.match(/Panel (\d+)/)||[])[1]).filter(Boolean).map(Number);
    if(/You are condensing his private record/.test(prompt)){const ds=[...prompt.matchAll(/^DAY (\d{4}-\d{2}-\d{2}):/gm)].map(m=>m[1]);return reply({days:ds.map(d=>({date:d,summary:'Short sentence for '+d+'.',remember:['One thing'],followUp:null}))});}
    if(/Your ONLY job is to find dates/.test(prompt))return reply({markers:dividers.filter(d=>panels.includes(d.panel)).map(d=>({panel:d.panel,label:d.label,date:d.guess})),yearEvidence:null});
    if(/SPLIT THE CHAT INTO SESSIONS/.test(prompt)){
      const ses=dividers.filter(d=>panels.includes(d.panel)).map(d=>({panel:d.panel,dayLabel:d.label,date:d.guess,summary:'You and she talked about '+d.topic+'.',facts:['She mentioned '+d.topic],points:[{from:'she',point:'She talked about '+d.topic,timeLabel:'20:1'+d.panel}]}));
      return reply({panelsRead:panels,contactName:'Test Contact',userSide:'right',attributionConfidence:'high',appName:'WhatsApp',matchedDate:null,threadStart:false,
        relativeDayMarkers:dividers.map(d=>d.label),sessions:ses,dateEvents:events.filter(e=>panels.includes(e.panel)),summary:'Going well.',phoneNumbers:[],dateEvidence:[]});
    }
    return reply({});
  };
}
async function importChat(u,buf){
  await u.click(u.byText('button',/Test Contact/));await u.wait(200);
  const input=[...u.doc.querySelectorAll('input[type=file][multiple]')].find(i=>i.closest('div')&&/Timeline/.test(i.closest('div').textContent||''))||[...u.doc.querySelectorAll('input[type=file][multiple]')].pop();
  const f=new u.w.File([buf],'chat.png',{type:'image/png'});f.__dataUrl='data:image/png;base64,'+buf.toString('base64');
  u.setFiles(input,[f]);
}
const person=(extra={})=>({id:'p1',name:'Test Contact',stage:'Talking Stage',dates:[],...extra});

(async()=>{
  const buf=chatImage();

  // ===== 1. Neil's case: screenshot taken yesterday, divider says "Today" =====
  console.log('screenshot taken yesterday, imported today');
  let u=boot([person()],{apiKey:'sk-test',resources:'usable',fetch:mkApi({dividers:[{panel:1,label:'Today',guess:TODAY,topic:'her week'}],
    events:[{panel:1,dayText:'tomorrow',date:dayOffset(1),venue:'Kaph',activity:'coffee',status:'agreed',proposedBy:'me',timeText:null}]})});
  await u.wait(500);
  await importChat(u,buf);
  const dlg=await u.until(()=>u.byText('h3',/The chat says "Today". What date was that\?/),60000);
  check(!!dlg,'asks: the chat says "Today" — what date was that?');
  await u.click(u.byText('button',/^\s*Yesterday\s*$/));
  check(/Screenshot taken/.test(u.root().textContent),'shows the capture date it will use');
  await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(500);
  let s=u.stored()[0];
  check((s.conversationDays||[]).length===1&&s.conversationDays[0].date===YESTERDAY,'the chat is filed on yesterday ('+YESTERDAY+'), not today — got '+(s.conversationDays||[]).map(d=>d.date).join(','));
  check(s.conversationLog.every(p=>p.date===YESTERDAY),'every line carries yesterday\'s date');
  check(s.lastContact===YESTERDAY,'last contact is yesterday');
  check(s.conversationDays[0].condensed==='model'&&s.conversationDays[0].headline==='Short sentence for '+YESTERDAY+'.'&&s.conversationDays[0].highlights.length===1,'the import condenses the day it touched: one sentence, one highlight');
  check((s.dateSuggestions||[]).length===1&&s.dateSuggestions[0].date===TODAY,'"tomorrow", said yesterday, becomes today ('+TODAY+') — not the reader\'s guess of '+dayOffset(1)+'; got '+((s.dateSuggestions||[])[0]||{}).date);
  check(/Chat covers .*?·?/.test(u.root().textContent)&&!u.errs.length,'notice shown, no runtime errors '+JSON.stringify(u.errs.slice(0,2)));

  // ===== 2. Yesterday + Today dividers in one screenshot taken yesterday =====
  console.log('two relative dividers');
  u=boot([person()],{apiKey:'sk-test',resources:'usable',fetch:mkApi({dividers:[{panel:1,label:'Yesterday',guess:YESTERDAY,topic:'films'},{panel:2,label:'Today',guess:TODAY,topic:'work'}]})});
  await u.wait(500);await importChat(u,buf);
  await u.until(()=>u.byText('h3',/The chat says "Today"/),60000);
  await u.click(u.byText('button',/^\s*Yesterday\s*$/));
  check(new RegExp('"Yesterday" → ').test(u.root().textContent),'dialog previews what "Yesterday" will become');
  await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(500);
  s=u.stored()[0];
  const got=(s.conversationDays||[]).map(d=>d.date+':'+(d.facts||[])[0]).join(' | ');
  check(s.conversationDays.length===2&&s.conversationDays[0].date===TWO_AGO&&s.conversationDays[1].date===YESTERDAY,'"Yesterday" → two days ago, "Today" → yesterday ('+got+')');

  // ===== 3. Screenshot really taken today: still right =====
  console.log('screenshot taken today');
  u=boot([person()],{apiKey:'sk-test',resources:'usable',fetch:mkApi({dividers:[{panel:1,label:'Yesterday',guess:YESTERDAY,topic:'films'},{panel:2,label:'Today',guess:TODAY,topic:'work'}]})});
  await u.wait(500);await importChat(u,buf);
  await u.until(()=>u.byText('h3',/The chat says "Today"/),60000);
  await u.click(u.byText('button',/^\s*Today\s*$/));await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(500);
  s=u.stored()[0];
  check(s.conversationDays.map(d=>d.date).join()===[YESTERDAY,TODAY].join(),'confirmed as today: Yesterday and Today land on their real days');

  // ===== 4. Unit checks on the dating rules =====
  console.log('rules');
  const w=u.w;
  const marks=[{panel:1,label:'Today',date:TODAY,needsCapture:true}];
  let r=w.datedSessions([{panel:1,dayLabel:'Today',date:TODAY}],YESTERDAY,w.reanchorMarkers(marks,YESTERDAY));
  check(r[0].date===YESTERDAY,'a reader-supplied date for a "Today" session gives way to his confirmed capture date');
  r=w.datedSessions([{panel:1,dayLabel:null,date:TODAY}],YESTERDAY,[]);
  check(r[0].date===YESTERDAY,'…as does a guessed date on a session with no divider at all');
  r=w.datedSessions([{panel:1,dayLabel:'14 November',date:'2026-11-14'},{panel:2,dayLabel:'Today',date:TODAY}],YESTERDAY,[]);
  check(r[0].date==='2026-11-14'&&r[1].date===YESTERDAY,'a printed date ("14 November") is kept; the "Today" beside it follows the capture date');
  r=w.datedSessions([{panel:1,dayLabel:'Today',date:TODAY}],null,[]);
  check(r[0].date===TODAY,'with no date question asked (nothing relative confirmed), behaviour is unchanged');
  const ev=w.consolidateDateEvents([{panel:1,dayText:'Saturday',date:'2099-01-01',status:'agreed'}],[{panel:1,date:'2026-11-30'}],null);
  check(ev[0].date==='2026-12-05','"Saturday" said on Monday 30 Nov resolves to Sat 5 Dec, ignoring the reader\'s guess');
  const ev2=w.consolidateDateEvents([{panel:1,dayText:'the 14th of December',date:'2026-12-14',status:'agreed'}],[{panel:1,date:'2026-11-30'}],null);
  check(ev2[0].date==='2026-12-14','a written calendar date in a plan is kept');

  // ===== 5. Moving a wrongly dated day =====
  console.log('move a day');
  const days=[
    {date:YESTERDAY,summary:'You talked films.',summaries:['You talked films.'],facts:['Likes Nolan'],sheShared:['Has a sister'],points:[{id:'a',from:'she',point:'She loves Nolan films',date:YESTERDAY}]},
    {date:TODAY,summary:'You talked work.',summaries:['You talked work.'],facts:['Likes Nolan','Busy week'],sheShared:['Has a sister','Works in Dundrum'],points:[{id:'b',from:'she',point:'She loves Nolan films',date:TODAY},{id:'c',from:'me',point:'I asked about her week',date:TODAY}]},
  ];
  const m=w.moveConversationDay(days,TODAY,YESTERDAY);
  check(m.length===1&&m[0].date===YESTERDAY,'moving onto a day that already has messages combines them');
  check(m[0].facts.length===2&&m[0].sheShared.length===2&&m[0].points.length===2,'nothing doubled: shared facts and repeated lines kept once');
  check(m[0].points.every(p=>p.date===YESTERDAY)&&m[0].summaries.length===2,'every moved line carries its new date; both summaries kept');
  check(w.moveConversationDay(days,TODAY,TODAY)===days||w.moveConversationDay(days,TODAY,TODAY).length===2,'moving a day onto itself changes nothing');
  const m2=w.moveConversationDay(days,TODAY,TWO_AGO);
  check(m2.map(d=>d.date).join()===[TWO_AGO,YESTERDAY].join(),'moving to an empty day re-sorts the timeline');

  // through the screen
  const v=boot([person({conversationDays:days,conversationLog:[...days[0].points,...days[1].points],lastContact:TODAY})]);await v.wait(400);
  await v.click(v.byText('button',/Test Contact/));await v.wait(200);
  await v.click(v.byText('button',/^\s*Full chat/));await v.wait(100);
  const wrong=[...v.root().querySelectorAll('[data-full-chat] button')].filter(b=>/Wrong day\?/.test(b.textContent));
  check(wrong.length===2,'each chat day on the Full chat screen offers "Wrong day?"');
  await v.click(wrong[0]);
  const box=v.doc.querySelector('[data-move-day]');
  check(!!box&&box.querySelector('input[type=date]').value===YESTERDAY,'it offers the day before as the likely fix');
  await v.click(v.byText('[data-move-day] button',/^Move$/));await v.wait(300);
  s=v.stored()[0];
  check(s.conversationDays.length===1&&s.conversationDays[0].date===YESTERDAY&&s.lastContact===YESTERDAY,'moved and combined on screen; last contact follows to '+YESTERDAY);
  check(s.conversationLog.length===2&&s.conversationLog.every(p=>p.date===YESTERDAY),'the line list the coach reads from is updated too');
  check(!v.errs.length,'no runtime errors');
  done();
})().catch(e=>{console.error(e);process.exit(1)});
