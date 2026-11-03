/** Original mobile parser scripts, with the RN bridge/header transport adapter. */
import { SOURCE_SNIFFER_SCRIPTS as SOURCE } from './source-sniffer-scripts';
export type SnifferMobilePlatform = 'ios' | 'android';
export type SnifferBridgeMessage =
  | { type: 'log'; payload: string }
  | { type: 'video'; payload: string; headers?: Record<string, string>; format?: 'hls' }
  | { type: 'legacy'; payload: string };
export function parseSnifferMessage(raw: string): SnifferBridgeMessage | null {
  try {
    const parsed = JSON.parse(raw) as SnifferBridgeMessage;
    if (
      parsed &&
      typeof parsed === 'object' &&
      ['log', 'video', 'legacy'].includes(parsed.type) &&
      typeof parsed.payload === 'string'
    )
      return parsed;
  } catch {
    /* Ignore malformed native bridge frames. */
  }
  return null;
}
const BRIDGE = `
if (!window.__kazumiPost) {
  window.__kazumiPost = function(type,payload,requestHeaders,format) {
    // Native players cannot resolve a relative page URL, and the emitting
    // frame's baseURI can differ from both the top frame and location.href.
    if(type==='video'&&typeof payload==='string'&&!/^[a-z][a-z0-9+.-]*:/i.test(payload)){
      try { payload=new URL(payload,document.baseURI||window.location.href).href; } catch(e) {}
    }
    const data=JSON.stringify({type:type,payload:payload,
      headers:type==='video'?Object.assign({Referer:window.location.href,'User-Agent':window.navigator.userAgent},requestHeaders||{}):undefined,
      format:type==='video'&&format==='hls'?'hls':undefined});
    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
      window.ReactNativeWebView.postMessage(data);
    } else if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.ReactNativeWebView) {
      // RNCWebView registers this handler for WK frames, while its JS facade
      // is injected only into the main frame. Preserve Source all-frame parsing.
      window.webkit.messageHandlers.ReactNativeWebView.postMessage(data);
    }
  };
}
`;
// Preserve request metadata for the target media transport without adding any
// candidate or changing when the original parser confirms a response body.
const REQUEST_METADATA = `
if (!window.__kazumiRequestMetadataInstalled) {
  window.__kazumiRequestMetadataInstalled=true;
  window.__kazumiResponseHeaders=new WeakMap();
  window.__kazumiResponseMethods=new WeakMap();
  window.__kazumiPlayableResponse=function(response){
    try {
      var status=response.status;
      return (!window.__kazumiResponseMethods.has(response)||window.__kazumiResponseMethods.get(response)==='GET')&&
        (typeof status!=='number'||(status>=200&&status<300));
    } catch(e) {return false;}
  };
  window.__kazumiPlayableXhr=function(xhr){
    try {
      var status=xhr.status;
      return (xhr.__kazumiRequestMethod===undefined||xhr.__kazumiRequestMethod==='GET')&&
        (typeof status!=='number'||(status>=200&&status<300));
    } catch(e) {return false;}
  };
  // Browsers strip Authorization on a cross-origin redirect. Do not replay
  // an initial request's credential to a different final media origin.
  window.__kazumiHeadersForUrl=function(headers,requestUrl,finalUrl,base){
    var result=Object.assign({},headers||{});
    var auth=Object.keys(result).filter(key=>key.toLowerCase()==='authorization');
    if(!auth.length)return result;
    try {
      if(typeof requestUrl!=='string'||typeof finalUrl!=='string'||!finalUrl)throw Error('unknown request origin');
      var start=new URL(requestUrl,base),end=new URL(finalUrl,base);
      if((start.protocol==='http:'||start.protocol==='https:')&&
         (end.protocol==='http:'||end.protocol==='https:')&&start.origin===end.origin)return result;
    } catch(e) {}
    auth.forEach(key=>delete result[key]);
    return result;
  };
  function captureHeader(headers,name,value){
    // Repeating object-to-string conversion can alter the page's behavior.
    if((name!==null&&(typeof name==='object'||typeof name==='function'||typeof name==='symbol'))||
       (value!==null&&(typeof value==='object'||typeof value==='function'||typeof value==='symbol')))return;
    const key=String(name),lower=key.toLowerCase(),normalized=String(value).replace(/^[\\t\\r\\n ]+|[\\t\\r\\n ]+$/g,'');
    const forbidden=['accept-charset','accept-encoding','access-control-request-headers','access-control-request-method',
      'connection','content-length','cookie','cookie2','date','dnt','expect','host','keep-alive','origin',
      'referer','set-cookie','te','trailer','transfer-encoding','upgrade','via'];
    if(forbidden.includes(lower)||lower.startsWith('proxy-')||lower.startsWith('sec-')||
       (['x-http-method','x-http-method-override','x-method-override'].includes(lower)&&
        normalized.split(',').some(method=>/^(connect|trace|track)$/i.test(method.trim()))))return;
    const existing=Object.keys(headers).find(entry=>entry.toLowerCase()===lower);
    if(existing!==undefined)headers[existing]+=', '+normalized;
    else headers[key]=normalized;
  }
  const originalFetch=window.fetch;
  if (typeof originalFetch==='function') window.fetch=function(...args) {
    const request=originalFetch.apply(this,args);
    const input=args[0],headers=Object.create(null);
    try {
      const supplied=args[1]&&args[1].headers||input&&input.headers||{};
      if(Array.isArray(supplied)) supplied.forEach(pair=>captureHeader(headers,pair[0],pair[1]));
      else if(supplied.forEach) supplied.forEach((value,key)=>captureHeader(headers,key,value));
      else Object.keys(supplied).forEach(key=>captureHeader(headers,key,supplied[key]));
    } catch(e) {}
    let requestUrl,requestBase;
    try {
      requestBase=(typeof document!=='undefined'&&document.baseURI)||window.location.href;
      if(typeof input==='string')requestUrl=input;
      else if(typeof window.Request==='function'&&input instanceof window.Request)requestUrl=input.url;
      else if(typeof window.URL==='function'&&input instanceof window.URL)requestUrl=input.href;
    } catch(e) {}
    // RequestInit objects can be reused or mutated while fetch is in flight.
    // Snapshot now, before control returns to the page.
    let method;
    try { method=(args[1]&&args[1].method)||(input&&input.method)||'GET'; } catch(e) {}
    return request.then(response=>{
      let responseUrl;
      try { responseUrl=response.url; } catch(e) {}
      const scoped=window.__kazumiHeadersForUrl(headers,requestUrl,responseUrl,requestBase);
      window.__kazumiResponseHeaders.set(response,scoped);
      window.__kazumiResponseMethods.set(response,typeof method==='string'?method.toUpperCase():null);
      try {
        // A stream pipeline may never call text()/arrayBuffer()/getReader()
        // directly. Use the final successful GET response's HLS media type
        // without consuming or cloning the page's body.
        const mediaType=(response.headers.get('content-type')||'').split(';',1)[0].trim().toLowerCase();
        const url=response.url,lower=typeof url==='string'?url.toLowerCase():'';
        if(typeof method==='string'&&method.toUpperCase()==='GET'&&response.status===200&&
           ['application/vnd.apple.mpegurl','application/x-mpegurl','audio/mpegurl','audio/x-mpegurl'].includes(mediaType)&&
           (lower.startsWith('http://')||lower.startsWith('https://'))&&
           !/(?:googleads|googlesyndication|adtrafficquality|doubleclick)/.test(lower)){
          window.__kazumiPost('log','M3U8 source found: '+url);
          window.__kazumiPost('video',url,scoped,'hls');
        }
      } catch(e) {}
      return response;
    });
  };
  const originalClone=window.Response.prototype.clone;
  if(typeof originalClone==='function') window.Response.prototype.clone=function() {
    const cloned=originalClone.apply(this,arguments);
    const headers=window.__kazumiResponseHeaders.get(this);
    if(headers)window.__kazumiResponseHeaders.set(cloned,headers);
    if(window.__kazumiResponseMethods.has(this))
      window.__kazumiResponseMethods.set(cloned,window.__kazumiResponseMethods.get(this));
    return cloned;
  };
  const originalHeader=window.XMLHttpRequest.prototype.setRequestHeader;
  window.XMLHttpRequest.prototype.setRequestHeader=function(name,value) {
    // Let the native setter validate first. A rejected header must not appear
    // in the replay metadata or change the exception observed by the page.
    const result=originalHeader.apply(this,arguments);
    try {
      const headers=this.__kazumiHeaders||(this.__kazumiHeaders=Object.create(null));
      captureHeader(headers,name,value);
    } catch(e) {}
    return result;
  };
  // open() resolves the request against the base at that moment, which may
  // differ from document.baseURI when the load event is eventually delivered.
  window.__kazumiXhrUrl=function(url,base){
    if(typeof url!=='string'||!base)return url;
    try{return new URL(url,base).href;}catch(e){return url;}
  };
  const originalOpen=window.XMLHttpRequest.prototype.open;
  window.XMLHttpRequest.prototype.open=function() {
    this.__kazumiHeaders=Object.create(null);this.__kazumiRequestBase=undefined;
    this.__kazumiRequestMethod=typeof arguments[0]==='string'?arguments[0].toUpperCase():null;
    this.__kazumiRequestUrl=typeof arguments[1]==='string'?arguments[1]:undefined;
    try{this.__kazumiRequestBase=(typeof document!=='undefined'&&document.baseURI)||window.location.href;}catch(e){}
    return originalOpen.apply(this,arguments);
  };
}
`;
// Some JavaScript players read manifests as ArrayBuffer instead of text. Keep
// the Source text hooks intact and inspect only the returned bytes; page code
// receives the original buffer and ordinary binary responses remain untouched.
const BINARY_HLS_SNIFFER = `
(function(){
  if(window.__kazumiBinaryHlsInstalled)return;
  window.__kazumiBinaryHlsInstalled=true;
  function report(buffer,url,headers){
    try {
      var bytes=new Uint8Array(buffer),i=0,limit=Math.min(bytes.length,4096);
      if(bytes[0]===239&&bytes[1]===187&&bytes[2]===191)i=3;
      while(i<limit&&(bytes[i]===32||(bytes[i]>=9&&bytes[i]<=13)))i++;
      if(i>=limit)return;
      var marker=[35,69,88,84,77,51,85];
      for(var n=0;n<marker.length;n++)if(bytes[i+n]!==marker[n])return;
      if(typeof url!=='string'||!url)return;
      window.__kazumiPost('log','M3U8 source found: '+url);
      window.__kazumiPost('video',url,headers,'hls');
    } catch(e) {}
  }
  function inspectBlob(blob,url,headers,isCurrent){
    try {
      if(!blob||typeof blob.slice!=='function')return;
      var part=blob.slice(0,4103);
      function done(buffer){if(!isCurrent||isCurrent())report(buffer,url,headers);}
      if(typeof part.arrayBuffer==='function'){
        Promise.resolve(part.arrayBuffer()).then(done,function(){});
      }else if(typeof window.FileReader==='function'){
        var reader=new window.FileReader();
        reader.onload=function(){done(reader.result);};
        reader.readAsArrayBuffer(part);
      }
    } catch(e) {}
  }
  // Observe only chunks the page actually reads. Do not clone, prefetch, lock,
  // or replace the response stream: some players read manifests incrementally.
  function observeResponseStreams(){
    try {
      var descriptor=Object.getOwnPropertyDescriptor(window.Response.prototype,'body');
      if(!descriptor||!descriptor.configurable||typeof descriptor.get!=='function')return;
      var installed=new WeakSet();
      function inspect(state,value,url,headers,response){
        try {
          if(state.done||!window.__kazumiPlayableResponse(response))return;
          if(typeof value==='string'){
            for(var c=0;c<value.length&&state.length<state.bytes.length;c++){
              var ch=value.charCodeAt(c);
              if(ch===0xfeff&&state.length===0){
                state.bytes[state.length++]=239;state.bytes[state.length++]=187;state.bytes[state.length++]=191;
              } else state.bytes[state.length++]=ch<128?ch:0;
            }
          }else if(ArrayBuffer.isView(value)){
            var chunk=new Uint8Array(value.buffer,value.byteOffset,value.byteLength);
            var count=Math.min(chunk.length,state.bytes.length-state.length);
            state.bytes.set(chunk.subarray(0,count),state.length);state.length+=count;
          }else{state.done=true;return;}
          var bytes=state.bytes,n=state.length,i=0;
          if(n&&bytes[0]===239){
            if(n===1)return;
            if(bytes[1]===187){if(n===2)return;if(bytes[2]===191)i=3;}
          }
          while(i<n&&i<4096&&(bytes[i]===32||(bytes[i]>=9&&bytes[i]<=13)))i++;
          if(i>=4096){state.done=true;return;}
          if(i===n)return;
          var marker=[35,69,88,84,77,51,85];
          for(var j=0;j<marker.length;j++){
            if(i+j>=n)return;
            if(bytes[i+j]!==marker[j]){state.done=true;return;}
          }
          state.done=true;report(bytes.buffer,url,headers);
        } catch(e) {state.done=true;}
      }
      function observeStream(stream,response,allowDecoder){
          try {
            if(!stream||installed.has(stream)||!response.url||typeof stream.getReader!=='function')return;
            var getReader=stream.getReader;
            var state={bytes:new Uint8Array(4103),length:0,done:false};
            Object.defineProperty(stream,'getReader',{configurable:true,writable:true,value:function(){
              var reader=getReader.apply(this,arguments);
              if(this===stream){
                try {
                  var read=reader.read;
                  Object.defineProperty(reader,'read',{configurable:true,writable:true,value:function(){
                    var self=this;
                    return read.apply(self,arguments).then(function(result){
                      if(self===reader&&!result.done)
                        inspect(state,result.value,response.url,window.__kazumiResponseHeaders.get(response),response);
                      return result;
                    });
                  }});
                } catch(e) {}
              }
              return reader;
            }});
            // Native async iteration consumes the stream internally and does
            // not necessarily call the JavaScript getReader override.
            function observeIterator(key){
              try {
                var original=stream[key];
                if(typeof original!=='function')return;
                Object.defineProperty(stream,key,{configurable:true,writable:true,value:function(){
                  var iterator=original.apply(this,arguments);
                  if(this===stream){
                    try {
                      var next=iterator.next;
                      Object.defineProperty(iterator,'next',{configurable:true,writable:true,value:function(){
                        var self=this;
                        return next.apply(self,arguments).then(function(result){
                          if(self===iterator&&!result.done)
                            inspect(state,result.value,response.url,window.__kazumiResponseHeaders.get(response),response);
                          return result;
                        });
                      }});
                    } catch(e) {}
                  }
                  return iterator;
                }});
              } catch(e) {}
            }
            observeIterator('values');
            if(typeof Symbol==='function'&&Symbol.asyncIterator)observeIterator(Symbol.asyncIterator);
            installed.add(stream);
            // Only a direct text decoder preserves the underlying manifest.
            // Arbitrary transforms may decrypt or generate a different HLS
            // document whose original URL cannot be played by the native player.
            try {
              var pipeThrough=stream.pipeThrough;
              if(allowDecoder&&typeof pipeThrough==='function')Object.defineProperty(stream,'pipeThrough',{
                configurable:true,writable:true,value:function(){
                  var output=pipeThrough.apply(this,arguments);
                  try {
                    if(this===stream&&typeof window.TextDecoderStream==='function'&&
                       arguments[0] instanceof window.TextDecoderStream&&arguments[0].encoding==='utf-8')
                      observeStream(output,response,false);
                  } catch(e) {}
                  return output;
                }
              });
            } catch(e) {}
          } catch(e) {}
      }
      Object.defineProperty(window.Response.prototype,'body',Object.assign({},descriptor,{
        get:function(){
          var stream=descriptor.get.call(this);
          observeStream(stream,this,true);
          return stream;
        }
      }));
    } catch(e) {}
  }
  observeResponseStreams();
  var originalArrayBuffer=window.Response.prototype.arrayBuffer;
  if(typeof originalArrayBuffer==='function')
    window.Response.prototype.arrayBuffer=function(){
      var response=this;
      return originalArrayBuffer.apply(response,arguments).then(function(buffer){
        try {
          if(window.__kazumiPlayableResponse(response))
            report(buffer,response.url,window.__kazumiResponseHeaders.get(response));
        } catch(e) {}
        return buffer;
      });
    };
  var originalBlob=window.Response.prototype.blob;
  if(typeof originalBlob==='function')
    window.Response.prototype.blob=function(){
      var response=this;
      return originalBlob.apply(response,arguments).then(function(blob){
        try {
          if(window.__kazumiPlayableResponse(response))
            inspectBlob(blob,response.url,window.__kazumiResponseHeaders.get(response));
        } catch(e) {}
        return blob;
      });
    };
  var originalOpen=window.XMLHttpRequest.prototype.open;
  window.XMLHttpRequest.prototype.open=function(){
    this.__kazumiBinaryUrl=arguments[1];
    this.__kazumiBinarySequence=(this.__kazumiBinarySequence||0)+1;
    if(!this.__kazumiBinaryObserver){
      this.__kazumiBinaryObserver=true;
      this.addEventListener('load',function(){
        try {
          if(!window.__kazumiPlayableXhr(this))return;
          if(this.responseType==='arraybuffer')
            report(this.response,this.responseURL||window.__kazumiXhrUrl(this.__kazumiBinaryUrl,this.__kazumiRequestBase),window.__kazumiHeadersForUrl(this.__kazumiHeaders,this.__kazumiRequestUrl,this.responseURL||window.__kazumiXhrUrl(this.__kazumiBinaryUrl,this.__kazumiRequestBase),this.__kazumiRequestBase));
          else if(this.responseType==='blob'){
            var xhr=this,sequence=this.__kazumiBinarySequence;
            var url=this.responseURL||window.__kazumiXhrUrl(this.__kazumiBinaryUrl,this.__kazumiRequestBase);
            var headers=window.__kazumiHeadersForUrl(this.__kazumiHeaders,this.__kazumiRequestUrl,url,this.__kazumiRequestBase);
            inspectBlob(this.response,url,headers,function(){return xhr.__kazumiBinarySequence===sequence;});
          }
        } catch(e) {}
      });
    }
    return originalOpen.apply(this,arguments);
  };
})();
`;
function bridgeSource(source: string): string {
  return source
    .replaceAll(
      "window.flutter_inappwebview.callHandler('LogBridge',",
      "window.__kazumiPost('log',",
    )
    .replaceAll(
      "window.flutter_inappwebview.callHandler('VideoBridgeDebug',",
      "window.__kazumiPost('video',",
    )
    .replaceAll(
      "window.flutter_inappwebview.callHandler('JSBridgeDebug',",
      "window.__kazumiPost('legacy',",
    )
    .replace(
      'if (text.trim().startsWith("#EXTM3U")) {',
      'if (window.__kazumiPlayableResponse(this) && text.trim().startsWith("#EXTM3U")) {',
    )
    .replace(
      'if (content.trim().startsWith("#EXTM3U")) {',
      'if (window.__kazumiPlayableXhr(this) && content.trim().startsWith("#EXTM3U")) {',
    )
    .replace(
      "window.__kazumiPost('video', this.url);",
      "if (window.__kazumiPlayableResponse(this)) window.__kazumiPost('video', this.url, window.__kazumiResponseHeaders.get(this), 'hls');",
    )
    .replace(
      "window.__kazumiPost('video', this.__kazumiTextUrl);",
      "if (window.__kazumiPlayableXhr(this)) window.__kazumiPost('video', this.responseURL || window.__kazumiXhrUrl(this.__kazumiTextUrl, this.__kazumiRequestBase), window.__kazumiHeadersForUrl(this.__kazumiHeaders, this.__kazumiRequestUrl, this.responseURL || window.__kazumiXhrUrl(this.__kazumiTextUrl, this.__kazumiRequestBase), this.__kazumiRequestBase), 'hls');",
    );
}
// Source installs a fresh load callback for every open(), but XHR instances can
// be reused. Keep one callback and update its URL so an earlier request cannot
// report the next response under a stale URL when responseURL is unavailable.
const MODERN_TEXT_SOURCE = SOURCE.blob
  .replaceAll('args[1]', 'this.__kazumiTextUrl')
  .replace(
    '            this.addEventListener("load", () => {',
    '            this.__kazumiTextUrl = args[1];\n            if (!this.__kazumiTextObserver) {\n              this.__kazumiTextObserver = true;\n              this.addEventListener("load", () => {',
  )
  .replace(
    '            });\n            return _open.apply(this, args);',
    '              });\n            }\n            return _open.apply(this, args);',
  );
