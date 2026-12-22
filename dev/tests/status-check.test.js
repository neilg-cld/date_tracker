// 4.9: the app asks where it stands when contact stops; unsettled statuses
// (gone quiet, leaving it open, on hold) live on the timeline until it ends;
// highlight lines written by the AI from the record and his notes.
const {boot,check,done}=require('./harness');
let finished=false;process.on('exit',()=>{if(!finished){console.log('FAIL test ended early');process.exitCode=1}});
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)};
const H=list=>list.map(([stage,n])=>({stage,date:day(n)}));
const chat=n=>({date:day(n),headline:'Chat about her week',points:[{id:'c'+n,from:'she',point:'hi',date:day(n)}]});
const reply=o=>({ok:true,status:200,json:async()=>({content:[{type:'text',text:JSON.stringify(o)}],stop_reason:'end_turn'})});
const P=(id,name,extra={})=>({id,name,stage:'Dating',dateMet:day(-90),stageHistory:H([['New match',-90],['Dating',-60]]),
  dates:[{id:'d1',date:day(-60),status:'Completed',chemistry:2,connection:3,intimacy:4,notes:'Nice walk, no real spark'}],conversationDays:[chat(-35)],...extra});
const open=async(u,name)=>{await u.click(u.byText('button',new RegExp(name)));await u.wait(200);};

