const {boot,check,done}=require('./harness');
(async()=>{
  // ---- unit: helpers from the real build ----
  const {w,wait}=boot([]);await wait(300);
  const D=(o)=>({id:'d1',date:'2026-11-28',location:'TBC',status:'Upcoming',venues:'',time:'',...o});
  const person=(dates)=>({dates,dismissedDateKeys:[]});
  const ev=(o)=>({date:'2026-11-28',dayText:'Saturday',venue:'',activity:'',timeText:'',status:'agreed',...o});
  console.log('unit');
  let r=w.buildDateSuggestions([ev({venue:'Kaph'})],person([D()]),'2026-11-22');
  check(r.length===1&&r[0].updateOf==='d1'&&r[0].changes.location==='Kaph','venue confirmed for logged day → update, not new date');
  r=w.buildDateSuggestions([ev({venue:'Kaph'})],person([D({location:'Kaph'})]),'2026-11-22');
  check(r.length===0,'venue already logged → nothing offered');
  r=w.buildDateSuggestions([ev({venue:'kaph '})],person([D({location:'Coffee',venues:'Kaph'})]),'2026-11-22');
  check(r.length===0,'venue in Venues field, different case/space → nothing offered');
  r=w.buildDateSuggestions([ev({venue:'Kaph'})],person([D({date:'2026-12-05'})]),'2026-11-22');
  check(r.length===1&&!r[0].updateOf,'different day → genuine new date still offered');
  r=w.buildDateSuggestions([ev({status:'proposed'})],person([D({status:'Completed',location:'Kaph',date:'2026-11-20'})]).concat?[]:[], '2026-11-22');
  r=w.buildDateSuggestions([ev({date:'2026-11-20',status:'proposed',venue:'Kaph'})],person([D({status:'Completed',location:'Kaph',date:'2026-11-20'})]),'2026-11-22');
  check(r.length===0,'older "proposed" mention never downgrades a Completed date');
  r=w.buildDateSuggestions([ev({status:'cancelled'})],person([D({location:'Kaph'})]),'2026-11-22');
  check(r.length===1&&r[0].changes.status==='Cancelled','cancellation of a logged date → status update');
  r=w.buildDateSuggestions([ev({timeText:'7.30pm',venue:'Kaph'})],person([D({location:'Kaph'})]),'2026-11-22');
  check(r.length===1&&r[0].changes.time==='19:30'&&!r[0].changes.location,'time set on logged date → time-only update');
  r=w.buildDateSuggestions([ev({date:'',dayText:'',venue:'Kaph'})],person([D({location:'Kaph'})]),'2026-11-22');
  check(r.length===0,'no day, venue matches open date → nothing offered');
  r=w.mergePendingSuggestions([{key:'a',date:'2026-11-28',venue:'',status:'proposed'}],[{key:'b',date:'2026-11-28',venue:'Kaph',status:'agreed'}],[]);
  check(r.length===1&&r[0].venue==='Kaph'&&r[0].status==='agreed','pending suggestions for the same day collapse into one');
  r=w.mergePendingSuggestions([{key:'a',date:'2026-11-28',venue:'Kaph',status:'agreed'}],[{key:'b',date:'2026-11-28',venue:'',status:'agreed'}],[]);
  check(r.length===1&&r[0].venue==='Kaph','newer mention without venue keeps the known venue');

  const T=w.toClockValue;
  check(T('8pm')==='20:00'&&T('8 PM')==='20:00'&&T('7.30pm')==='19:30'&&T('12am')==='00:00'&&T('19:15')==='19:15','toClockValue: 8pm, 8 PM, 7.30pm, 12am, 19:15');
  check(T('table for 2')===''&&T('Saturday')===''&&T('25pm')===''&&T('meet at 6')==='','toClockValue rejects bare numbers and nonsense');
  // ---- UI: Annette with a logged date and a stale stored suggestion ----
  console.log('ui');
  const annette={id:'p-ann',name:'Annette',stage:'Dating',dates:[D({notes:'From chat import'})],
    dateSuggestions:[{key:'2026 11 28 kaph',id:'sug-x',date:'2026-11-28',dayText:'Saturday',timeText:'',venue:'Kaph',activity:'',status:'agreed',proposedBy:'her'}]};
  const u=boot([annette]);await u.wait(400);
  await u.click(u.byText('button',/Annette/));
  await u.wait(200);
  const txt=u.root().textContent;
  check(/Update to your date on 2026-11-28/.test(txt),'stale suggestion shows as an update to the existing date');
  check(!/Add to history/.test(txt),'no "Add to history" button for it');
  await u.click(u.byText('button',/^\s*Update date\s*$/));await u.wait(200);
  let s=u.stored().find(p=>p.id==='p-ann');
  check(s.dates.length===1,'still exactly one date after accepting ('+s.dates.length+')');
  check(s.dates[0].location==='Kaph','venue applied to the existing date');
  check((s.dateSuggestions||[]).length===0,'suggestion cleared');
  check(/Updated your date on 2026-11-28/.test(u.root().textContent),'notice says it updated');

  // ---- UI: suggestion with nothing new is hidden; real new date still adds ----
  const b={id:'p-b',name:'Bea',stage:'Talking Stage',dates:[D({location:'Kaph'})],
    dateSuggestions:[{key:'k1',date:'2026-11-28',venue:'Kaph',status:'agreed'},{key:'k2',date:'2026-12-06',venue:'Bar Pez',status:'agreed'}]};
  const v=boot([b]);await v.wait(400);
  await v.click(v.byText('button',/Bea/));await v.wait(200);
  check(/Dates found in the chat\s*\(1\)/.test(v.root().textContent),'duplicate suggestion hidden, only the genuine one shown');
  await v.click(v.byText('button',/Add to history/));await v.wait(200);
  s=v.stored().find(p=>p.id==='p-b');
  check(s.dates.length===2&&s.dates.some(d=>d.date==='2026-12-06'),'genuine new date still added');

  // failure path: user edits the card's day onto an existing date → merges, no duplicate
  const c={id:'p-c',name:'Cara',stage:'Dating',dates:[D({location:'Kaph'})],
    dateSuggestions:[{key:'k3',date:'2026-12-06',venue:'Kaph',timeText:'8pm',status:'agreed'}]};
  const x=boot([c]);await x.wait(400);
  await x.click(x.byText('button',/Cara/));await x.wait(200);
  const inp=[...x.root().querySelectorAll('input[type=date]')][0];
  const setter=Object.getOwnPropertyDescriptor(x.w.HTMLInputElement.prototype,'value').set;
  setter.call(inp,'2026-11-28');inp.dispatchEvent(new x.w.Event('input',{bubbles:true}));await x.wait();
  await x.click(x.byText('button',/Add to history/));await x.wait(200);
  s=x.stored().find(p=>p.id==='p-c');
  check(s.dates.length===1&&s.dates[0].time==='20:00','card edited onto a logged day merges (time 20:00) instead of duplicating');
  check(!u.errs.length&&!v.errs.length&&!x.errs.length,'no runtime errors '+JSON.stringify([...u.errs,...v.errs,...x.errs].slice(0,3)));
  done();
})().catch(e=>{console.error(e);process.exit(1)});
