const http = require('node:http');
const fs = require('node:fs');
http.createServer((req,res) => {
  const url = new URL(req.url,'http://127.0.0.1:55160');
  if (url.pathname === '/report') {fs.writeFileSync('/private/tmp/kazumi-jslink341-result.json',url.searchParams.get('result') || ''); res.end('ok'); return;}
  if (url.pathname === '/import/main.js') {res.writeHead(302,{Location:'/rules/main.js'}).end(); return;}
  if (url.pathname === '/rules/main.js') {res.writeHead(200,{'Content-Type':'text/javascript'}).end("import {word} from './helper.js'; export default {meta:{title:'fixture'},async search(){return {list:[{vod_id:'1',vod_name:word}]};}};"); return;}
  if (url.pathname === '/rules/helper.js') {res.writeHead(200,{'Content-Type':'text/javascript'}).end("export const word='规则导入成功';"); return;}
  if (url.pathname === '/error.js') {res.writeHead(200,{'Content-Type':'text/html'}).end('<!DOCTYPE html><html><body>blocked</body></html>'); return;}
  res.writeHead(404).end();
}).listen(55160,'127.0.0.1',() => console.log('rule import probe 55160 ready'));