(async()=>{
  let u=boot([]);await u.wait(300);const SC=p=>u.w.eval('statusCheck')(p);
  console.log('when to ask');
  check(SC(P('a','A'))&&SC(P('a','A')).kind==='quiet','35 days without contact, nothing booked: ask');
  check(!SC(P('a','A',{conversationDays:[chat(-10)]})),'10 days: not yet');
  check(!SC(P('a','A',{dates:[{date:day(5),status:'Upcoming'}]})),'a date booked: no');
  check(!SC(P('a','A',{stage:'Married'}))&&!SC(P('a','A',{stage:'Ended'}))&&!SC(P('a','A',{stage:'Friend-zoned'})),'married, ended, friends: no');
  check(!SC(P('a','A',{statusCheckedAt:day(-5)}))&&!!SC(P('a','A',{statusCheckedAt:day(-15)})),'answered "still on": asks again after a fortnight');
  const quiet=P('a','A',{stage:'Leaving it open',stageHistory:H([['Dating',-60],['Leaving it open',-35]])});
  check(!SC(quiet),'leaving it open for 5 weeks: left alone');
  check(SC({...quiet,stageHistory:H([['Dating',-120],['Leaving it open',-70]]),conversationDays:[chat(-75)]}).kind==='still','leaving it open, two months on and still nothing: asks again');

  console.log('answering');
  u=boot([P('a','Aoife')]);await u.wait(400);
  check(!!u.doc.querySelector('[data-status-due]'),'home card: "update status"');
  await open(u,'Aoife');
  const card=u.doc.querySelector('[data-status-check="quiet"]');
  check(card&&/No contact recorded for 35 days/.test(card.textContent),'her page asks where it stands');
  check(['keep','Gone quiet','Leaving it open','On hold','ghosted','over'].every(k=>card.querySelector('[data-status-choice="'+k+'"]')),'still on, gone quiet, leaving it open, on hold, ghosted, over');
  await u.click(card.querySelector('[data-status-choice="Leaving it open"]'));await u.wait(200);
  let p=u.stored()[0];
  check(p.stage==='Leaving it open'&&p.stageHistory[p.stageHistory.length-1].date===day(-35),'leaving it open, from the last contact');
  check(!u.doc.querySelector('[data-status-check]'),'answered: the question goes');
  const r=u.w.eval('timelineRow')(p);
  check(!r.closed&&r.end===u.w.eval('TODAY()')&&r.segments[r.segments.length-1].stage==='Leaving it open'&&r.segments[r.segments.length-1].from===day(-35),'on the timeline from the last contact, running until it ends');
  check(u.w.eval('ruleHighlightLine')(p)==='1 date, door left open','Highlights line follows');
  check(/Respect that/.test(u.w.eval('buildCoachContext')(p)),'the coaches are told not to push him to chase');
  // ghosted
  u=boot([P('b','Bea')]);await u.wait(400);await open(u,'Bea');
  await u.click(u.doc.querySelector('[data-status-choice="ghosted"]'));await u.wait(200);
  p=u.stored()[0];
  check(p.stage==='Ended'&&p.endReason==='Ghosted'&&p.endDate===day(-35)&&p.endDateSource==='auto','ghosted: over, dated by the last contact');
  check(u.w.eval('ruleHighlightLine')(p)==='1 date, then ghosted','and its line');
  // still on
  u=boot([P('c','Cara')]);await u.wait(400);await open(u,'Cara');
  await u.click(u.doc.querySelector('[data-status-choice="keep"]'));await u.wait(200);
  check(u.stored()[0].stage==='Dating'&&u.stored()[0].statusCheckedAt===u.w.eval('TODAY()')&&!u.doc.querySelector('[data-status-check]'),'still on: stage kept, asked again in a fortnight');
  check(!u.errs.length,'no runtime errors '+JSON.stringify(u.errs.slice(0,2)));

  console.log('highlight lines from the AI');
  const calls=[];let answer=null;
  const fetch=async(w,url,init)=>{const t=JSON.parse(init.body).messages[0].content.map(b=>b.text||'').join('\n');calls.push(t);
    const ids=[...t.matchAll(/PERSON id=(\S+)/g)].map(m=>m[1]);
    return reply(answer||{lines:ids.map(id=>({id,line:id==='long'?'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen':'One walk, no spark, still friendly'}))});};
  const people=[P('a','Aoife',{notes:'Lovely but no spark. She moved to Cork in the summer.'}),P('long','Long'),
    P('own','Own',{highlight:'My own words'}),P('hid','Hidden',{hideFromHighlights:true})];
  u=boot(people,{apiKey:'sk',fetch});await u.wait(400);
  await u.click(u.byText('button',/Insights/));await u.click(u.doc.querySelector('[data-open-highlights]'));
  await u.until(()=>u.stored().find(x=>x.id==='a').highlightAI,8000);await u.wait(150);
  check(calls.length===1,'one call for everyone who needs a line');
  const sent=calls[0];
  check(/PERSON id=a/.test(sent)&&/PERSON id=long/.test(sent)&&!/PERSON id=own/.test(sent)&&!/PERSON id=hid/.test(sent),'not sent: anyone with his own line, or left out of Highlights');
  check(/His notes: Lovely but no spark\. She moved to Cork/.test(sent)&&/Nice walk, no real spark/.test(sent)&&/chemistry 2\/5/.test(sent),'his notes, date write-ups and chemistry go in');
  check(!/intimacy/i.test(sent),'the intimacy rating does not');
  check(/Never more than 15/.test(sent)&&/Discreet/.test(sent),'told: brief, 15 words at most, discreet');
  const ai=u.stored().find(x=>x.id==='a').highlightAI;
  check(ai.line==='One walk, no spark, still friendly'&&!!ai.basis,'saved with a fingerprint of what it was written from');
  check(u.stored().find(x=>x.id==='long').highlightAI.line.split(' ').length===15,'over 15 words: cut to 15');
  const names=[];for(let k=0;k<3;k++){names.push(u.doc.querySelector('[data-highlight-line]').textContent);const n=u.doc.querySelector('[data-highlight-next]');if(n&&!n.disabled){await u.click(n);await u.wait(40);}}
  check(names.includes('One walk, no spark, still friendly')&&names.includes('My own words'),'shown on the cards; his own line still wins');
  // reopen: nothing new, no call
  await u.click(u.doc.querySelector('[aria-label="Close highlights"]'));await u.wait(100);
  await u.click(u.byText('button',/Insights/));await u.click(u.doc.querySelector('[data-open-highlights]'));await u.wait(400);
  check(calls.length===1,'nothing changed: no new call');
  // the record moves on: the old line is not shown, and it is rewritten
  const moved={...u.stored().find(x=>x.id==='a'),stage:'Ended',endReason:'Moved away',endDate:day(-20),endDateSource:'manual'};
  check(u.w.eval('highlightLine')(moved)!=='One walk, no spark, still friendly'&&u.w.eval('highlightLine')(moved)==='1 date, then she moved away','record changed: the old AI line is not shown; the rule line stands in');
  check(u.w.eval('needsHighlightAI')(moved),'and it is due a new one');
  // no key: no call, rule lines
  const c2=[];u=boot([P('a','Aoife')],{fetch:async()=>{c2.push(1);return reply({})}});await u.wait(400);
  await u.click(u.byText('button',/Insights/));await u.click(u.doc.querySelector('[data-open-highlights]'));await u.wait(300);
  check(!c2.length&&u.doc.querySelector('[data-highlight-line]').textContent==='1 date so far','no API key: rule lines, no call');
  check(!u.errs.length,'no runtime errors '+JSON.stringify(u.errs.slice(0,2)));
  finished=true;
  done();
})().catch(e=>{console.error(e);process.exit(1)});
