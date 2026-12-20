import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {request,newLog} from '../dist/http.js';
import {mcpRequest} from '../dist/mcp.js';
import {find,run} from './helpers.mjs';

async function server(handler,body){const s=createServer(handler);await new Promise(r=>s.listen(0,'127.0.0.1',r));try{await body('http://127.0.0.1:'+s.address().port,s);}finally{s.closeAllConnections();await new Promise(r=>s.close(r));}}

const initialize = (overrides = {}) => ({jsonrpc:'2.0',id:1,result:{protocolVersion:'2025-11-25',capabilities:{},serverInfo:{name:'synthetic',version:'1'},...overrides}});
async function probe(response,extra=[]){
 const s=createServer((req,res)=>{
  if(req.url?.startsWith('/.well-known/')){res.writeHead(404);res.end();return;}
  if(req.method==='POST'){response(req,res);return;}
  res.writeHead(404);res.end();
 });
 await new Promise(r=>s.listen(0,'127.0.0.1',r));
 try{return await run(['check',`http://127.0.0.1:${s.address().port}/mcp`,'--json','--timeout','2',...extra]);}
 finally{s.closeAllConnections();await new Promise(r=>s.close(r));}
}

test('open SSE stops on the matching complete response, ignoring notification and wrong ID',async()=>{
 await server((req,res)=>{
   res.writeHead(200,{'content-type':'text/event-stream'});
   res.write('data: '+JSON.stringify({jsonrpc:'2.0',method:'notifications/progress',params:{}})+'\n\n');
   res.write('data: '+JSON.stringify({jsonrpc:'2.0',id:99,result:{wrong:true}})+'\n\n');
   res.write('data: '+JSON.stringify({jsonrpc:'2.0',id:1,result:{serverInfo:{name:'synthetic'}}})+'\n\n');
   const timer=setInterval(()=>res.write(': keepalive\n\n'),20);res.on('close',()=>clearInterval(timer));
 },async url=>{const r=await mcpRequest(url,'2025-11-25',1000);assert.equal(r.error,undefined);assert.equal(r.json.id,1);assert.equal(r.json.result.serverInfo.name,'synthetic');assert.ok(r.ms<900);});
});

test('oversized response fails explicitly instead of parsing truncated JSON',async()=>{
 await server((req,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({padding:'x'.repeat(1_050_000)}));},async url=>{
   const r=await request(url,{timeoutMs:2000});assert.equal(r.error?.code,'RESPONSE_TOO_LARGE');assert.equal(r.json,undefined);assert.equal(r.jsonError,undefined);assert.equal(r.text,'');
 });
});

test('redirect limit is an explicit transport failure and logged',async()=>{
 let calls=0;await server((req,res)=>{calls++;res.writeHead(302,{location:'/loop'});res.end();},async url=>{
   const log=newLog();const r=await request(url,{timeoutMs:1000},log);assert.equal(r.error?.code,'TOO_MANY_REDIRECTS');assert.equal(calls,6);assert.equal(r.redirects.length,5);assert.equal(log.entries.at(-1).error,'TOO_MANY_REDIRECTS');
 });
});

test('HTTP 200 arbitrary JSON is not a successful MCP initialize',async()=>{
 const r=await probe((req,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end('{"healthy":true}');});
 assert.equal(r.code,1);
 const c=find(r.json,1,'FAIL',/valid MCP initialize response/);
 assert.ok(c);
 assert.match(c.detail.join(' '),/not JSON-RPC 2\.0/);
 assert.equal(r.json.extra.discovered.requiresAuth,null);
});

test('matching JSON-RPC errors fail honestly and preserve code/message',async()=>{
 const r=await probe((req,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({jsonrpc:'2.0',id:1,error:{code:-32601,message:'Method not found'}}));});
 assert.equal(r.code,1);
 const c=find(r.json,1,'FAIL',/valid MCP initialize response/);
 assert.ok(c);
 assert.match(c.detail.join(' '),/JSON-RPC error -32601: Method not found/);
 assert.equal(r.json.extra.discovered.requiresAuth,null);
});

test('wrong JSON-RPC identity fails while supported initialize negotiation succeeds',async()=>{
 const wrongId=await probe((req,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({...initialize(),id:99}));});
 assert.equal(wrongId.code,1);
 assert.match(find(wrongId.json,1,'FAIL',/valid MCP initialize response/).detail.join(' '),/response id 99 does not match request id 1/);
 const negotiated=await probe((req,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(initialize({protocolVersion:'2025-06-18'})));});
 assert.equal(negotiated.code,0);
 assert.equal(negotiated.json.extra.discovered.requiresAuth,false);
 assert.ok(find(negotiated.json,1,'INFO',/does not require OAuth/));
});

test('valid SSE initialize and modern tools/list responses remain successful controls',async()=>{
 const sse=await probe((req,res)=>{
  res.writeHead(200,{'content-type':'text/event-stream'});
  res.write('data: '+JSON.stringify({jsonrpc:'2.0',method:'notifications/progress'})+'\n\n');
  res.write('data: '+JSON.stringify({jsonrpc:'2.0',id:99,result:{wrong:true}})+'\n\n');
  res.end('data: '+JSON.stringify(initialize())+'\n\n');
 });
 assert.equal(sse.code,0);
 assert.equal(sse.json.extra.discovered.requiresAuth,false);
 assert.ok(find(sse.json,1,'INFO',/does not require OAuth/));
 let seen;
 const modern=await probe((req,res)=>{
  let body='';
  req.on('data',chunk=>{body+=chunk;});
  req.on('end',()=>{
   seen={method:req.headers['mcp-method'],version:req.headers['mcp-protocol-version'],body:JSON.parse(body)};
   res.writeHead(200,{'content-type':'application/json'});
   res.end(JSON.stringify({jsonrpc:'2.0',id:1,result:{tools:[]}}));
  });
 },['--protocol','2026-07-28']);
 assert.equal(modern.code,0);
 assert.equal(modern.json.extra.discovered.requiresAuth,false);
 assert.equal(seen.method,'tools/list');
 assert.equal(seen.version,'2026-07-28');
 assert.equal(seen.body.method,'tools/list');
});

test('deferred CLI routes refuse before network or credential operations',async()=>{
 let calls=0;await server((req,res)=>{calls++;res.writeHead(500);res.end();},async url=>{
   for(const args of [['login',url],['clients'],['check',url,'--register'],['check',url,'--token','SYNTHETIC_ENV'],['check',url,'--save','invented.json']]){
     const r=await run(args,{SYNTHETIC_ENV:'invented-not-a-real-token'});assert.equal(r.code,3,r.stderr);assert.match(r.stderr,/deferred/);assert.ok(!r.stdout.includes('invented-not-a-real-token'));
   }
   assert.equal(calls,0);
 });
});

test('invalid timeout and embedded credentials are usage errors before requests',async()=>{
 for(const args of [['check','http://127.0.0.1:1','--timeout','0'],['check','https://invented:password@example.invalid/mcp']]){
   const r=await run(args);assert.equal(r.code,3);assert.equal(r.stdout,'');
 }
});