// Source's observer scans a video when the video itself is inserted or its
// src changes, but misses a <source> inserted or updated inside an existing
// video. Reuse the original scanner and its platform-specific stop behavior.
const IOS_VIDEO_SOURCE = SOURCE.iosVideo
  .replace(
    "            mutation.addedNodes.forEach(node => {",
    "            if (mutation.type === 'attributes' && mutation.target.nodeName === 'SOURCE' && mutation.target.parentElement?.nodeName === 'VIDEO') processVideoElement(mutation.target.parentElement);\n            mutation.addedNodes.forEach(node => {\n              if (node.nodeName === 'SOURCE' && node.parentElement?.nodeName === 'VIDEO') processVideoElement(node.parentElement);",
  );
const ANDROID_VIDEO_SOURCE = SOURCE.androidVideo
  .replace(
    '            for (const node of mutation.addedNodes) {',
    '            if (mutation.type === "attributes" && mutation.target.nodeName === "SOURCE" && mutation.target.parentElement?.nodeName === "VIDEO") {\n              if (processVideoElement(mutation.target.parentElement)) return;\n            }\n            for (const node of mutation.addedNodes) {\n              if (node.nodeName === "SOURCE" && node.parentElement?.nodeName === "VIDEO") {\n                if (processVideoElement(node.parentElement)) return;\n              }',
  );
