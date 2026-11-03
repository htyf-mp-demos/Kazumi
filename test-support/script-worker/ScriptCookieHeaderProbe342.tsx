import React, {useEffect} from 'react';
import {View} from 'react-native';
import {createScriptNitroClient} from '@/collector/script/script-nitro-client';
import {createScriptHttpHost} from '@/collector/script/script-http-host';
const base='http://127.0.0.1:55161';
const report=(value:object) => fetch(base+'/report?result='+encodeURIComponent(JSON.stringify(value))).catch(() => undefined);
export function ScriptCookieHeaderProbe342() {
  useEffect(() => {
    let active=true;
    void (async () => {
      try {
        const client=createScriptNitroClient();
        const raw=await client.request({url:base+'/cookies',method:'GET',headers:{},requestId:'cookies-342',followRedirects:false,credentials:'omit',timeoutMs:5000});
        const host=createScriptHttpHost({redirectClient:client,authorize:url => url.startsWith(base+'/')});
        const result=await host('request',{url:base+'/cookies',options:{}},new AbortController().signal) as {headers:Record<string,unknown>};
        if(active) await report({raw:raw.headers.filter(h => h.key.toLowerCase()==='set-cookie'),mapped:result.headers['set-cookie']});
      } catch(error) {if(active) await report({error:String(error)});}
    })();
    return () => {active=false;};
  }, []);
  return <View/>;
}
