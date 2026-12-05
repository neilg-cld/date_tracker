// Chat days are condensed to one sentence and at most three things worth
// remembering; the person page stays short, the detail moves to Full chat.
const {boot,check,done}=require('./harness');

const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const dayOffset=n=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)};

// A day as a long chat used to leave it: four section summaries stacked, and
// every section's notes.
function longDay(date,i){return {date,
  summary:'You talked about her week and work. She mentioned her sister. You discussed films. She asked about your weekend.',
  summaries:['You talked about her week and work.','She mentioned her sister.','You discussed films.','She asked about your weekend.'],
  sheShared:['Works as a nurse in Beaumont','Has a sister called Aoife','Likes Nolan films','Is tired after night shifts','Has a sister called Aoife (younger)'],
  iShared:['You told her about Manchester','You mentioned your job'],
  agreed:['Coffee on Saturday at 11'],
  facts:['Weather was bad','She said good morning'],
  points:Array.from({length:12},(_,k)=>({id:'pt'+i+'-'+k,from:k%2?'me':'she',point:'Line '+k+' of day '+i,date}))}}

function mkApi(behaviour={}){
  const calls=[];
  const reply=o=>({ok:true,status:200,json:async()=>({content:[{type:'text',text:JSON.stringify(o)}],stop_reason:'end_turn'})});
  const fetch=async(w,url,init)=>{const body=JSON.parse(init.body);const text=body.messages[0].content.map(b=>b.text||'').join('\n');
    if(/You are condensing his private record/.test(text)){
      calls.push(text);
      if(behaviour.fail)return {ok:false,status:529,json:async()=>({error:{type:'overloaded_error',message:'Overloaded'}})};
      const dates=[...text.matchAll(/^DAY (\d{4}-\d{2}-\d{2}|):/gm)].map(m=>m[1]);
      return reply({days:dates.map((d,k)=>({date:d,summary:'She opened up about night shifts and agreed to coffee Saturday.',
        remember:['Nurse in Beaumont, nights are draining','Sister Aoife','Coffee Saturday 11am','Likes Nolan films','Extra item that must be cut'],
        followUp:'Ask how the night shifts went'}))});
    }
    return reply({});
  };
  return {fetch,calls};
}
const person=(days,extra={})=>({id:'p1',name:'Test Contact',stage:'Talking Stage',dates:[],conversationDays:days,conversationLog:days.flatMap(d=>d.points),...extra});

