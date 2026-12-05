// Advice in Next up comes only from the coaches' read, and is flagged the
// moment anything happens after the read was taken.
const {boot,check,done}=require('./harness');
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)};
const at=h=>new Date(Date.now()+h*3600e3).toISOString();

const read=(steps,extra={})=>({interestLevel:55,vibe:'v',status:'s',recommendation:"Leave the opener to do its work and don't send a second message before she replies. Then reassess.",
  generatedAt:at(-2),nextSteps:steps,flags:[],coachViews:[],dateNotes:[],...extra});
const STEPS=[{step:"Don't message again before she replies to your opener",why:'A second unanswered message reads as over-invested.'},{step:'If she replies, ask about the hill walk in her photo',why:'Easy genuine way in.'}];
const person=(extra={})=>({id:'p1',name:'Test Match',stage:'New match',dateMet:day(-1),origin:{how:'app',app:'Bumble',firstMove:'her'},meetingChannel:'Bumble',dates:[],
  conversationDays:[{date:day(-1),headline:'You sent an opener; no reply yet.',highlights:[],condensed:'model',summary:'x',points:[{id:'a1',from:'me',point:'Opener',date:day(-1)}]}],...extra});

function coachApi(nextSteps){
  const calls=[];const reply=o=>({ok:true,status:200,json:async()=>({content:[{type:'text',text:JSON.stringify(o)}],stop_reason:'end_turn'})});
  return {calls,fetch:async(w,url,init)=>{const t=JSON.parse(init.body).messages[0].content.map(b=>b.text||'').join('\n');calls.push(t);
    return reply({interestLevel:60,vibe:'Warming',status:'She replied warmly.',recommendation:'Ask about the hill walk and suggest coffee this week.',
      nextSteps,flags:[],coachViews:[],dateNotes:[]})}};
}
const open=async u=>{await u.wait(400);await u.click(u.byText('button',/Test Match/));await u.wait(250);return u.doc.querySelector('[data-next-up]')};

