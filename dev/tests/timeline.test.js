// The lifetime timeline: a Gantt of every relationship, by start date,
// coloured by stage, with month lines, periods, zoom and a landscape PDF.
const {boot,check,done}=require('./harness');
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)};
const P=(id,name,start,stages,extra={})=>({id,name,dateMet:day(start),origin:{how:'app',app:'Hinge'},stage:stages[stages.length-1][0],
  stageHistory:stages.map(([s,x])=>({stage:s,date:day(x)})),dates:[],conversationDays:[],...extra});
const people=[
  P('old','Annette',-700,[['New match',-700],['Dating',-670],['Relationship',-600],['Ended',-420]],{endDate:day(-420),endDateSource:'manual',dates:[{id:'a',date:day(-670),status:'Completed'}]}),
  P('dom','Dominika',-80,[['New match',-80],['Talking Stage',-75],['Dating',-40]],{origin:{how:'app',app:'Bumble'},dates:[{id:'b',date:day(-40),status:'Completed'},{id:'c',date:day(5),status:'Upcoming'}]}),
  P('cla','Claire',-120,[['Talking Stage',-120],['Friend-zoned',-60]],{origin:{how:'in person',where:'Kaph'}}),
  P('rac','Rachel',-95,[['New match',-95],['Ended',-50]],{endDate:day(-50),endDateSource:'manual'}),
  P('hz','Hazel',-6,[['New match',-6]]),
  {id:'nod',name:'No dates',stage:'New match',dates:[]},
  {id:'oldend',name:'Old ended',stage:'Ended',dateMet:day(-60),endDate:day(-30),endDateSource:'manual',stageHistory:[],dates:[]},
];

