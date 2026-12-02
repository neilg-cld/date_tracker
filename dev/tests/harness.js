const fs=require('fs');const {JSDOM,VirtualConsole}=require('jsdom');
exports.boot=function(seed,opts={}){
  const html=fs.readFileSync(opts.file||'dist.html','utf8');
  const errs=[];const vc=new VirtualConsole();
  vc.on('jsdomError',e=>{if(!/Could not load img: "https:\/\/neilg-cld|navigation to another Document|Not implemented: (window.scrollTo|HTMLCanvasElement)/.test(e.message))errs.push(e.message)});
  vc.on('error',m=>errs.push(String(m)));
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,resources:opts.resources,url:'https://neilg-cld.github.io/date_tracker/',virtualConsole:vc,
    beforeParse(w){
      Object.defineProperty(w,'navigator',{value:{userAgent:opts.ua||'Mozilla/5.0 (Linux; Android 14)',language:'en-IE',onLine:true,clipboard:{writeText:async()=>{}}},configurable:true});
      w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});
      w.fetch=opts.fetch?((...a)=>opts.fetch(w,...a)):async()=>({ok:false,status:599,json:async()=>({}),text:async()=>''});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};
      w.URL.createObjectURL=f=>f.__dataUrl||'data:,';w.URL.revokeObjectURL=()=>{};
      if(opts.apiKey)w.localStorage.setItem('anthropic-api-key',opts.apiKey);
      if(seed)w.localStorage.setItem('rt:people-list',JSON.stringify(seed));
      Object.entries(opts.local||{}).forEach(([k,v])=>w.localStorage.setItem(k,v));
      // jsdom has no Web Crypto subtle or compression streams: plug in Node's real
      // implementations (the same standard browsers implement), never a fake.
      const nc=require('crypto').webcrypto;
      if(!w.crypto.subtle)Object.defineProperty(w.crypto,'subtle',{value:nc.subtle,configurable:true});
      if(opts.compression!==false){w.CompressionStream=globalThis.CompressionStream;w.DecompressionStream=globalThis.DecompressionStream;}
    }});
  const w=dom.window,doc=w.document;
  const root=()=>doc.getElementById('root');
  const wait=ms=>new Promise(r=>setTimeout(r,ms||60));
  const byText=(sel,re)=>[...root().querySelectorAll(sel)].find(e=>re.test(e.textContent));
  async function click(el){if(!el)throw new Error('click: element not found');el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));await wait();}
  const stored=()=>JSON.parse(w.localStorage.getItem('rt:people-list'));
  async function until(fn,ms=20000){const t=Date.now();while(Date.now()-t<ms){const v=fn();if(v)return v;await wait(100)}throw new Error('until: timed out')}
  function setFiles(input,files){Object.defineProperty(input,'files',{value:files,configurable:true});input.dispatchEvent(new w.Event('change',{bubbles:true}))}
  function type(el,val){const proto=el.tagName==='TEXTAREA'?w.HTMLTextAreaElement.prototype:w.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,val);el.dispatchEvent(new w.Event('input',{bubbles:true}))}
  return {dom,w,doc,root,wait,byText,click,stored,errs,until,setFiles,type};
};
let fails=0,passes=0;
exports.check=(cond,msg)=>{if(cond){passes++;console.log('  ok  ',msg)}else{fails++;console.log('  FAIL',msg)}};
exports.done=()=>{console.log(`\n${passes} passed, ${fails} failed`);process.exit(fails?1:0)};