function once(key: string, source: string, mainFrameOnly = false): string {
  return `(function(){if(window.${key})return;window.${key}=true;${mainFrameOnly ? 'if(window.top&&window.top!==window)return;' : ''}
${bridgeSource(source)}
})();`;
}
export function buildModernOnLoadStartScript(
  platform: SnifferMobilePlatform = 'ios',
): string {
  return (
    BRIDGE +
    REQUEST_METADATA +
    once('__kazumiModernStartInstalled', MODERN_TEXT_SOURCE) +
    BINARY_HLS_SNIFFER +
    (platform === 'android'
      ? once('__kazumiModernStopInstalled', ANDROID_VIDEO_SOURCE)
      : '') +
    'true;'
  );
}
export function buildModernOnLoadStopScript(
  platform: SnifferMobilePlatform = 'ios',
): string {
  return (
    BRIDGE +
    (platform === 'ios'
      ? once('__kazumiAppleInitialInstalled', SOURCE.iosInitial, true) +
        once('__kazumiModernStopInstalled', IOS_VIDEO_SOURCE)
      : '') +
    'true;'
  );
}
export function buildLegacyOnLoadStartScript(
  platform: SnifferMobilePlatform = 'ios',
): string {
  return (
    BRIDGE +
    (platform === 'android'
      ? once('__kazumiLegacyStopInstalled', SOURCE.androidLegacy)
      : '') +
    'true;'
  );
}
export function buildLegacyOnLoadStopScript(
  platform: SnifferMobilePlatform = 'ios',
): string {
  return (
    BRIDGE +
    (platform === 'ios'
      ? once('__kazumiAppleInitialInstalled', SOURCE.iosInitial, true) +
        once('__kazumiLegacyStopInstalled', SOURCE.iosLegacy)
      : '') +
    'true;'
  );
}
/** Kept for internal compatibility; the original mobile controllers do not poll. */
export function buildModernPollScript(): string {
  return 'true;';
}
export function buildLegacyPollScript(): string {
  return 'true;';
}
