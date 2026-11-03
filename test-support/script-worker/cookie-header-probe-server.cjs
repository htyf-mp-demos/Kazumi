const http = require('node:http');
const fs = require('node:fs');
http.createServer((req,res) => {
  const url=new URL(req.url,'http://127.0.0.1:55161');
  if(url.pathname==='/report') {fs.writeFileSync('/private/tmp/kazumi-cookie342-result.json',url.searchParams.get('result')||''); res.end('ok'); return;}
  if(url.pathname==='/cookies') {res.writeHead(200,{'Content-Type':'text/plain','Set-Cookie':['session=alpha; Path=/; HttpOnly','guard=beta; Expires=Wed, 21 Oct 2037 07:28:00 GMT; Path=/']}); res.end('ok'); return;}
  if(url.pathname==='/search') {const cookie=req.headers.cookie || ''; res.writeHead(cookie==='session=alpha' ? 200 : 403,{'Content-Type':'application/json'}).end(JSON.stringify({list:cookie==='session=alpha' ? [{vod_id:'42',vod_name:'测试结果'}] : []})); return;}
  if(url.pathname==='/blocked') {res.writeHead(403,{'Content-Type':'text/html'}).end('<html>blocked</html>'); return;}
  res.writeHead(404).end();
}).listen(55161,'127.0.0.1',() => console.log('cookie header probe 55161 ready'));
