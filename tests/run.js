'use strict';
const assert=require('node:assert/strict');const crypto=require('node:crypto');const fs=require('node:fs');const path=require('node:path');const os=require('node:os');const {spawn}=require('node:child_process');
const Core=require('../shared/core');const M=require('../miniprogram/utils/music');
const testCases=[];const test=(name,fn)=>testCases.push([name,fn]);const H=n=>crypto.createHash('sha256').update(n).digest('hex');
function room(){return Core.createRoom('TESTROOM','test-room-salt','owner',{name:'测试包厢',nickname:'甲'});}
function rejects(fn,code){let ok=false;try{fn();}catch(e){ok=e.code===code;}assert.ok(ok);}
test('sha256_utf8_and_padding',()=>{for(const s of ['', 'abc','晴天 - 周杰伦','a'.repeat(56),'a'.repeat(65),'🎤合拍'])assert.ok(M.sha256(s)===H(s));});
test('import_formats_normalization_dedup',()=>{
 const csv=M.parse('歌名,歌手\n"晴天",周杰伦\n晴天 - 周杰伦\n十年 - 陳奕迅\n未知歌曲\n');assert.ok(csv.songs.length===2&&csv.duplicates===1&&csv.rejected===1);
 const json=M.parse('[{"name":"小幸运","artists":[{"name":"田馥甄"}]}]');assert.ok(json.songs.length===1);
 assert.ok(M.parse('https://music.163.com/playlist?id=123').link);
 assert.ok(M.norm('十年（Live）')===M.norm('十年')&&M.norm('陳奕迅')===M.norm('陈奕迅'));
 assert.ok(M.prepare(csv.songs,'a')[0].hash!==M.prepare(csv.songs,'b')[0].hash);
});
test('playlist_links_and_conversion',()=>{
 const share=M.playlistLink('分享歌单《我喜欢的音乐》https://music.163.com/playlist?id=1111111111&uct2=example');
 assert.ok(share&&share.provider==='netease'&&share.label==='网易云音乐'&&share.kind==='playlist'&&share.id==='1111111111');
 assert.ok(M.playlistLink('https://y.music.163.com/m/playlist?id=123&userid=1').id==='123');
 assert.ok(M.playlistLink('https://music.163.com/#/playlist?id=123').id==='123');
 assert.ok(M.playlistLink('https://163cn.tv/abc123').kind==='short');
 assert.ok(M.playlistLink('https://music.163.com/song?id=123')===null);
 const qq=M.playlistLink('https://y.qq.com/n/ryqq/playlist/2222222222');
 assert.ok(qq&&qq.provider==='qq'&&qq.id==='2222222222');
 assert.ok(M.playlistLink('https://i.y.qq.com/n2/m/share/details/taoge.html?id=2222222222&hosteuin=xx').id==='2222222222');
 assert.ok(M.playlistLink('https://c6.y.qq.com/base/fcgi-bin/u?__=abc').kind==='short');
 const soda=M.playlistLink('https://music.douyin.com/qishui/share/playlist?playlist_id=3333333333333333333&sec_sharer_id=x');
 assert.ok(soda&&soda.provider==='qishui'&&soda.id==='3333333333333333333');
 assert.ok(M.playlistLink('https://qishui.douyin.com/s/example/').kind==='short');
 assert.ok(M.playlistLink('https://example.com/playlist?id=123')===null);
 const list=M.fromPlaylist([{title:'晴天',artist:'周杰伦'},{title:'晴天',artist:'周杰伦'},{title:'十年',artist:'陈奕迅'},{title:'没有歌手'}]);
 assert.ok(list.songs.length===2&&list.duplicates===1&&list.rejected===1);
 const many=M.fromPlaylist(Array.from({length:520},(_,i)=>({title:'歌曲'+i,artist:'歌手'})));
 assert.ok(many.songs.length===500&&many.overflow===20);
});
test('same_title_different_artist_is_uncertain',()=>{
 const r=room();Core.operate(r,'b','join',{nickname:'乙'});
 const ownerSongs=M.prepare([{title:'晴天',artist:'周杰伦'},{title:'十年',artist:'陈奕迅'}],r.salt);
 const otherSongs=M.prepare([{title:'晴天',artist:'陈奕迅'},{title:'十年',artist:'陈奕迅'}],r.salt);
 const submit=(who,list)=>Core.operate(r,who,'submit',{hashes:list.map(s=>s.hash),items:list.map(({hash,titleHash})=>({hash,titleHash}))});
 submit('owner',ownerSongs);submit('b',otherSongs);
 let s=Core.snapshot(r,'owner');
 assert.ok(s.matches.length===1&&s.uncertain.length===1);
 assert.ok(s.uncertain[0].hash===ownerSongs[0].titleHash&&s.uncertain[0].count===2&&s.uncertain[0].label===null);
 Core.operate(r,'owner','reveal',{titles:[{hash:ownerSongs[0].titleHash,title:'晴天'}]});
 s=Core.snapshot(r,'b');assert.ok(s.uncertain[0].label.title==='晴天');
 rejects(()=>Core.operate(r,'owner','reveal',{titles:[{hash:ownerSongs[0].titleHash,title:'阴天'}]}),'LABEL_MISMATCH');
 rejects(()=>Core.operate(r,'owner','reveal',{titles:[{hash:ownerSongs[1].titleHash,title:'十年'}]}),'NOT_MATCHED');
 Core.operate(r,'b','leave');
 s=Core.snapshot(r,'owner');assert.ok(s.uncertain.length===0&&Object.keys(r.titleLabels).length===0);
 const same=room();Core.operate(same,'b','join',{nickname:'乙'});
 const both=M.prepare([{title:'晴天',artist:'周杰伦'}],same.salt);
 for(const who of ['owner','b'])Core.operate(same,who,'submit',{hashes:both.map(x=>x.hash),items:both.map(({hash,titleHash})=>({hash,titleHash}))});
 const exact=Core.snapshot(same,'owner');assert.ok(exact.matches.length===1&&exact.uncertain.length===0);
});
test('all_means_all_joined_members',()=>{
 const r=room();Core.operate(r,'b','join',{nickname:'乙'});Core.operate(r,'owner','submit',{hashes:[M.sha256('test-room-salt'+'\n'+M.norm('晴天')+'|'+M.norm('周杰伦')),H('private')]});assert.ok(Core.snapshot(r,'owner').matches.length===0);
 Core.operate(r,'b','submit',{hashes:[M.sha256('test-room-salt'+'\n'+M.norm('晴天')+'|'+M.norm('周杰伦'))]});assert.ok(Core.snapshot(r,'b').matches.length===1);
 Core.operate(r,'c','join',{nickname:'丙'});assert.ok(Core.snapshot(r,'owner').matches.length===0);
 Core.operate(r,'owner','settings',{mode:'two'});assert.ok(Core.snapshot(r,'b').matches.length===1);
});
test('private_song_and_identity_never_in_snapshot',()=>{
 const r=room();Core.operate(r,'b','join',{});Core.operate(r,'owner','submit',{hashes:[H('private')]});
 const s=Core.snapshot(r,'b');assert.ok(!JSON.stringify(s).includes(H('private'))&&!s.members.some(m=>'hashes'in m||'id'in m));
 rejects(()=>Core.operate(r,'stranger','get'),'NOT_MEMBER');
});
test('reveal_requires_common_and_own_membership',()=>{
 const r=room();Core.operate(r,'b','join',{});Core.operate(r,'owner','submit',{hashes:[M.sha256('test-room-salt'+'\n'+M.norm('晴天')+'|'+M.norm('周杰伦')),H('private')]});Core.operate(r,'b','submit',{hashes:[M.sha256('test-room-salt'+'\n'+M.norm('晴天')+'|'+M.norm('周杰伦'))]});
 rejects(()=>Core.operate(r,'owner','reveal',{labels:[{hash:H('private'),title:'隐私歌曲',artist:'独有'}]}),'NOT_MATCHED');
 rejects(()=>Core.operate(r,'owner','reveal',{labels:[{hash:M.sha256('test-room-salt'+'\n'+M.norm('晴天')+'|'+M.norm('周杰伦')),title:'伪造曲名',artist:'虚构歌手'}]}),'LABEL_MISMATCH');
 Core.operate(r,'owner','reveal',{labels:[{hash:M.sha256('test-room-salt'+'\n'+M.norm('晴天')+'|'+M.norm('周杰伦')),title:'晴天',artist:'周杰伦'}]});assert.ok(Core.snapshot(r,'b').matches[0].label.title==='晴天');
});
test('votes_queue_host_rules_and_withdrawal',()=>{
 const r=room();Core.operate(r,'b','join',{});for(const a of ['owner','b'])Core.operate(r,a,'submit',{hashes:[M.sha256('test-room-salt'+'\n'+M.norm('晴天')+'|'+M.norm('周杰伦')),M.sha256('test-room-salt'+'\n'+M.norm('晴天')+'|'+M.norm('周杰伦'))]});
 assert.ok(Core.snapshot(r,'b').matches[0].count===2);
 Core.operate(r,'owner','reveal',{labels:[{hash:M.sha256('test-room-salt'+'\n'+M.norm('晴天')+'|'+M.norm('周杰伦')),title:'晴天',artist:'周杰伦'}]});
 Core.operate(r,'b','vote',{hash:M.sha256('test-room-salt'+'\n'+M.norm('晴天')+'|'+M.norm('周杰伦'))});assert.ok(Core.snapshot(r,'b').matches[0].votes===1);Core.operate(r,'b','vote',{hash:M.sha256('test-room-salt'+'\n'+M.norm('晴天')+'|'+M.norm('周杰伦'))});assert.ok(Core.snapshot(r,'b').matches[0].votes===0);
 Core.operate(r,'b','queue',{hash:M.sha256('test-room-salt'+'\n'+M.norm('晴天')+'|'+M.norm('周杰伦'))});Core.operate(r,'b','queue',{hash:M.sha256('test-room-salt'+'\n'+M.norm('晴天')+'|'+M.norm('周杰伦'))});assert.ok(r.queue.length===1);
 rejects(()=>Core.operate(r,'b','settings',{mode:'two'}),'FORBIDDEN');rejects(()=>Core.operate(r,'b','queue',{hash:M.sha256('test-room-salt'+'\n'+M.norm('晴天')+'|'+M.norm('周杰伦')),op:'remove'}),'FORBIDDEN');
 Core.operate(r,'b','leave');assert.ok(r.queue.length===0&&Object.keys(r.labels).length===0);
});
test('expiry_limits_and_host_transfer',()=>{
 const r=room();rejects(()=>Core.operate(r,'owner','get',{},Date.now()+90000000),'EXPIRED');
 rejects(()=>Core.operate(r,'owner','submit',{hashes:Array(501).fill(H('x'))}),'SONG_LIMIT');
 for(let i=0;i<11;i++)Core.operate(r,'p'+i,'join',{});rejects(()=>Core.operate(r,'overflow','join',{}),'ROOM_FULL');
 Core.operate(r,'owner','leave');assert.ok(r.host==='p0');Core.operate(r,'p0','close');assert.ok(r.closed&&r.members.length===0);
});
test('native_project_and_handlers_static_validation',()=>{
 const root=path.resolve(__dirname,'..'), app=JSON.parse(fs.readFileSync(path.join(root,'miniprogram/app.json'),'utf8'));
 for(const page of app.pages){
  const source=fs.readFileSync(path.join(root,'miniprogram',page+'.js'),'utf8'), markup=fs.readFileSync(path.join(root,'miniprogram',page+'.wxml'),'utf8');
  new(require('node:vm').Script)(source);
  assert.ok(!/<(?:br|div|span|p|h1|section)(?:\s|\/|>)/.test(markup));
  for(const match of markup.matchAll(/\b(?:bindtap|bindinput|bindchange)="([A-Za-z]+)"/g))assert.ok(new RegExp('\\b'+match[1]+'\\s*\\(').test(source));
 }
 assert.ok(fs.readFileSync(path.join(root,'shared/core.js'),'utf8')===fs.readFileSync(path.join(root,'cloudfunctions/roomApi/core.js'),'utf8'));
 assert.ok(fs.readFileSync(path.join(root,'shared/playlist.js'),'utf8')===fs.readFileSync(path.join(root,'cloudfunctions/roomApi/playlist.js'),'utf8'));
});
test('native_demo_create_import_and_match',async()=>{
 const data=new Map();global.wx={getStorageSync:key=>data.get(key),setStorageSync:(key,v)=>data.set(key,v)};global.getApp=()=>({globalData:{demo:true}});
 try{
  const S=require('../miniprogram/utils/service');let r=await S.request('create',null,{name:'原生演示测试'});await S.seed(r.id);
  const songs=M.parse(M.samples).songs;S.setLocal('songs',songs);
  r=await S.request('submit',r.id,{hashes:M.prepare(songs,r.salt).map(s=>s.hash)});r=await S.reveal(r);
  assert.ok(r.members.length===4&&r.matches.length===8&&r.matches.every(m=>m.label));
  await S.request('leave',r.id);assert.ok(S.getLocal('songs',[]).length===12);
 }finally{delete global.wx;delete global.getApp;}
});
test('http_multiclient_privacy_csrf_and_persistence',async()=>{
 const runtime=path.resolve(__dirname,'../.runtime');fs.mkdirSync(runtime,{recursive:true});
 const dir=fs.mkdtempSync(path.join(runtime,'qa-')),port=4191,base='http://127.0.0.1:'+port;
 let child,stage='launch';
 async function launch(){child=spawn(process.execPath,[path.resolve(__dirname,'../web/server.js')],{env:{...process.env,HEPAI_PORT:String(port),HEPAI_DATA_DIR:dir},stdio:['ignore','pipe','pipe'],windowsHide:true});child.stdout.resume();child.stderr.resume();let alive=false;for(let i=0;i<100;i++){try{const r=await fetch(base+'/api/health');if(r.ok){alive=true;break;}}catch(_){}await new Promise(resolve=>setTimeout(resolve,50));}assert.ok(alive);}
 async function stop(){if(!child||child.exitCode!==null)return;await new Promise(resolve=>{child.once('exit',resolve);child.kill();});}
 function client(){let cookie='';return async(action,id,input={},headers={})=>{const r=await fetch(base+'/api',{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...headers},body:JSON.stringify({action,roomId:id,input})});if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];return{status:r.status,...await r.json()};};}
 try{
  await launch();stage='create';const a=client(),b=client(),stranger=client();
  const created=await a('create',null,{name:'集成测试',nickname:'甲'});assert.ok(created.ok);const r=created.data;
  stage='join';assert.ok(!(await stranger('get',r.id)).ok);await b('join',r.id,{nickname:'乙'});
  const common=M.prepare([{title:'晴天',artist:'周杰伦'}],r.salt)[0];const secret=M.prepare([{title:'单人独有曲目',artist:'独有歌手'}],r.salt)[0];
  const titleA=M.prepare([{title:'阴天',artist:'李宗盛'}],r.salt)[0],titleB=M.prepare([{title:'阴天',artist:'莫文蔚'}],r.salt)[0];
  const items=list=>list.map(({hash,titleHash})=>({hash,titleHash}));
  stage='submit';await a('submit',r.id,{hashes:[common.hash,secret.hash,titleA.hash],items:items([common,secret,titleA])});await b('submit',r.id,{hashes:[common.hash,titleB.hash],items:items([common,titleB])});
  let data=(await b('get',r.id)).data;assert.ok(data.matches.length===1&&data.uncertain.length===1&&data.uncertain[0].hash===titleA.titleHash&&!JSON.stringify(data).includes(secret.hash));
  stage='reveal';await a('reveal',r.id,{labels:[{hash:common.hash,title:common.title,artist:common.artist}],titles:[{hash:titleA.titleHash,title:'阴天'}]});await b('queue',r.id,{hash:common.hash});
  assert.ok((await b('get',r.id)).data.uncertain[0].label.title==='阴天');
  assert.ok(!(await b('settings',r.id,{mode:'two'})).ok);
  const cross=await a('settings',r.id,{mode:'two'},{Origin:'https://example.org'});assert.ok(cross.status===403);
  stage='restart';await stop();await launch();data=(await a('get',r.id)).data;assert.ok(data.matches.length===1&&data.queue.length===1);
  stage='withdraw';await b('leave',r.id);data=(await a('get',r.id)).data;assert.ok(data.matches.length===0&&data.queue.length===0);
  await a('close',r.id);assert.ok(!(await a('get',r.id)).ok);
 }catch(_){const error=new Error('HTTP_'+stage.toUpperCase());error.safeStage=stage;throw error;}finally{await stop();assert.ok(path.resolve(dir).startsWith(runtime+path.sep));fs.rmSync(dir,{recursive:true,force:true});}
});
(async()=>{
 let passed=0;const results=[];
 for(const[name,fn]of testCases){try{await fn();passed++;results.push({name,status:'PASS'});}catch(err){results.push({name,status:'FAIL',stage:['launch','create','join','submit','reveal','restart','withdraw'].includes(err.safeStage)?err.safeStage:undefined});}}
 // Exact allowlisted fields only. No exception, cookies, identities, bodies, or logs.
 process.stdout.write(JSON.stringify({passed,total:testCases.length,results})+'\n');
 process.exitCode=passed===testCases.length?0:1;
})();
