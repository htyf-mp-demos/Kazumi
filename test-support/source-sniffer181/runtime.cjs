const vm=require('node:vm');
const {parseHTML}=require('linkedom');
const source=require('./source-plans.json');

exports.run=async function run(test,builders){
 const bridge=[],outcomes=[],timers=[],observers=[];
 const {document,Event}=parseHTML('<html><head></head><body></body></html>');
 Object.defineProperty(document,'readyState',{value:'complete',writable:true,configurable:true});
 let responseDescription={},xhr;
 class ResponsePort {
  constructor(d={}){this.description=d;this.url=d.responseUrl??d.url??'';}
  async text(){if(this.description.textReject)throw Error('fixture text failed');return this.description.body??'';}
  clone(){return new ResponsePort(this.description);}
 }
 class XhrPort {
  constructor(){this.listeners=[];this.responseText='';}
  addEventListener(name,callback){if(name==='load')this.listeners.push(callback);}
  open(method,url){this.url=url;}
  setRequestHeader(){}
  load(body){this.responseText=body;this.listeners.forEach(f=>f());}
 }
 class ObserverPort {
  constructor(callback){this.callback=callback;this.active=false;this.disconnects=0;observers.push(this);}
  observe(target,options){this.active=true;this.target=target;this.options=options;}
  disconnect(){this.active=false;this.disconnects++;}
 }
 const silent={log(){},info(){},warn(){},error(){},debug(){}};
 const sandbox={document,console:silent,Response:ResponsePort,XMLHttpRequest:XhrPort,MutationObserver:ObserverPort,
  location:{href:'https://site.test/play/1',origin:'https://site.test'},navigator:{userAgent:'FixtureAgent'},
  fetch:async()=>{if(responseDescription.reject)throw Error('fixture fetch failed');return new ResponsePort(responseDescription);},
  setInterval(callback,ms){timers.push({callback,ms});return timers.length;},
  ReactNativeWebView:{postMessage(raw){const v=JSON.parse(raw);bridge.push(v);}},
  flutter_inappwebview:{callHandler(name,payload){bridge.push({type:({LogBridge:'log',VideoBridgeDebug:'video',JSBridgeDebug:'legacy'})[name]??name,payload});return Promise.resolve(null);}},
 };
 sandbox.window=sandbox;
 if(test.resolveUrls)sandbox.URL=URL;
 sandbox.top=test.frame==='child'?{}:sandbox;
 if(test.bridge==='webkit'){delete sandbox.ReactNativeWebView;sandbox.webkit={messageHandlers:{ReactNativeWebView:{postMessage(raw){bridge.push(JSON.parse(raw));}}}};}
 const context=vm.createContext(sandbox);
 const plan=source.plans.find(p=>p.platform===test.platform&&p.legacy===test.legacy);
 const injected=new Set();
 const execute=script=>vm.runInContext(script,context,{timeout:3000});
 for(const step of test.steps){
  if(step.action==='html')document.body.innerHTML=step.html;
  else if(step.action==='ready')document.readyState=step.state;
  else if(step.action==='domReady'){document.readyState='complete';document.dispatchEvent(new Event('DOMContentLoaded'));}
  else if(step.action==='phase'){
   if(builders){
    const script=test.legacy
     ?step.phase==='start'?(builders.buildLegacyOnLoadStartScript?.(test.platform)??builders.buildLegacyOnLoadStopScript(test.platform)):builders.buildLegacyOnLoadStopScript(test.platform)
     :step.phase==='start'?builders.buildModernOnLoadStartScript(test.platform):builders.buildModernOnLoadStopScript(test.platform);
    execute(script);
   }else{
    if(test.platform==='ios'&&test.frame!=='child'&&step.phase==='end'&&!injected.has('lazy')){execute(source.appleInitialScript);injected.add('lazy');}
    plan.scripts.forEach((script,i)=>{if(script.phase==='AT_DOCUMENT_'+step.phase.toUpperCase()&&!injected.has(i)){execute(script.source);injected.add(i);}});
   }
  }else if(step.action==='fetch'){
   responseDescription=step;
   sandbox.fixtureStep=step;
   try{const v=await execute(`window.fetch(fixtureStep.url,{headers:fixtureStep.headers||{}}).then(r=>fixtureStep.consume==='none'?'unread':fixtureStep.consume==='clone'?r.clone().text():r.text())`);outcomes.push({kind:'fetch',success:true,value:v});}
   catch(e){outcomes.push({kind:'fetch',success:false,error:e.message});}
  }else if(step.action==='xhr'){
   if(!step.reuse||!xhr)xhr=new sandbox.XMLHttpRequest();
   xhr.open('GET',step.url);Object.entries(step.headers??{}).forEach(([k,v])=>xhr.setRequestHeader(k,v));xhr.load(step.body);
  }else if(step.action==='mutation'){
   let mutation;
   if(step.kind==='attributes'){const target=document.querySelector(step.target);target.setAttribute('src',step.src);mutation={type:'attributes',target,addedNodes:[]};}
   else{const holder=document.createElement('div');holder.innerHTML=step.html;const nodes=Array.from(holder.childNodes);const parent=step.parent?document.querySelector(step.parent):document.body;nodes.forEach(n=>parent.appendChild(n));mutation={type:'childList',target:parent,addedNodes:nodes};}
   observers.slice().forEach(o=>{if(o.active)o.callback([mutation]);});
  }else if(step.action==='tick'){
   timers.slice().forEach(t=>t.callback());
   if(builders)execute(test.legacy?builders.buildLegacyPollScript():builders.buildModernPollScript());
  }
  await Promise.resolve();
 }
 const result={id:test.id,bridge:bridge.map(({type,payload})=>({type,payload})),videos:bridge.filter(x=>x.type==='video').map(x=>x.payload),legacy:bridge.filter(x=>x.type==='legacy').map(x=>x.payload),outcomes,observers:observers.map(o=>({active:o.active,disconnects:o.disconnects,target:o.target?.nodeName??null,options:o.options??null})),intervals:timers.map(t=>t.ms),lazyIframeCount:document.querySelectorAll('iframe[loading="lazy"]').length};
 return{selected:JSON.parse(JSON.stringify(result)),rawBridge:JSON.parse(JSON.stringify(bridge))};
};
