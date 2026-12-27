'use strict';
const http=require('node:http');const crypto=require('node:crypto');const fs=require('node:fs');const path=require('node:path');
const {loadConfig,allowedOrigin}=require('./config');
const Playlist=require('../shared/playlist');
function start(){
const config=loadConfig();process.umask(0o077);
const {DatabaseSync}=require('node:sqlite');
const Core=require('../shared/core');
const dataDir=config.dataDir;fs.mkdirSync(dataDir,{recursive:true,mode:0o700});
const db=new DatabaseSync(path.join(dataDir,'hepai.sqlite'));
db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, data TEXT NOT NULL, expires INTEGER NOT NULL)');
const get=db.prepare('SELECT data FROM rooms WHERE id=?');
const save=db.prepare('INSERT INTO rooms(id,data,expires) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,expires=excluded.expires');
const remove=db.prepare('DELETE FROM rooms WHERE id=?');
const purge=db.prepare('DELETE FROM rooms WHERE expires<?');purge.run(Date.now());
const rates=new Map();
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
function send(res,status,payload){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(payload));}
function identity(req,res){
 let visitor=(req.headers.cookie||'').match(/(?:^|;\s*)hepai_session=([a-f0-9]{64})(?:;|$)/);
 const value=visitor?visitor[1]:crypto.randomBytes(32).toString('hex');
 if(!visitor)res.setHeader('Set-Cookie','hepai_session='+value+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400');
 if(!visitor&&config.secureCookie)res.setHeader('Set-Cookie',res.getHeader('Set-Cookie')+'; Secure');
 return crypto.createHash('sha256').update(value).digest('hex');
}
const server=http.createServer({requestTimeout:15000,headersTimeout:10000},async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
 try{
  const url=new URL(req.url,'http://local');
  if(url.pathname==='/api/health'){
   if(req.method!=='GET'&&req.method!=='HEAD'){send(res,405,{ok:false,message:'请使用 GET'});return;}
   send(res,200,{ok:true,mode:'server-client'});return;
  }
  if(url.pathname==='/api'){
   if(req.method!=='POST'){send(res,405,{ok:false,message:'请使用 POST'});return;}
   if(!allowedOrigin(req,config)){send(res,403,{ok:false,message:'请求来源不匹配'});return;}
   if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')){send(res,415,{ok:false,message:'请求格式无效'});return;}
   const actor=identity(req,res);
   const bucket=rates.get(actor)||{count:0,until:Date.now()+60000};if(bucket.until<Date.now()){bucket.count=0;bucket.until=Date.now()+60000;}bucket.count++;rates.set(actor,bucket);
   if(bucket.count>180){send(res,429,{ok:false,message:'操作过于频繁，请稍后再试'});return;}
   const chunks=[];let bytes=0;
   for await(const chunk of req){bytes+=chunk.length;if(bytes<=160000)chunks.push(chunk);}
   if(bytes>160000){send(res,413,{ok:false,message:'请求过大'});return;}
   let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch(_){send(res,400,{ok:false,message:'请求格式无效'});return;}
   if(!body||typeof body!=='object'||Array.isArray(body)||typeof body.action!=='string'||(body.input!==undefined&&(!body.input||typeof body.input!=='object'||Array.isArray(body.input)))){send(res,400,{ok:false,message:'请求格式无效'});return;}
   const {action,roomId,input={}}=body;
   if(action==='playlist'){
    try{const data=await Playlist.resolvePlaylist(input.url);send(res,200,{ok:true,data});}
    catch(error){send(res,400,{ok:false,code:error.code||'PLAYLIST_FAILED',message:error.message||'歌单解析失败'});}
    return;
   }
   let room,result;
   // Keep read/mutate/write synchronous: one Node.js process owns this database.
   if(action==='create'){
    const id=crypto.randomBytes(6).toString('hex').toUpperCase();room=Core.createRoom(id,crypto.randomBytes(24).toString('hex'),actor,input);result=Core.snapshot(room,actor);
   }else{
    const row=get.get(String(roomId||''));room=row?JSON.parse(row.data):null;
    if(action==='demo'){
      Core.operate(room,actor,'get');
      if(room.host!==actor)throw new Core.AppError('FORBIDDEN','只有房主可以装入示例');
      if(room.members.some(m=>m.id!==actor&&!m.id.startsWith('sample:')))throw new Core.AppError('FORBIDDEN','已有真实成员，不能装入示例');
      const Music=require('../shared/music');const songs=Music.parse(Music.samples).songs;
      for(const [i,name]of ['小满','阿舟','可可'].entries()){
       const a='sample:'+i;Core.operate(room,a,'join',{nickname:name});
       const prepared=Music.prepare(songs.filter((_,n)=>n<8||n%3!==i),room.salt);
       Core.operate(room,a,'submit',{hashes:prepared.map(s=>s.hash),items:prepared.map(({hash,titleHash})=>({hash,titleHash}))});
       const common=Core.matchCounts(room);const labels=prepared.filter(s=>common.has(s.hash)).map(({hash,title,artist})=>({hash,title,artist}));
       if(labels.length)Core.operate(room,a,'reveal',{labels});
      }
      result=Core.snapshot(room,actor);
    }else result=Core.operate(room,actor,action,input);
   }
   if(room.closed)remove.run(room.id);else save.run(room.id,JSON.stringify(room),room.expires);
   send(res,200,{ok:true,data:result});return;
  }
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return;}
  const files={'/':'index.html','/index.html':'index.html','/app.js':'app.js','/style.css':'style.css','/music.js':'music.js','/favicon.svg':'favicon.svg'};
  const file=Object.hasOwn(files,url.pathname)?files[url.pathname]:null;if(!file){res.writeHead(404);res.end('Not found');return;}
  const content=await fs.promises.readFile(path.join(__dirname,'public',file));
  res.writeHead(200,{'Content-Type':mime[path.extname(file)],'Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:content);
 }catch(e){
  if(res.destroyed)return;
  if(e instanceof Core.AppError)send(res,400,{ok:false,code:e.code,message:e.message});else send(res,500,{ok:false,code:'INTERNAL',message:'服务暂不可用'});
 }
});
const timer=setInterval(()=>{purge.run(Date.now());for(const [key,v]of rates)if(v.until<Date.now())rates.delete(key);},60000);timer.unref();
server.on('error',error=>{
 clearInterval(timer);db.close();
 const code=['EADDRINUSE','EACCES','EADDRNOTAVAIL'].includes(error.code)?error.code:'LISTEN';
 process.stderr.write('HEPAI_START_FAILED '+code+'\n');process.exitCode=1;
});
server.listen(config.port,config.host,()=>process.stdout.write('HEPAI_READY port='+server.address().port+'\n'));
let stopping=false;
function shutdown(){
 if(stopping)return;stopping=true;clearInterval(timer);
 const deadline=setTimeout(()=>server.closeAllConnections(),8000);deadline.unref();
 server.close(()=>{clearTimeout(deadline);db.close();});
}
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
}
try{start();}catch(error){process.stderr.write('HEPAI_START_FAILED '+(error.safeCode||'INITIALIZATION')+'\n');process.exitCode=1;}