(async()=>{
  // ===== header =====
  let u=boot([person()]);let nu=await open(u);
  const header=u.root().textContent.split('Next up')[0];
  check((header.match(/New match/gi)||[]).length===1&&!/No dates yet/i.test(header),'header says "New match" once, with no "No dates yet"');

  // ===== no read =====
  check(/From the coaches/.test(nu.textContent)&&/No read yet, so no advice/.test(nu.textContent)&&!!u.byText('[data-next-up] button',/Get the coaches' read/),'no read: says so and offers to get one');

  // ===== current read =====
  u=boot([person({coachRead:read(STEPS)})]);nu=await open(u);
  const items=[...nu.querySelectorAll('[data-coach-steps] li')];
  check(items.length===2&&/Don't message again before she replies/.test(items[0].textContent)&&/over-invested/.test(items[0].textContent),'the coaches\' steps show, each with its reason');
  check(/Leave the opener to do its work and don't send a second message before she replies\./.test(nu.textContent)&&!/Then reassess/.test(nu.textContent),'the coaches\' next move leads, first sentence only');
  check(!nu.querySelector('[data-stale]')&&/Read today/.test(nu.textContent),'a current read is not flagged');
  await u.click(items[0].querySelector('button'));await u.wait(200);
  let s=u.stored()[0];
  check((s.coachStepsDone||[]).length===1&&/Don't message again/.test(s.coachStepsDone[0].step),'ticking a step records it as done');
  check(u.doc.querySelectorAll('[data-coach-steps] li').length===1,'and it leaves the list');
  check(!s.recordChangedAt,'ticking a step does not count as something happening (the read stays current)');

  // ===== something happens after the read =====
  // a date added an hour after the read
  await u.click(u.byText('[data-timeline-actions] button',/Date/));await u.wait(150);
  u.type([...u.doc.querySelectorAll('.fixed input')].find(i=>i.type==='text'),'Kaph');u.type(u.doc.querySelector('.fixed input[type=date]'),day(5));await u.wait(50);
  await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(300);
  s=u.stored()[0];
  check(!!s.recordChangedAt&&s.recordChangedAt>s.coachRead.generatedAt,'adding a date after the read stamps the change');
  nu=u.doc.querySelector('[data-next-up]');
  check(!!nu.querySelector('[data-stale]')&&/Out of date/.test(nu.textContent)&&/Something has happened since this advice/.test(nu.textContent),'Next up flags the advice as out of date, the same day, to the minute');

  // ===== stale → refresh → current, done steps passed back =====
  const api=coachApi([{step:'Ask about the hill walk in her photo',why:'She lit up about it.'},{step:"Don't message again before she replies to your opener",why:'repeat'}]);
  u.w.localStorage.setItem('anthropic-api-key','sk-test');u.w.fetch=(...a)=>api.fetch(u.w,...a);
  await u.click(u.byText('[data-stale] button',/Refresh/));
  await u.until(()=>!u.doc.querySelector('[data-stale]'),20000);await u.wait(200);
  check(/Steps he has already done: Don't message again before she replies to your opener/.test(api.calls[0]),'the refresh tells the coaches which steps are already done');
  const after=[...u.doc.querySelectorAll('[data-coach-steps] li')].map(li=>li.textContent);
  check(after.length===1&&/hill walk/.test(after[0]),'a step already done is not shown again, even if the coaches repeat it');
  check(/Ask about the hill walk and suggest coffee this week\./.test(u.doc.querySelector('[data-next-up]').textContent),'refreshed advice replaces the old');

  // ===== what does NOT make a read stale =====
  const w=u.w;
  const p0=person({coachRead:read(STEPS)});
  const tidied={...p0,conversationDays:p0.conversationDays.map(d=>({...d,headline:'Rewritten summary.',highlights:['x']}))};
  check(!w.stampRecordChanges([p0],[tidied])[0].recordChangedAt,'tidying a chat summary is not new activity');
  const newChat={...p0,conversationDays:[...p0.conversationDays,{date:day(0),points:[{id:'n1',from:'she',point:'Hi!',date:day(0)}]}]};
  check(!!w.stampRecordChanges([p0],[newChat])[0].recordChangedAt,'a newly imported chat day is');
  const moved={...p0,conversationDays:p0.conversationDays.map(d=>({...d,date:day(-2)}))};
  check(!!w.stampRecordChanges([p0],[moved])[0].recordChangedAt,'moving a chat to another day is');

  // ===== an ended relationship gets no steps =====
  const e=boot([person({stage:'Ended',endDate:day(-1),coachRead:read(STEPS)})]);await e.wait(400);await e.click(e.byText('button',/^\s*All\s*$/));const ne=await open(e);
  check(!ne.querySelector('[data-coach-steps]'),'no next steps for someone it is over with');

  // ===== an old read without steps =====
  const o=boot([person({coachRead:{...read(undefined),nextSteps:undefined}})]);const no=await open(o);
  check(/Refresh the read for step-by-step advice/.test(no.textContent),'a read from before this version asks for a refresh');

  // ===== chat record gives no advice =====
  const c=boot([person({conversationDays:[{date:day(-1),headline:'h',highlights:[],followUp:'Check if she has replied and follow up if not.',condensed:'model',summary:'x',points:[{id:'q',from:'me',point:'x',date:day(-1)}]}]})]);await open(c);
  check(!/Check if she has replied/.test(c.root().textContent),'an old chat-generated follow-up is no longer shown anywhere');

  // ===== sync keeps ticks from both devices =====
  const m=w.mergePerson?w.mergePerson({...p0,coachStepsDone:[{step:'A',date:day(-1)}]},{...p0,coachStepsDone:[{step:'B',date:day(0)},{step:'a',date:day(0)}]}):null;
  check(!m||(m.coachStepsDone.length===2),'steps ticked on two devices merge without duplicates');

  // ===== parsing =====
  const parsed=await (async()=>{const api2=coachApi([{step:'',why:'x'},{step:'One'},{step:'Two'},{step:'Three'},{step:'Four'}]);w.fetch=(...a)=>api2.fetch(w,...a);return w.generateCoachSummary(p0)})();
  check(parsed.nextSteps.length===3&&parsed.nextSteps[0].step==='One','at most 3 steps kept; empty ones dropped');
  check(![u,e,o,c].some(x=>x.errs.length),'no runtime errors '+JSON.stringify([...u.errs,...e.errs].slice(0,2)));
  done();
})().catch(e=>{console.error(e);process.exit(1)});
