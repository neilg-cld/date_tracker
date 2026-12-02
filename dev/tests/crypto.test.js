const {boot,check,done}=require('./harness');
(async()=>{
  const u=boot([]);await u.wait(300);const w=u.w;
  const data={updatedAt:'2026-12-02T12:00:00Z',device:'Android phone',people:[{id:'p1',name:'Test Person',notes:'private notes ✓ — ünïcode',photos:[{dataUrl:'data:image/jpeg;base64,'+'A'.repeat(200000)}]}]};
  const salt=w.randomBytes(16);const t0=Date.now();
  const key=await w.deriveSyncKey('correct horse battery staple',salt);
  console.log('  (key derivation took '+(Date.now()-t0)+'ms)');
  const env=await w.sealData(data,key,salt);
  const text=JSON.stringify(env);
  check(w.isEncryptedEnvelope(env)&&env.v===1&&env.kdf.iterations===600000,'envelope is marked and records how it was sealed');
  check(!/Test Person|private notes|Android/.test(text),'no readable trace of names, notes or device in the sealed copy');
  check(env.zip==='gzip'&&text.length<JSON.stringify(data).length,'compressed: sealed copy is smaller than the original ('+text.length+' vs '+JSON.stringify(data).length+' chars)');
  const back=await w.openData(env,key);
  check(JSON.stringify(back)===JSON.stringify(data),'opens back to exactly the original, unicode included');
  const env2=await w.sealData(data,key,salt);
  check(env2.cipher.iv!==env.cipher.iv&&env2.data!==env.data,'every save looks different (fresh IV)');
  // wrong passphrase
  const wrong=await w.deriveSyncKey('correct horse battery stapler',salt);
  let code='';try{await w.openData(env,wrong)}catch(e){code=e.code}
  check(code==='WRONG_PASSPHRASE','a wrong passphrase is refused clearly, not garbage returned');
  // tampering
  const bad={...env,data:env.data.slice(0,40)+(env.data[40]==='A'?'B':'A')+env.data.slice(41)};
  code='';try{await w.openData(bad,key)}catch(e){code=e.code}
  check(code==='WRONG_PASSPHRASE','altered data is refused, not silently accepted');
  // keyForEnvelope proves the passphrase
  const ok=await w.keyForEnvelope(env,'correct horse battery staple');
  check(ok&&ok.key,'the right passphrase typed on another device unlocks it');
  code='';try{await w.keyForEnvelope(env,'wrong passphrase here')}catch(e){code=e.code}
  check(code==='WRONG_PASSPHRASE','the wrong passphrase typed on another device is refused');
  // newer format
  code='';try{await w.openData({...env,v:2},key)}catch(e){code=e.code}
  check(code==='TOO_NEW','data from a newer app version asks for an update rather than failing oddly');
  // passphrase rules
  check(w.passphraseProblem('short')!==''&&w.passphraseProblem('aaaaaaaaaaaaaa')!==''&&w.passphraseProblem('long enough phrase','different')!==''&&w.passphraseProblem('long enough phrase','long enough phrase')==='','passphrase rules: length, not one repeated character, both entries match');
  // a browser without compression can still read old gzip? no — but can read/write uncompressed
  const v=boot([],{compression:false});await v.wait(300);
  const k2=await v.w.deriveSyncKey('correct horse battery staple',salt);
  const plainEnv=await v.w.sealData(data,k2,salt);
  check(plainEnv.zip==='none'&&JSON.stringify(await w.openData(plainEnv,key))===JSON.stringify(data),'works without compression too, and either device reads it');
  // big payload (stack-safe base64)
  const big={people:[{photos:Array.from({length:30},(_,i)=>({dataUrl:'x'.repeat(300000)+i}))}]};
  const benv=await w.sealData(big,key,salt);const bback=await w.openData(benv,key);
  check(bback.people[0].photos.length===30&&bback.people[0].photos[29].dataUrl.endsWith('29'),'a 9MB dataset seals and opens without error');
  done();
})().catch(e=>{console.error(e);process.exit(1)});
