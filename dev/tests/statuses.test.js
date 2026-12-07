// 4.5: every kind of relationship (co-habiting, engaged, married, separated,
// divorced, annulled), dated stage changes, and the timeline showing them.
const {boot,check,done}=require('./harness');
let finished=false;process.on('exit',()=>{if(!finished){console.log('FAIL test ended early');process.exitCode=1}});
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)};
const reply=o=>({ok:true,status:200,json:async()=>({content:[{type:'text',text:JSON.stringify(o)}],stop_reason:'end_turn'})});
const H=list=>list.map(([stage,n])=>({stage,date:day(n)}));
const editBtn=u=>[...u.root().querySelectorAll('button')].find(b=>b.querySelector('svg')&&b.className.includes('p-1.5')&&!/Delete/.test(b.getAttribute('aria-label')||''));

(async()=>{
  let u=boot([]);await u.wait(300);const W=u.w,E=s=>W.eval(s);

  console.log('statuses');
  const S=E('STAGES');
  check(['Co-habiting','Engaged','Married','Separated','Divorced','Annulled'].every(x=>S.includes(x)),'co-habiting, engaged, married, separated, divorced and annulled are statuses');
  check(S.indexOf('Relationship')<S.indexOf('Co-habiting')&&S.indexOf('Engaged')<S.indexOf('Married'),'in order of depth');
  check(E('isEndStage')('Divorced')&&E('isEndStage')('Annulled')&&!E('isEndStage')('Separated')&&!E('isEndStage')('Married'),'divorced and annulled end it; separated is a state of its own');
  const married={id:'m',name:'m',stage:'Married',dateMet:day(-3000),stageHistory:H([['Dating',-2900],['Married',-2000]]),dates:[]};
  const divorced={...married,stage:'Divorced',stageHistory:H([['Dating',-2900],['Married',-2000],['Divorced',-400]]),endDate:day(-400),endDateSource:'manual'};
  check(E('classifyRelationship')(married)==='Married'&&E('classifyRelationship')(divorced)==='Marriage','what it was: Married now, a Marriage once over');
  check(E('isClosedRecord')(divorced)&&!E('isClosedRecord')({...married,stage:'Separated'}),'a divorce closes the record, a separation does not');

  console.log('timeline colours');
  const C=E('TL_COLOURS');
  const used=['New match','Crossed paths','Talking Stage','Dating','Relationship','Co-habiting','Engaged','Married','Friend-zoned','Separated'];
  check(new Set(used.map(k=>C[k].toLowerCase())).size===used.length,'every status its own colour');
  const sat=hex=>{const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);const mx=Math.max(r,g,b),mn=Math.min(r,g,b);return mx===0?0:(mx-mn)/mx;};
  check(sat(C['Married'])>sat(C['Talking Stage'])&&sat(C['Married'])>=0.89&&sat(C['New match'])<0.1,'brighter the deeper it went: married vivid, a new match grey');
  check(C['Talking Stage']!==C['Dating']&&Math.abs(parseInt(C['Talking Stage'].slice(1,3),16)-parseInt(C['Dating'].slice(1,3),16))>60,'talking (pale blue) and dating (green) clearly apart');

  console.log('changes the record shows');
  const p1={id:'a',name:'a',stage:'Dating',dateMet:day(-100),origin:{how:'app'},stageHistory:H([['New match',-100]]),
    conversationDays:[{date:day(-90)},{date:day(-80)}],dates:[{date:day(-60),status:'Completed'},{date:day(-30),status:'Completed'}]};
  let r=E('timelineRow')(p1);
  check(r.segments.map(s=>s.stage+'@'+s.from).join()===['New match@'+day(-100),'Talking Stage@'+day(-90),'Dating@'+day(-60)].join(),'first chat → talking, first date that happened → dating, at the right dates');
  r=E('timelineRow')({...p1,stageHistory:H([['New match',-100],['Relationship',-70]])});
  check(!r.segments.some(s=>s.stage==='Dating'),'nothing inferred after a deeper stage on record');
  r=E('timelineRow')({...p1,stageHistory:H([['Dating',-50]]),origin:{how:'in person'}});
  check(r.segments[0].stage==='Crossed paths'&&r.segments[0].from===day(-100),'before the first change on record: crossed paths if you met in person');
  r=E('timelineRow')({...married,stage:'Separated',stageHistory:H([['Dating',-2900],['Married',-2000],['Separated',-300]])});
  check(r.segments[r.segments.length-1].stage==='Separated'&&r.end===E('TODAY()'),'separated: a segment of its own, running on');
  r=E('timelineRow')(divorced);
  check(r.closed&&r.end===day(-400)&&!r.segments.some(s=>s.stage==='Divorced'),'divorced: the bar stops there');

  console.log('met in person');
  r=E('timelineRow')({...p1,origin:{how:'in person'},contactLog:[{date:day(-20),type:'Saw her in person'},{date:day(-10),type:'Phone call'}]});
  check(r.markers.filter(m=>m.kind==='met').map(m=>m.date).sort().join()===[day(-100),day(-20)].join(),'each time you saw her, and the first meeting, are marked; calls are not');

  console.log('date labels');
  const T=E('tickText');
  check(T('2026-07-01',80,false)==='Jul 2026'&&T('2026-07-01',40,false)==='Jul'&&T('2026-01-01',40,false)==='Jan 2026'&&T('2026-07-01',20,false)==='07-26','room → "Jul 2026", less → "Jul", tight → "07-26"');
  const wide=E('monthTicks')('2015-01-01','2026-12-31',0.08,900).filter(t=>t.text);
  check(wide.length>2&&wide.every(t=>/^\d{4}$/.test(t.text)),'at the widest, just the year');

  console.log('the page');
  u=boot([married,p1,{...divorced,id:'d',name:'Dee'}]);await u.wait(400);
  await u.click(u.byText('button',/Insights/));await u.click(u.doc.querySelector('[data-open-timeline]'));await u.wait(300);
  await u.click(u.doc.querySelector('[data-period-key="all"]'));await u.wait(200);
  const hd=u.doc.querySelector('[data-sticky-header]');
  check(hd&&hd.style.position==='sticky'&&hd.style.top==='0px','the month scale stays at the top while you scroll');
  check(u.doc.querySelector('[data-labels]').style.position==='sticky','names stay on the left');
  check(!!u.doc.querySelector('[data-timeline-svg="header"] [data-tick-label]')&&!u.doc.querySelector('[data-timeline-svg="body"] [data-tick-label]'),'labels in the header only');
  check(!!u.doc.querySelector('[data-segment="Married"]')&&!!u.doc.querySelector('[data-legend-stage="Married"]'),'married drawn and in the key');
  check(!!u.doc.querySelector('[data-end-mark="Divorced"]'),'divorced: end mark');
  await u.click(u.byText('button',/Close timeline|×/)||u.doc.querySelector('[aria-label="Close timeline"]'));await u.wait(100);
  check([...u.doc.querySelectorAll('.stat-label')].some(e=>/Married/.test(e.textContent)),'home chart shows Married once someone is');
  check(!u.errs.length,'no runtime errors '+JSON.stringify(u.errs.slice(0,2)));

  console.log('dating a stage change');
  u=boot([{...p1,id:'e',name:'Eve',stage:'Relationship',stageHistory:H([['Dating',-60],['Relationship',-30]])}]);await u.wait(400);
  await u.click(u.byText('button',/Eve/));await u.wait(200);
  await u.click(editBtn(u));await u.wait(150);
  check(!u.doc.querySelector('[data-stage-since]'),'no date asked until the stage changes');
  const sel=[...u.doc.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value==='Married'));
  sel.value='Engaged';sel.dispatchEvent(new u.w.Event('change',{bubbles:true}));await u.wait(50);
  const since=u.doc.querySelector('[data-stage-since]');
  check(since&&since.value===E('TODAY()'),'stage changed: "Since" appears, today by default');
  u.type(since,day(-10));
  await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(200);
  let h=u.stored()[0].stageHistory;
  check(h[h.length-1].stage==='Engaged'&&h[h.length-1].date===day(-10),'saved with the date you gave');

  console.log('editing the history');
  await u.click(u.doc.querySelector('[data-edit-stage-history]'));await u.wait(100);
  const rows=u.doc.querySelectorAll('[data-stage-history-edit] [data-stage-row]');
  check(rows.length===3,'every change listed');
  const addSel=u.doc.querySelector('[data-stage-add] select');addSel.value='Talking Stage';addSel.dispatchEvent(new u.w.Event('change',{bubbles:true}));
  u.type(u.doc.querySelector('[data-stage-add] input'),day(-75));
  await u.click(u.byText('[data-stage-add] button',/Add/));
  u.type(u.doc.querySelector('[data-stage-row="Relationship"] input'),day(-35));
  await u.click(u.byText('[data-stage-history-edit] button',/^Save$/));await u.wait(200);
  h=u.stored()[0].stageHistory;
  check(h.map(x=>x.stage).join()==='Talking Stage,Dating,Relationship,Engaged'&&h[2].date===day(-35),'added a past stage and moved a date: saved in date order');
  await u.click(u.doc.querySelector('[data-edit-stage-history]'));await u.wait(100);
  await u.click(u.doc.querySelector('[aria-label="Remove Engaged"]'));
  await u.click(u.byText('[data-stage-history-edit] button',/^Save$/));await u.wait(200);
  check(u.stored()[0].stage==='Relationship','remove the latest: the stage is the last one left');
  check(!u.errs.length,'no runtime errors '+JSON.stringify(u.errs.slice(0,2)));

  console.log('the coaches never end a marriage by themselves');
  u=boot([{...married,id:'mm',name:'Mia',conversationDays:[{date:day(-200),headline:'x',points:[{id:'q',from:'she',point:'hi',date:day(-200)}]}]}],
    {apiKey:'sk',fetch:async()=>reply({interestLevel:10,vibe:'x',status:'s',recommendation:'r',nextSteps:[],flags:[],coachViews:[],dateNotes:[],isOver:true})});
  await u.wait(400);await u.click(u.byText('button',/Mia/));await u.wait(200);
  await u.click(u.byText('button',/Get the coaches' read/));await u.until(()=>u.stored()[0].coachRead);
  check(u.stored()[0].stage==='Married','read says "over": a marriage stays as it is');
  finished=true;
  done();
})().catch(e=>{console.error(e);process.exit(1)});
