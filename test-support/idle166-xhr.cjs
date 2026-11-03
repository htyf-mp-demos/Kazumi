const instances=[];
class FixtureXhr {
 constructor(){instances.push(this);this.readyState=0;this.status=200;this.response=null;this.headers={};this.aborts=0;this.sends=0;}
 open(method,url){this.method=method;this.url=url;this.readyState=1;}
 setRequestHeader(k,v){this.headers[k]=v;}
 send(body){this.sends++;this.body=body;}
 abort(){this.aborts++;this.onabort?.();}
 getAllResponseHeaders(){return this.rawHeaders??'';}
 headersArrived(status=200,headers='Content-Type: text/plain'){this.status=status;this.rawHeaders=headers;this.readyState=2;this.onreadystatechange?.();}
 bytes(loaded){this.onprogress?.({loaded});}
 complete(bytes){this.response=Uint8Array.from(bytes).buffer;this.readyState=4;this.onload?.();}
}
module.exports={FixtureXhr,instances};
