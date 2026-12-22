// Start and end are worked out from exact dates and follow the record as it
// grows. No months typed or guessed.
const {boot,check,done}=require('./harness');
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)};
const reply=o=>({ok:true,status:200,json:async()=>({content:[{type:'text',text:JSON.stringify(o)}],stop_reason:'end_turn'})});
const chat=(date)=>({date,headline:'Chat on '+date,highlights:[],condensed:'model',summary:'x',points:[{id:'c'+date,from:'she',point:'hi',date}]});

(async()=>{
  let u=boot([]);await u.wait(300);
  const W=u.w, start=W.relStartDate, end=W.relEndDate, bf=W.backfillPerson;

  console.log('start');
  check(start({dateMet:day(-40)})===day(-40),'start is the match date');
  check(start({dateMet:day(-40),conversationDays:[chat(day(-60)),chat(day(-10))]})===day(-40),'the match date is the start, whatever else is logged');
  check(start({conversationDays:[chat(day(-60)),chat(day(-10))]})===day(-60),'no match date: the first thing logged');
  check(start({dateMet:day(-40),conversationDays:[chat(day(-10))],dates:[{date:day(-20),status:'Completed'}]})===day(-40),'later activity does not move it');
  const guessed=bf({id:'x',name:'x',dateMet:day(-40),relStart:'2020-01',relStartSource:'read'});
  check(guessed.relStart===''&&start(guessed)===day(-40),'a month the coaches guessed is dropped; the exact date wins');
  const annette=bf({id:'y',name:'Annette',dateMet:'2026-09-04',relStart:'2026-09',relStartSource:'manual'});
  check(start(annette)==='2026-09-04'&&annette.relStart==='','Annette: matched 4 Sep, an old typed month said 1 Sep — now 4 Sep, and the month is cleared');
  check(start(bf({id:'z',name:'z',relStart:'2020-01'}))==='2020-01-01','no match date at all: a typed month still counts');

  console.log('end');
  const live={stage:'Dating',dateMet:day(-90),conversationDays:[chat(day(-3))]};
  check(end(live)==='','live: no end');
  const ended={stage:'Ended',dateMet:day(-90),endDate:day(-30),endDateSource:'auto',conversationDays:[chat(day(-30))]};
  check(end(ended)===day(-30),'ended: the last contact');
  check(end({...ended,conversationDays:[chat(day(-30)),chat(day(-12))]})===day(-12),'set by the app: a chat logged later moves the end on');
  check(end({...ended,endDateSource:'manual',conversationDays:[chat(day(-30)),chat(day(-12))]})===day(-30),'set by him: it stands');
  check(end({stage:'Ended',dateMet:day(-90),conversationDays:[chat(day(-20))],dates:[{date:day(5),status:'Upcoming'}]})===day(-20),'no end date at all: the last real contact, never a booked future date');
  check(end({stage:'Friend-zoned',endDate:day(-5)})==='','friend-zoned is not an end');
  check(end({stage:'Ended',conversationDays:[chat(day(-20))],contactLog:[{date:day(3),type:'Phone call',text:'typo'}]})===day(-20),'a contact note dated in the future does not become the end');
  const oldRead=bf({id:'z',name:'z',stage:'Ended',relEnd:'2026-09',relEndSource:'read',endDate:'2026-09-01',conversationDays:[chat('2026-09-17')]});
  check(oldRead.relEnd===''&&oldRead.endDateSource==='auto'&&end(oldRead)==='2026-09-17','an older read\'s "1st of the month" end is corrected to the real last contact');
  check(bf({id:'m',name:'m',stage:'Ended',endDate:'2025-05-04'}).endDateSource==='manual','an end date from before this existed is treated as his');

  console.log('the coaches close it');
  const calls=[];
  u=boot([{id:'p1',name:'Test Match',stage:'Talking Stage',dateMet:day(-120),dates:[],conversationDays:[chat(day(-100)),chat(day(-95))]}],
    {apiKey:'sk-test',fetch:async(w,url,init)=>{calls.push(JSON.parse(init.body).messages[0].content.map(b=>b.text||'').join('\n'));
      return reply({interestLevel:10,vibe:'Ran out of road',status:'Over.',recommendation:'Move on.',nextSteps:[],flags:[],coachViews:[],dateNotes:[],isOver:true});}});
  await u.wait(400);await u.click(u.byText('button',/Test Match/));await u.wait(200);
  await u.click(u.byText('[data-next-up] button',/Get the coaches' read/));
  await u.until(()=>u.stored()[0].stage==='Ended');
  const s=u.stored()[0];
  check(s.endDate===day(-95)&&s.endDateSource==='auto','closed on the day of the last contact, not the 1st of a month');
  check(!/relationshipStart|relationshipEnd/.test(calls[0])&&/"isOver"/.test(calls[0]),'the coaches are no longer asked for months');
  check(new RegExp('Ran from '+day(-120)+' to now').test(calls[0]),'they are given the exact start date');
  check(!s.relStart&&!s.relEnd,'no months stored');
  await u.wait(200);
  const fmt=d=>new Date(d+'T00:00:00').toLocaleDateString('en-IE',{day:'numeric',month:'short',year:'numeric'});
  check(u.root().textContent.includes(fmt(day(-120))+' – '+fmt(day(-95))),'her header shows the exact dates');
  check(/Ended .*\(last contact\)/.test(u.root().textContent),'and says the end is the last contact');

  console.log('edit form');
  await u.click(u.root().querySelector('button svg') && [...u.root().querySelectorAll('button')].find(b=>b.querySelector('svg')&&b.className.includes('p-1.5')));
  await u.wait(150);
  check(!u.doc.querySelector('input[type=month]'),'no month boxes to fill in');
  const per=u.doc.querySelector('[data-period]');
  check(per&&/updates by itself/.test(per.textContent)&&per.textContent.includes(fmt(day(-120))),'shows the period it worked out');
  check(!u.errs.length,'no runtime errors '+JSON.stringify(u.errs.slice(0,2)));
  done();
})().catch(e=>{console.error(e);process.exit(1)});
