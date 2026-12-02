// scopecheck.js — Babel parse + undefined-identifier walk + duplicate top-level declarations
const fs=require('fs'),babel=require('@babel/core'),traverse=require('@babel/traverse').default;
const src=fs.readFileSync(process.argv[2]||'app.html','utf8');
const O='<script type="text/babel">';const o=src.indexOf(O);const jsx=src.slice(o+O.length,src.indexOf('</script>',o+O.length));
let ast;try{ast=babel.parseSync(jsx,{presets:[['@babel/preset-react',{runtime:'classic'}]],babelrc:false,configFile:false,sourceType:'script'})}catch(e){console.error('PARSE FAIL:',e.message);process.exit(1)}
const G=new Set(Object.getOwnPropertyNames(globalThis).concat(['window','document','navigator','localStorage','sessionStorage','indexedDB','fetch','Image','FileReader','Blob','URL','URLSearchParams','HTMLCanvasElement','HTMLElement','Element','Node','Event','CustomEvent','KeyboardEvent','MouseEvent','alert','confirm','prompt','location','history','screen','requestAnimationFrame','cancelAnimationFrame','getComputedStyle','matchMedia','crypto','caches','self','React','ReactDOM','performance','File','FormData','Headers','Request','Response','AbortController','TextEncoder','TextDecoder','atob','btoa','setTimeout','clearTimeout','setInterval','clearInterval','queueMicrotask','structuredClone','IDBKeyRange','ImageData','OffscreenCanvas','createImageBitmap','Notification','ResizeObserver','IntersectionObserver','MutationObserver','DOMParser','XMLSerializer','Worker','BroadcastChannel','ClipboardItem','DataTransfer','visualViewport','innerWidth','innerHeight','scrollTo','open','print','console','globalThis','undefined','arguments','HTMLInputElement','HTMLImageElement','HTMLVideoElement','PointerEvent','TouchEvent','WheelEvent','InputEvent','StorageEvent','PopStateEvent','Path2D','DOMRect','CSS','NodeFilter','Range','Selection','getSelection','devicePixelRatio','PerformanceObserver','WebSocket','EventSource','MessageChannel','ServiceWorker','registration','showOpenFilePicker','showSaveFilePicker','SpeechSynthesisUtterance','speechSynthesis','Intl']));
const undef=new Map();
traverse(ast,{
  ReferencedIdentifier(p){const n=p.node.name;if(p.scope.hasBinding(n)||G.has(n))return;if(p.parentPath.isJSXMemberExpression()||p.isJSXIdentifier()&&/^[a-z]/.test(n))return;
    if(!undef.has(n))undef.set(n,p.node.loc&&p.node.loc.start.line);}
});
// duplicate declarations at top level (string-replace damage)
const seen=new Map(),dups=[];
for(const s of ast.program.body){const names=s.type==='FunctionDeclaration'?[s.id.name]:s.type==='VariableDeclaration'?s.declarations.filter(d=>d.id.type==='Identifier').map(d=>d.id.name):[];
  for(const n of names){if(seen.has(n))dups.push(n+' (lines '+seen.get(n)+','+s.loc.start.line+')');else seen.set(n,s.loc.start.line)}}
if(undef.size||dups.length){for(const [n,l] of undef)console.error('UNDEFINED:',n,'line',l);dups.forEach(d=>console.error('DUPLICATE:',d));process.exit(1)}
console.log('scopecheck OK —',seen.size,'top-level bindings, no undefined identifiers');