(async()=>{
  // ===== 1. the person page stays short =====
  console.log('compact timeline');
  const days=Array.from({length:8},(_,i)=>longDay(dayOffset(-8+i),i));
  let api=mkApi();
  let u=boot([person(days)],{apiKey:'sk-test',fetch:api.fetch});await u.wait(400);
  await u.click(u.byText('button',/Test Contact/));await u.wait(200);
  const cards=[...u.root().querySelectorAll('[data-chat-day]')];
  check(cards.length===5&&/Show 3 earlier entries/.test(u.root().textContent),'only the latest 5 entries show, with "Show 3 earlier entries"');
  const c=cards[cards.length-1];
  check(/^[^.]*\.$/.test(c.querySelector('p').textContent.trim()),'each day shows one sentence, not the four stacked summaries');
  check(c.querySelectorAll('li').length<=3,'at most 3 highlights per day on the person page');
  check(!/She told you|You told her|Line 3 of day/.test(u.root().textContent.replace(/Full chat[\s\S]*/,'')),'the long note lists and message lines are not on the person page');
  await u.click(u.byText('button',/Show 3 earlier/));
  check(u.root().querySelectorAll('[data-chat-day]').length===8,'"Show earlier" brings back the rest');

  // ===== 2. Full chat holds everything =====
  console.log('full chat screen');
  await u.click(u.root().querySelectorAll('[data-chat-day]')[7]);
  const fs=await u.until(()=>u.doc.querySelector('[data-full-chat]'));
  check(!!fs&&/Chat with Test Contact/.test(fs.textContent),'tapping a day opens the Full chat screen');
  const firstDay=fs.querySelector('[data-full-day]');
  check(firstDay.getAttribute('data-full-day')===dayOffset(-1),'newest day first');
  check(/All notes from this day/.test(firstDay.textContent)&&/Works as a nurse in Beaumont/.test(firstDay.textContent),'all the original notes are still there');
  await u.click([...firstDay.querySelectorAll('button')].find(b=>/Show messages \(12 lines\)/.test(b.textContent)));
  check(/Line 11 of day 7/.test(firstDay.textContent),'and every message line');
  await u.click(u.byText('[data-full-chat] button',/^Done$/));
  check(!u.doc.querySelector('[data-full-chat]'),'Done closes it');

  // ===== 3. Tidy up condenses old long days =====
  console.log('tidy up');
  check(/8 chat days have long write-ups/.test(u.root().textContent),'old long days are flagged: "8 chat days have long write-ups"');
  await u.click(u.byText('[data-tidy] button',/Tidy up/));
  await u.until(()=>!u.doc.querySelector('[data-tidy]'),20000);
  const s=u.stored()[0];
  check(s.conversationDays.every(d=>d.condensed==='model'&&d.headline&&d.highlights.length<=3),'every day gets one sentence and at most 3 highlights');
  check(s.conversationDays.every(d=>d.sheShared.length===5&&d.points.length===12),'nothing underneath was deleted');
  check(api.calls.length===1,'8 days condensed in one request ('+api.calls.length+')');
  check(s.conversationDays.every(d=>!d.followUp)&&!/Next:/.test(u.root().textContent),'the chat record gives no advice: any follow-up the model returns is dropped, no "Next:" lines');
  check(!/followUp|next steps?/i.test(api.calls[0].replace(/give no advice and no next steps/i,'')),'the condense instructions no longer ask for follow-ups');

  // ===== 4. Nothing remembered twice =====
  console.log('no repeats across days');
  const w=u.w;
  const two=[{...longDay(dayOffset(-2),1),highlights:['Sister Aoife'],condensed:'model'},longDay(dayOffset(-1),2)];
  const api2=mkApi();w.fetch=(...a)=>api2.fetch(w,...a);
  const out=await w.condenseDays(two,[dayOffset(-1)],'Test Contact');
  check(/Already remembered from earlier days:\n- Sister Aoife/.test(api2.calls[0]),'earlier highlights are sent as "already remembered"');
  check(!out[1].highlights.includes('Sister Aoife')&&out[1].highlights.length===3,'and a repeat is dropped even if the model returns it ('+out[1].highlights.join(' | ')+')');
  check(out[0].highlights.join()==='Sister Aoife','days not asked for are left untouched');
  const many=Array.from({length:25},(_,i)=>longDay('2026-10-'+String(i+1).padStart(2,'0'),i));
  const api3=mkApi();w.fetch=(...a)=>api3.fetch(w,...a);
  await w.condenseDays(many,many.map(d=>d.date),'X');
  check(api3.calls.length===3,'25 days go in batches of 12 (3 requests)');

  // ===== 5. When the model is unavailable =====
  console.log('failure path');
  const api4=mkApi({fail:true});w.fetch=(...a)=>api4.fetch(w,...a);
  let err='';try{await w.condenseDays([longDay(dayOffset(-1),1)],[dayOffset(-1)],'X')}catch(e){err=e.code||e.message}
  check(!!err,'a failed condense call reports an error to the caller (who then shortens locally)');
  const local=w.condenseDayLocally(longDay(dayOffset(-1),1));
  check(local.headline==='You talked about her week and work.'&&local.highlights.length===3&&local.condensed==='local','local fallback: first sentence and 3 notes, marked for a proper tidy later');
  check(w.dayNeedsCondense(local)&&!w.dayNeedsCondense({...local,condensed:'model'}),'locally shortened days still count for Tidy up; model-condensed ones do not');

  // ===== 6. A move that combines two days marks the result for tidying =====
  const moved=w.moveConversationDay([{...longDay(dayOffset(-2),1),condensed:'model',headline:'a',highlights:[]},{...longDay(dayOffset(-1),2),condensed:'model',headline:'b',highlights:[]}],dayOffset(-1),dayOffset(-2));
  check(moved.length===1&&moved[0].condensed===false&&w.dayNeedsCondense(moved[0]),'a combined day is flagged for Tidy up');
  check(!u.errs.length,'no runtime errors '+JSON.stringify(u.errs.slice(0,2)));
  done();
})().catch(e=>{console.error(e);process.exit(1)});
