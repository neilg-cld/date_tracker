const fs=require('fs');const {JSDOM,VirtualConsole}=require('jsdom');
const html=fs.readFileSync(process.argv[2]||'dist.html','utf8');
const errs=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/navigation to another Document/.test(e.message))errs.push(e.message)});vc.on('error',m=>errs.push(String(m)));
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://neilg-cld.github.io/date_tracker/',virtualConsole:vc,
 beforeParse(w){Object.defineProperty(w,'navigator',{value:{userAgent:'Mozilla/5.0 (Linux; Android 14)',language:'en-IE',onLine:true,serviceWorker:undefined,clipboard:{writeText:async()=>{}}},configurable:true});
  w.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});
  w.fetch=async()=>({ok:false,status:599,json:async()=>({}),text:async()=>''});w.scrollTo=()=>{};}});
setTimeout(()=>{const root=dom.window.document.getElementById('root');const t=root.textContent.trim();
 console.log('root text (first 200):',t.slice(0,200).replace(/\s+/g,' '));
 console.log('errors:',errs.length?errs.slice(0,5):'none');
 process.exit(!t||/^Loading/.test(t)||errs.length?1:0)},1500);