(async()=>{
  let u=boot(people);await u.wait(400);
  const W=u.w;

  console.log('rows');
  const r=W.timelineRow(people[0]);
  check(r.start===day(-700)&&r.end===day(-420)&&r.closed,'a bar runs from the exact start to the exact end');
  check(JSON.stringify(r.segments.map(s=>s.stage))==='["New match","Dating","Relationship"]'&&r.segments[2].to===day(-420),'split into the stages it went through; Ended is where it stops, not a colour');
  check(W.timelineRow(people[4]).end===W.eval('TODAY()'),'a live one runs to today');
  check(W.timelineRow(people[6]).segments[0].stage===W.eval('TL_UNKNOWN'),'an ended record with no stage history is shown as "stage not recorded", not guessed');
  check(W.timelineRow(people[5])===null,'nobody without a date is drawn');
  check(W.timelineSource(people[2])==='In person · Kaph'&&W.timelineSource(people[1])==='Bumble','label source: the app, or where you met');
  const all=W.timelineRows(people,'2000-01-01',day(7),'all');
  check(all.map(x=>x.name).join(',')==='Annette,Claire,Rachel,Dominika,Old ended,Hazel','ordered by start date');
  check(W.timelineRows(people,'2000-01-01',day(7),'live').every(x=>!x.closed)&&W.timelineRows(people,'2000-01-01',day(7),'ended').every(x=>x.closed),'live and ended filters');

  console.log('periods and month lines');
  const w3=W.timelineWindow('3m',people);
  check(w3.from===W.addMonthsIso(W.eval('TODAY()'),-3)&&w3.to===day(7),'default window: the last 3 months, to a week ahead');
  check(W.timelineWindow('all',people).from===day(-700).slice(0,8)+'01','All starts at the month of the first relationship');
  check(W.timelineWindow('custom',people,{from:'2025-01-01',to:'2025-06-30'}).from==='2025-01-01','custom range');
  check(W.addMonthsIso('2026-03-31',-1)==='2026-02-28'&&W.addMonthsIso('2026-01-15',12)==='2027-01-15','month arithmetic clamps to the month end');
  const ticks=W.monthTicks('2026-01-10','2026-06-20',5,2000);
  check(ticks.map(t=>t.date).join(',')==='2026-02-01,2026-03-01,2026-04-01,2026-05-01,2026-06-01','a line at the 1st of every month');
  check(W.monthTicks('2020-01-01','2026-01-01',0.3,700).filter(t=>t.text).length<20,'labels thin out when months are narrow, lines stay');
  check(W.pinchZoom(1,100,300,1,10)===3&&W.pinchZoom(2,100,10,1,10)===1&&W.pinchZoom(1,100,5000,1,10)===10,'pinch: spread fingers × distance, within limits');

  console.log('the page');
  await u.click(u.byText('button',/Insights/));await u.wait(150);
  await u.click(u.doc.querySelector('[data-open-timeline]'));await u.wait(300);
  const page=u.doc.querySelector('[data-lifetime-timeline]');
  check(!!page&&page.className.includes('fixed')&&page.className.includes('inset-0'),'opens as a full page');
  check(u.doc.querySelector('[data-period-key="3m"]').getAttribute('aria-pressed')==='true','3 months selected by default');
  const labels=()=>[...u.doc.querySelectorAll('[data-label]')].map(b=>b.textContent);
  check(labels().join('|')==='ClaireIn person · Kaph|RachelHinge|DominikaBumble|Old endedNot recorded|HazelHinge','last 3 months: who overlaps it, by start date, name and source on each label');
  check(!labels().some(l=>/Annette/.test(l)),'someone over before the period is not shown');
  check(u.doc.querySelectorAll('[data-timeline-svg] [data-month-line]').length>=3,'month lines drawn');
  check(!!u.doc.querySelector('[data-today-line]'),'today marked');
  check(!!u.doc.querySelector('[data-segment="Friend-zoned"]')&&!u.doc.querySelector('[data-segment="Ended"]'),'colour coded by stage; no "Ended" bar');
  check(!!u.doc.querySelector('[data-marker="upcoming"]')&&!!u.doc.querySelector('[data-marker="date"]'),'dates and booked dates marked on the bars');
  check(/1 with no dates not shown/.test(page.textContent),'says who is left out for having no dates');
  await u.click(u.doc.querySelector('[data-period-key="2y"]'));await u.wait(150);
  check(labels()[0].startsWith('Annette'),'2 years: earlier relationships appear, still by start date');
  await u.click(u.doc.querySelector('[data-show-key="live"]'));await u.wait(150);
  check(labels().every(l=>!/Annette|Rachel|Old ended/.test(l))&&labels().length===3,'Live only');
  await u.click(u.doc.querySelector('[data-show-key="all"]'));
  await u.click(u.doc.querySelector('[data-period-key="custom"]'));await u.wait(150);
  const [fromI,toI]=u.doc.querySelectorAll('[data-custom-range] input');
  u.type(fromI,day(-720));u.type(toI,day(-600));await u.wait(150);
  check(labels().length===1&&labels()[0].startsWith('Annette'),'custom dates filter the chart');

  console.log('zoom');
  await u.click(u.doc.querySelector('[data-period-key="3m"]'));await u.wait(150);
  const width=()=>Number(u.doc.querySelector('[data-scroller] svg').getAttribute('width'));
  const w0=width();
  check(u.doc.querySelector('[data-zoom-out]').disabled,'cannot zoom out past the whole period');
  await u.click(u.doc.querySelector('[data-zoom-in]'));await u.wait(100);
  check(Math.abs(width()/w0-1.5)<0.01,'zoom in widens the chart (scroll sideways to move)');
  await u.click(u.doc.querySelector('[data-zoom-fit]'));await u.wait(100);
  check(width()===w0,'Fit goes back to the whole period');
  check(u.doc.querySelector('[data-scroller]').style.touchAction==='pan-x pan-y','the page itself does not zoom on a pinch, the chart does');

  console.log('pdf');
  let printed=0;u.w.print=()=>{printed++};
  await u.click(u.doc.querySelector('[data-export-pdf]'));await u.wait(150);
  check(printed===1,'PDF opens the print screen (Save as PDF)');
  const host=u.doc.getElementById('sp-print-host');
  check(host&&!host.closest('#root')&&host.querySelector('#sp-print svg'),'the PDF page sits outside the app, holding the chart');
  check(/size:A4 landscape/.test(u.doc.getElementById('sp-print-style').textContent),'A4 landscape');
  check(/Claire/.test(host.textContent)&&/In person · Kaph/.test(host.textContent),'names and sources drawn into the PDF');
  const many=Array.from({length:40},(_,i)=>P('m'+i,'P'+i,-30-i,[['New match',-30-i]]));
  u=boot(many);await u.wait(400);
  await u.click(u.byText('button',/Insights/));await u.click(u.doc.querySelector('[data-open-timeline]'));await u.wait(300);
  check(u.doc.querySelector('#sp-print').getAttribute('data-print-pages')==='3','long lists run over several pages (40 rows → 3)');

  console.log('open her page');
  await u.click(u.doc.querySelector('[data-label="m5"]'));await u.wait(250);
  check(!u.doc.querySelector('[data-lifetime-timeline]')&&/P5/.test(u.root().querySelector('h2').textContent),'tapping a name opens her page');
  check(!u.errs.length,'no runtime errors '+JSON.stringify(u.errs.slice(0,2)));
  done();
})().catch(e=>{console.error(e);process.exit(1)});
