const fs=require('fs'),vm=require('vm'),{webcrypto,createHash}=require('crypto');
const workflow=fs.readFileSync(process.argv[2]||'/workspace/shared/qa-rollback-bounded/deploy-preview.yml','utf8');
const full=workflow.split("adapted_sw=r'''")[1].split("'''.encode('utf-8')")[0].replace(/^ {10}/gm,'');
const code=full.slice(full.indexOf('// QA TRANSPORT ADAPTER r1:'),full.indexOf("self.addEventListener('activate'"));
const BASE='https://omuricezombie-household-qa.github.io/household-preview/';
async function test(mode){
 const bytes=Buffer.from('synthetic-only'),sha=createHash('sha256').update(bytes).digest('hex');
 const FILES=Array.from({length:12},(_,i)=>'./f'+i),QA_EXPECTED=FILES.map(url=>({url,bytes:bytes.length,sha256:sha}));
 if(mode==='manifest')QA_EXPECTED[0].url='./wrong';
 let handler,pending,opens=0,skips=0,deletes=0,activeFetch=0,maxFetch=0,activeWrite=0,maxWrite=0;
 const protectedSentinel={unchanged:true},records=new Map(),registry=new Map([['protected-app-cache',protectedSentinel]]);
 const self={location:{origin:mode==='origin'?'https://omuricezombie.github.io':'https://omuricezombie-household-qa.github.io'},registration:{scope:mode==='scope'?BASE+'wrong/':BASE},skipWaiting:async()=>{skips++},addEventListener:(k,fn)=>{if(k==='install')handler=fn;}};
 const caches={open:async name=>{opens++;const cache={put:async(url,r)=>{activeWrite++;maxWrite=Math.max(maxWrite,activeWrite);try{await new Promise(r=>setTimeout(r,1));if(mode==='quota')throw new DOMException('Quota exceeded.','QuotaExceededError');records.set(url,r);}finally{activeWrite--;}},match:async url=>mode==='read'?new Response('bad'):records.get(url)?.clone()};registry.set(name,cache);return cache;},delete:()=>{deletes++;throw Error('cache deletion forbidden during install')}};
 const sandbox={self,FILES,QA_EXPECTED,CACHE:'household-asset-manager-v0.2.80',caches,crypto:webcrypto,URL,Response,AbortController,Uint8Array,Error,Promise,setTimeout,clearTimeout,fetch:async(url,options)=>{if(!url.startsWith(BASE)||options.cache!=='reload')throw Error('request guard');activeFetch++;maxFetch=Math.max(maxFetch,activeFetch);try{await new Promise(r=>setTimeout(r,1));if(mode==='fetch')throw new TypeError('Failed to fetch');return new Response(mode==='hash'?'bad':bytes,{status:mode==='http'?503:200,headers:{'Content-Type':'application/javascript'}});}finally{activeFetch--;}}};
 Object.defineProperty(sandbox,'indexedDB',{get(){throw Error('DB access forbidden')}});
 vm.runInNewContext(code,sandbox);handler({waitUntil:p=>pending=p});let error;
 try{await pending}catch(e){error=e}
 if(registry.get('protected-app-cache')!==protectedSentinel||deletes)throw Error(mode+' protected cache changed');
 if(maxFetch>4||maxWrite>1)throw Error(mode+' exceeded concurrency');
 if(['origin','scope','manifest'].includes(mode)&&opens)throw Error(mode+' opened cache');
 if(mode==='ok'){
  if(error||skips!==1||records.size!==12)throw Error('successful install incomplete: '+error);
  for(const r of records.values())if(r.headers.get('Content-Type')!=='application/javascript')throw Error('content type lost');
 }else if(!error||skips)throw Error(mode+' activated despite failure');
 console.log('ADAPTER_GUARD',mode,'PASS');
}
(async()=>{for(const mode of ['origin','scope','manifest','fetch','http','hash','quota','read','ok'])await test(mode);console.log('ADAPTER_GUARDS 9/9 PASS')})().catch(e=>{console.error(e);process.exitCode=1});
