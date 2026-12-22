// 4.7: stages built by hand with dates, held inside the start and end, and
// leaving someone out of Highlights.
const {boot,check,done}=require('./harness');
let finished=false;process.on('exit',()=>{if(!finished){console.log('FAIL test ended early');process.exitCode=1}});
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)};
const H=list=>list.map(([stage,n])=>({stage,date:day(n)}));
const chat=n=>({date:day(n),headline:'x',points:[{id:'c'+n,from:'she',point:'hi',date:day(n)}]});
const editBtn=u=>[...u.root().querySelectorAll('button')].find(b=>b.querySelector('svg')&&b.className.includes('p-1.5')&&!/Delete/.test(b.getAttribute('aria-label')||''));
const sel=(u,el,v)=>{el.value=v;el.dispatchEvent(new u.w.Event('change',{bubbles:true}))};

(async()=>{
  console.log('building stages for someone live');
  let u=boot([{id:'a',name:'Aoife',stage:'New match',dateMet:day(-100),stageHistory:[],dates:[],conversationDays:[chat(-95)]}]);
  await u.wait(400);await u.click(u.byText('button',/Aoife/));await u.wait(200);
  const b=u.doc.querySelector('[data-edit-stage-history]');
  check(b&&/Build stages/.test(b.textContent),'no stages yet: "Build stages" is there');
  await u.click(b);await u.wait(100);
  check(/Started .* still going/.test(u.doc.querySelector('[data-stage-bounds]').textContent),'shows the start, and that it is still going');
  const add=async(stage,n)=>{sel(u,u.doc.querySelector('[data-stage-add] select'),stage);u.type(u.doc.querySelector('[data-stage-add] input'),day(n));await u.wait(30);};
  await add('Talking Stage',-120);
  check(/Before it started/.test(u.doc.querySelector('[data-stage-add]').textContent)&&u.byText('[data-stage-add] button',/Add/).disabled,'a date before the start is refused');
  await add('Talking Stage',5);
  check(/In the future/.test(u.doc.querySelector('[data-stage-add]').textContent),'a date in the future is refused');
  await add('Dating',-60);await u.click(u.byText('[data-stage-add] button',/Add/));
  await add('Talking Stage',-90);await u.click(u.byText('[data-stage-add] button',/Add/));
  await add('Relationship',-20);await u.click(u.byText('[data-stage-add] button',/Add/));
  check(![...u.doc.querySelectorAll('[data-stage-add] option')].some(o=>/Ended|Divorced|Annulled/.test(o.value)),'how it ended is not a stage here (set under Edit)');
  // break one, Save refuses
  u.type(u.doc.querySelector('[data-stage-row="Dating"] input'),day(-150));await u.wait(30);
  check(!!u.doc.querySelector('[data-stage-problem]')&&u.doc.querySelector('[data-stage-save]').disabled,'a stage moved outside: flagged, and Save is off');
  u.type(u.doc.querySelector('[data-stage-row="Dating"] input'),day(-60));await u.wait(30);
  await u.click(u.doc.querySelector('[data-stage-save]'));await u.wait(200);
  let p=u.stored()[0];
  check(p.stageHistory.map(h=>h.stage).join()==='Talking Stage,Dating,Relationship'&&p.stage==='Relationship'&&p.stagesManual===true,'saved in date order; the stage is the latest');
  const r=u.w.eval('timelineRow')(p);
  check(r.segments.map(s=>s.stage).join()==='New match,Talking Stage,Dating,Relationship'&&r.segments[1].from===day(-90),'the timeline follows them exactly');
  check(!u.w.eval('timelineRow')({...p,stageHistory:H([['Dating',-60]]),conversationDays:[chat(-95)]}).segments.some(s=>s.stage==='Talking Stage'),'built by hand: nothing filled in from chats');
  check(u.doc.querySelector('[data-edit-stage-history]').textContent.trim()==='Edit stages','then "Edit stages"');

  console.log('an ended relationship');
  u=boot([{id:'e',name:'Eve',stage:'Divorced',dateMet:day(-3000),endDate:day(-400),endDateSource:'manual',
    stageHistory:H([['Dating',-2900],['Married',-2000],['Divorced',-400]]),dates:[]}]);
  await u.wait(400);await u.click(u.byText('button',/^\s*All\s*$/));await u.wait(100);await u.click(u.byText('button',/Eve/));await u.wait(200);
  await u.click(u.doc.querySelector('[data-edit-stage-history]'));await u.wait(100);
  check(/Divorced/.test(u.doc.querySelector('[data-stage-bounds]').textContent)&&/between these dates/.test(u.doc.querySelector('[data-stage-bounds]').textContent),'shows start and end, and that stages sit between them');
  check(u.doc.querySelectorAll('[data-stage-row]').length===2&&!!u.doc.querySelector('[data-stage-end-row]'),'the end shows as the last line, not editable here');
  await add('Separated',-300);
  check(/After it ended/.test(u.doc.querySelector('[data-stage-add]').textContent),'a stage after the end is refused');
  await add('Separated',-600);await u.click(u.byText('[data-stage-add] button',/Add/));
  await add('Engaged',-2200);await u.click(u.byText('[data-stage-add] button',/Add/));
  await u.click(u.doc.querySelector('[data-stage-save]'));await u.wait(200);
  p=u.stored()[0];
  check(p.stageHistory.map(h=>h.stage).join()==='Dating,Engaged,Married,Separated,Divorced'&&p.stageHistory[4].date===day(-400)&&p.stage==='Divorced','saved, still closed by the divorce on its date');
  const er=u.w.eval('timelineRow')(p);
  check(er.closed&&er.end===day(-400)&&er.segments[er.segments.length-1].stage==='Separated'&&er.segments.every(s=>s.from>=day(-3000)&&s.to<=day(-400)),'every bar segment inside start and end');

  console.log('ending it under Edit');
  u=boot([{id:'f',name:'Fran',stage:'Dating',dateMet:day(-100),stageHistory:H([['Dating',-80]]),dates:[]}]);
  await u.wait(400);await u.click(u.byText('button',/Fran/));await u.wait(200);
  await u.click(editBtn(u));await u.wait(150);
  const st=[...u.doc.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value==='Married'));
  sel(u,st,'Ended');await u.wait(50);
  check(!u.doc.querySelector('[data-stage-since]'),'ending it: no "Since" — the end date dates it');
  const endInput=[...u.doc.querySelectorAll('input[type=date]')].find(i=>/End date/.test((i.closest('label')||{}).textContent||''));
  u.type(endInput,day(-30));
  await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(200);
  p=u.stored()[0];
  check(p.stage==='Ended'&&p.stageHistory[p.stageHistory.length-1].date===day(-30),'the Ended stage takes the end date');

  console.log('leaving someone out of Highlights');
  await u.click(editBtn(u));await u.wait(150);
  const box=u.doc.querySelector('[data-hide-highlights] input');
  check(!!box&&!box.checked,'a switch on the edit screen, off by default');
  await u.click(box);await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(200);
  check(u.stored()[0].hideFromHighlights===true,'saved');
  check(u.w.eval('highlightCards')(u.stored()).length===0,'left out of Highlights');
  check(u.w.eval('highlightCards')([{...u.stored()[0],hideFromHighlights:false}]).length===1,'switched back: shown again');
  check(!u.errs.length,'no runtime errors '+JSON.stringify(u.errs.slice(0,2)));
  finished=true;
  done();
})().catch(e=>{console.error(e);process.exit(1)});
