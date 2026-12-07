// 4.4: what he wants is a set of outcomes (pick several = it depends), and
// Settings knows his sex and who he dates, for pronouns everywhere.
const {boot,check,done}=require('./harness');
let finished=false;process.on('exit',()=>{if(!finished){console.log('FAIL test ended early');process.exitCode=1}});
const reply=o=>({ok:true,status:200,json:async()=>({content:[{type:'text',text:JSON.stringify(o)}],stop_reason:'end_turn'})});
const COACH={interestLevel:50,vibe:'x',status:'s',recommendation:'r',nextSteps:[],flags:[],coachViews:[],dateNotes:[]};
const person=(extra={})=>({id:'p1',name:'Test Match',stage:'Talking Stage',dateMet:'2026-11-01',dates:[],conversationDays:[],...extra});
const prefs=o=>({'rt:prefs':JSON.stringify({updatedAt:'2026-12-01T00:00:00Z',...o})});
const openSettings=async u=>{await u.click(u.doc.querySelector('[aria-label="Settings"]'));await u.until(()=>u.doc.querySelector('[data-objective-panel]'));};
const closeSettings=async u=>{const h=u.byText('h3',/Settings/);await u.click(h.parentElement.querySelector('button'));await u.wait(150);};

(async()=>{
  console.log('the options');
  let u=boot([]);await u.wait(300);const W=u.w;
  const I=W.eval('INTENTIONS');
  check(!I.some(i=>/seeing what/i.test(i.label))&&!I.some(i=>/open to serious/i.test(i.label)),'"Seeing what\'s there" and "Open to serious" are gone: ticking several says it');
  check(I.filter(i=>!i.solo).map(i=>i.label).join('|')==='Something casual|Ongoing, no labels|A relationship|A life partner','four outcomes, lightest to most committed');
  check(I.filter(i=>i.solo).map(i=>i.key).join()==='friendship,winding_down','two that only describe one person');
  const N=W.eval('normaliseIntentions');
  check(N(['partner','casual']).join()==='casual,partner','several outcomes kept, in order');
  check(N(['casual','friendship']).join()==='friendship','"just friends" stands alone');
  check(W.eval('intentionsLabel')(['relationship','partner'])==='A relationship or a life partner','read as one phrase');
  const L=W.eval('LEGACY_INTENTIONS');
  check(N(null,'undecided').length===4&&N(null,'open_serious').join()==='ongoing,relationship'&&N(null,'longterm').join()==='partner'&&N(null,'shortterm').join()==='casual','old single choices carried over');

  console.log('Settings: several at once, and an old setting carried over');
  u=boot([person()],{local:prefs({objective:'open_serious'})});await u.wait(400);
  check(u.w.eval('Prefs').get().objectives.join()==='ongoing,relationship','"Open to serious" from before becomes ongoing + a relationship');
  await openSettings(u);
  const on=k=>u.doc.querySelector('[data-objective-panel] [data-intention-key="'+k+'"]').getAttribute('aria-pressed')==='true';
  check(on('ongoing')&&on('relationship')&&!on('casual'),'shown ticked in Settings');
  check(!u.doc.querySelector('[data-objective-panel] [data-intention-key="friendship"]'),'no "just friends" as a default');
  await u.click(u.doc.querySelector('[data-objective-panel] [data-intention-key="partner"]'));
  await u.click(u.doc.querySelector('[data-objective-panel] [data-intention-key="ongoing"]'));
  check(JSON.parse(u.w.localStorage.getItem('rt:prefs')).objectives.join()==='relationship,partner','tick and untick: saved');
  check(/it depends on her/.test(u.doc.querySelector('[data-objective-panel]').textContent),'says what more than one means');
  await u.click(u.doc.querySelector('[data-objective-panel] [data-intention-key="relationship"]'));
  await u.click(u.doc.querySelector('[data-objective-panel] [data-intention-key="partner"]'));
  check(u.w.eval('Prefs').get().objectives.length===0,'untick everything: not set (an old choice does not come back)');
  await u.click(u.doc.querySelector('[data-objective-panel] [data-intention-key="relationship"]'));
  await u.click(u.doc.querySelector('[data-objective-panel] [data-intention-key="partner"]'));
  await closeSettings(u);

  console.log('the coaches');
  const prompts=[];
  u=boot([person()],{apiKey:'sk',local:prefs({objectives:['casual','relationship']}),fetch:async(w,url,init)=>{prompts.push(JSON.parse(init.body).messages[0].content.map(b=>b.text||'').join('\n'));return reply(COACH);}});
  await u.wait(400);await u.click(u.byText('button',/Test Match/));await u.wait(200);
  await u.click(u.byText('[data-next-up] button',/Get the coaches' read/));await u.until(()=>prompts.length);
  check(/Something casual \(Chemistry.*\); A relationship \(Exclusive/.test(prompts[0]),'both outcomes sent, with what each means');
  check(/depends on the woman\. Judge from her profile/.test(prompts[0]),'told to judge which one she fits');
  check(!/WHO IS WHO/.test(prompts[0]),'a man dating a woman: no pronoun note needed');
  // her own setting
  await u.click(u.byText('button',/^\s*(Edit|Set it)\s*$/));await u.wait(100);
  await u.click(u.doc.querySelector('[data-intention-picker] [data-intention-key="partner"]'));
  await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(150);
  const mr=u.stored()[0].myRead;
  check(Array.isArray(mr.intentions)&&mr.intentions.join()==='partner'&&mr.intention==='','her own setting saved as a list');
  check(/A life partner/.test(u.doc.querySelector('[data-objective]').textContent)&&u.doc.querySelector('[data-objective]').getAttribute('data-objective')==='own','shown as set for her');
  await u.click(u.byText('[data-next-up] button',/Refresh/));await u.until(()=>prompts.length===2);
  check(/set for her specifically\): A life partner/.test(prompts[1])&&!/depends on the woman/.test(prompts[1]),'the coaches get her setting');
  // an old record with a single choice
  u=boot([person({myRead:{intention:'friendship'}})],{local:prefs({objectives:['relationship']})});await u.wait(400);
  await u.click(u.byText('button',/Test Match/));await u.wait(200);
  check(/Just friends/.test(u.doc.querySelector('[data-objective]').textContent),'an old per-person choice still shows');
  check(!u.errs.length,'no runtime errors '+JSON.stringify(u.errs.slice(0,2)));

  console.log('who you are, who you date');
  u=boot([]);await u.wait(300);
  await openSettings(u);
  const pressed=(sel,re)=>[...u.doc.querySelectorAll(sel+' button')].find(b=>re.test(b.textContent)).getAttribute('aria-pressed')==='true';
  check(pressed('[data-user-sex]',/^Man$/)&&pressed('[data-seeking]',/^Women$/),'defaults: a man dating women');
  await u.click(u.byText('[data-seeking] button',/^Men$/));
  check(JSON.parse(u.w.localStorage.getItem('rt:prefs')).seeking==='men','saved, and synced with the other settings');
  check(/his page/.test(u.doc.querySelector('[data-objective-panel]').textContent),'Settings text follows: "his page"');
  await closeSettings(u);
  await u.click(u.byText('button',/^\s*Add\s*$/));await u.wait(150);
  await u.click(u.doc.querySelector('[data-rating=physical] button[aria-label="3 stars"]'));
  await u.click(u.doc.querySelector('[data-rating=profile] button[aria-label="3 stars"]'));
  const fi=u.doc.querySelector('[data-first-impressions]');
  check(/From his photos/.test(fi.textContent)&&/His bio, prompts and what he put across/.test(fi.textContent)&&/Something different with him/.test(fi.textContent),'adding someone: pronouns are his');
  check(!u.doc.querySelector('[data-sex-picker]'),'dating only men: not asked each time');
  await u.click(u.byText('button',/^\s*Cancel\s*$/));

  console.log('dating both');
  const p2=[];
  u=boot([person({sex:'female'})],{apiKey:'sk',local:prefs({seeking:'both',userSex:'woman'}),fetch:async(w,url,init)=>{p2.push(JSON.parse(init.body).messages[0].content.map(b=>b.text||'').join('\n'));return reply(COACH);}});
  await u.wait(400);
  await u.click(u.byText('button',/^\s*Add\s*$/));await u.wait(150);
  check(!!u.doc.querySelector('[data-first-impressions] [data-sex-picker]'),'dating both: asked whether each new person is a man or a woman');
  u.type(u.doc.querySelector('input[autocomplete="off"]'),'Sam');
  await u.click(u.doc.querySelector('[data-rating=physical] button[aria-label="3 stars"]'));
  await u.click(u.doc.querySelector('[data-rating=profile] button[aria-label="3 stars"]'));
  await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(200);
  check(!u.stored().some(p=>p.name==='Sam')&&/man or a woman/.test(u.root().textContent),'not saved until chosen');
  await u.click(u.byText('[data-first-impressions] [data-sex-picker] button',/^Man$/));
  check(/From his photos/.test(u.doc.querySelector('[data-first-impressions]').textContent),'choosing Man switches the wording at once');
  await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(300);
  const sam=u.stored().find(p=>p.name==='Sam');
  check(sam&&sam.sex==='male','saved as a man');
  await u.until(()=>p2.length);   // the first read starts by itself
  check(/WHO IS WHO/.test(p2[0])&&/the reader is a woman and the person being dated is a man/.test(p2[0])&&/"he", "him", "his"/.test(p2[0]),'the coaches are told: a woman dating a man, use he/him');
  check(/adapt it to a woman dating a man/.test(p2[0]),'and to adapt advice written for men');
  // edit: sex changeable
  await u.click([...u.root().querySelectorAll('button')].find(b=>b.querySelector('svg')&&b.className.includes('p-1.5')));await u.wait(150);
  check(!!u.doc.querySelector('[data-sex-picker]'),'dating both: sex can be changed under Edit');
  check(u.w.eval('PN')({sex:'male'}).her_==='his'&&u.w.eval('PN')({sex:'female'}).her==='her','pronoun sets');
  // existing records are women
  check(u.stored().find(p=>p.id==='p1').sex==='female'&&u.w.eval('backfillPerson')({id:'x',name:'x'}).sex==='female','everyone recorded before is a woman');
  check(!u.errs.length,'no runtime errors '+JSON.stringify(u.errs.slice(0,2)));

  console.log('screenshots');
  const blocks=[];
  u=boot([],{apiKey:'sk',local:prefs({seeking:'men'}),fetch:async(w,url,init)=>{blocks.push(JSON.parse(init.body).messages[0].content);return reply({});}});await u.wait(300);
  await u.w.eval('callVision')([{type:'text',text:'read this'}],100);
  check(blocks[0].some(b=>/WHO IS WHO/.test(b.text||'')&&/being dated is a man/.test(b.text)),'screenshot readers are told who is who from Settings');
  finished=true;
  done();
})().catch(e=>{console.error(e);process.exit(1)});
