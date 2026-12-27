'use strict';
const M=window.HepaiMusic;
const $=s=>document.querySelector(s);
const icons={home:'M3 10l9-7 9 7v10H3z M9 20v-7h6v7',music:'M9 18V5l12-2v13 M9 5l12-2 M6 21c2 0 3-1 3-3s-2-3-4-2-3 5 1 5z M18 19c2 0 3-1 3-3s-2-3-4-2-3 5 1 5z',users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',shield:'M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6z M8 12l3 3 5-6',heart:'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8',search:'M21 21l-5-5 M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14',share:'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M8.5 10.5l7-4 M8.5 13.5l7 4',download:'M12 3v12 M7 10l5 5 5-5 M4 17v4h16v-4',arrow:'M7 17L17 7 M7 7h10v10',clock:'M12 8v5l3 2 M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20',file:'M14 2H6v20h14V8z M14 2v6h6 M9 13h8 M9 17h5',grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',help:'M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3 M12 17h.01 M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20',wechat:'M14 16c-1 .5-3 1-5 0l-5 2 1-4C0 9 4 3 10 3c6 0 10 5 8 9 M14 12c-5 0-7 6-3 8 2 1 4 1 6 0l4 1-1-3c2-3 0-6-6-6z'};
function icon(name){return'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(icons[name]||icons.music)+'"/></svg>';}
function e(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function local(key,fallback){try{return JSON.parse(localStorage.getItem('hepai:'+key))??fallback;}catch(_){return fallback;}}
function store(key,v){localStorage.setItem('hepai:'+key,JSON.stringify(v));}
const state={room:null,nickname:local('nickname','林林'),songs:local('songs',[]),tab:'matches',search:'',sort:'default',demo:false,loading:false};
let pending=0,refreshing=false,resolved=null;
function currentImport(){
 const text=$('#import-text').value;
 if(resolved&&resolved.text!==text)resolved=null;
 return resolved?resolved.result:M.parse(text);
}
async function api(action,roomId,input={}){
 const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,roomId,input})});
 const r=await res.json();if(!r.ok)throw new Error(r.message||'操作失败');return r.data;
}
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('show'),3500);}
function modal(content){$('#dialog-root').innerHTML='<div class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true" tabindex="-1">'+content+'</section></div>';$('.modal').focus();}
function closeModal(){$('#dialog-root').innerHTML='';}
function modalHead(title,sub){return'<div class="modal-top"><h2>'+title+'</h2><button class="modal-close" data-action="close" aria-label="关闭">×</button></div><p class="subtitle">'+sub+'</p>';}
function art(){return'<div class="hero-art" aria-hidden="true"><div class="record one"><div class="record-label">♫</div></div><div class="record two"><div class="record-label">♪</div></div><span class="floating-note">♪</span><span class="star">✦</span></div>';}
function logo(){return'<div class="logo"><span class="mark">≈</span><div><div class="logo-cn">合拍</div><div class="logo-en">SING IN SYNC</div></div></div>';}
function layout(body){
 $('#app').innerHTML='<div class="shell"><aside class="sidebar">'+logo()+'<div class="nav-label">我们的音乐空间</div><nav class="nav"><button data-action="home" class="'+(!state.room?'active':'')+'">'+icon('grid')+'发现合拍</button><button data-action="room" class="'+(state.room?'active':'')+'">'+icon('music')+'我的房间'+(state.room?'<span class="badge">1</span>':'')+'</button><button data-action="local">'+icon('heart')+'我的歌单</button></nav><div class="nav-label">关于合拍</div><nav class="nav"><button data-action="privacy">'+icon('shield')+'隐私与安全</button><button data-action="guide">'+icon('help')+'使用指南</button><button data-action="wechat">'+icon('wechat')+'微信小程序</button></nav><div class="sidebar-bottom"><div class="side-note">'+icon('music')+'<b>不同的喜欢，同一首合唱。</b>你的小众偏爱值得珍藏，<br>我们的共同旋律值得大声唱。</div><div class="profile"><span class="avatar">'+e(state.nickname.slice(0,1))+'</span><div><b>'+e(state.nickname)+'</b><small>今天也想好好唱歌</small></div><button data-action="rename" aria-label="修改昵称">⋯</button></div></div></aside><main class="main"><header class="topbar"><div class="mobile-logo"><span class="mark">≈</span>合拍</div><div class="breadcrumbs">我的空间 <span>›</span> <strong>'+(state.room?'我的房间':'发现合拍')+'</strong>'+(state.room?' <span>›</span> '+e(state.room.name):'')+'</div><div class="top-right"><span><i class="dot"></i>在线协作</span><button data-action="guide">'+icon('help')+'</button></div></header><div class="main-content">'+body+'</div></main></div>';
}
function welcome(){
 layout('<div class="welcome"><div class="welcome-grid"><div><div class="eyebrow">YOUR TASTE, OUR CHORUS.</div><h1 class="welcome-title">歌单各有偏爱，<br>总有一首<br><em>我们都会。</em></h1><div class="welcome-copy">不用交出完整歌单，就能发现共同旋律。<br>创建一个房间，把今晚的合唱交给合拍。</div>'+art()+'</div><div class="welcome-card"><h2>今晚，和谁合拍？</h2><p>从一个小房间，开始一场大合唱。</p><label class="form-label" for="nickname">大家怎么称呼你</label><input id="nickname" value="'+e(state.nickname)+'" maxlength="12" placeholder="你的开麦昵称"><label class="form-label" for="room-name">给包厢取个名字</label><input id="room-name" value="周末不打烊" maxlength="30"><button class="btn btn-primary" data-action="create">＋ 创建我们的房间</button><div style="border-top:1px solid var(--line);margin-top:24px;padding-top:20px"><div class="hint">有朋友的房间号？直接加入。</div><div class="join-row"><input id="room-code" placeholder="输入 12 位房间号" maxlength="12" aria-label="房间号"><button class="btn btn-secondary" data-action="join">加入</button></div></div><button class="btn btn-outline" data-action="demo" style="margin-top:15px">'+icon('music')+'先体验一个 4 人示例房间</button><p class="hint" style="margin:15px 0 0;text-align:center">'+icon('shield')+' 歌单留给自己，共同旋律交给我们</p></div></div><div class="how-it-works"><div><b><span class="step-num">01</span>创建房间</b><p>邀请朋友，一起集合</p></div><div><b><span class="step-num">02</span>各自导入</b><p>完整歌单，只保存在本机</p></div><div><b><span class="step-num">03</span>发现合拍</b><p>把共同听过的，唱成今晚的回忆</p></div></div></div>');
}
function ownLabels(room){return new Map(M.prepare(state.songs,room.salt).map(s=>[s.hash,s]));}
function ownTitles(room){const map=new Map();for(const s of M.prepare(state.songs,room.salt))if(!map.has(s.titleHash))map.set(s.titleHash,s);return map;}
function songData(){const own=ownLabels(state.room);return state.room.matches.map((m,i)=>({...m,...(m.label||own.get(m.hash)||{title:'等待公开曲名',artist:'知晓歌曲的成员上线后补全'}),index:i}));}
function roomView(){
 const r=state.room;if(!r)return welcome();
 const queueSet=new Set(r.queue.map(q=>q.hash));
 let songs=songData().filter(s=>(s.title+s.artist).toLowerCase().includes(state.search.toLowerCase()));
 if(state.sort==='votes')songs.sort((a,b)=>b.votes-a.votes||b.count-a.count);
 if(state.sort==='title')songs.sort((a,b)=>a.title.localeCompare(b.title,'zh-CN'));
 const rows=songs.map((s,i)=>'<div class="song-row"><span class="song-number">'+String(i+1).padStart(2,'0')+'</span><div class="song-title-group"><div class="cover c'+s.index%6+'">'+e(s.title.slice(0,2))+'</div><div class="song-info"><b>'+e(s.title)+'</b><small>'+e(s.artist)+'</small></div></div><span class="match-tag '+(s.count===r.members.length?'all':'')+'">'+(s.count===r.members.length?'✦ 全员合拍':s.count+' 人都听过')+'</span><button class="vote '+(s.voted?'voted':'')+'" data-action="vote" data-hash="'+s.hash+'" aria-label="为'+e(s.title)+'投票">'+icon('heart')+s.votes+'</button><button class="add-song '+(queueSet.has(s.hash)?'queued':'')+'" data-action="queue" data-hash="'+s.hash+'" aria-label="将'+e(s.title)+'加入待唱">'+(queueSet.has(s.hash)?'✓':'＋')+'</button></div>').join('');
 const empty='<div class="empty"><div class="empty-icon">♫</div><b>'+(state.search?'没有找到这首歌':'共同的旋律，马上就来。')+'</b>'+(state.search?'试试其他歌名或歌手':'先导入歌单，再邀请朋友一起加入。默认需要所有成员命中。')+(!state.search?'<br><button class="btn btn-secondary" data-action="import">导入我的歌单 ↗</button>':'')+'</div>';
 const ownTitleMap=ownTitles(r);
 const uncertain=(r.uncertain||[]).map((u,i)=>({...u,index:i,own:ownTitleMap.get(u.hash)||null,title:u.label?u.label.title:'等待公开歌名'}));
 const uncertainRows=uncertain.map((u,i)=>'<div class="song-row"><span class="song-number">'+String(i+1).padStart(2,'0')+'</span><div class="song-title-group"><div class="cover c'+i%6+'">'+e(u.title.slice(0,2))+'</div><div class="song-info"><b>'+e(u.title)+'</b><small>'+(u.own?'你的是：'+e(u.own.artist):'歌名相同，歌手不同')+'</small></div></div><span class="match-tag">存疑 · '+u.count+' 人</span><span class="song-number"></span><span></span></div>').join('');
 const list=state.tab==='uncertain'?'<div class="song-list" style="margin-top:18px">'+(uncertain.length?'<div class="list-head"><span>#</span><span>歌曲 / 歌手</span><span>状态</span><span></span><span></span></div>'+uncertainRows:'<div class="empty"><div class="empty-icon">?</div><b>没有同名不同歌手的曲目</b>大家的歌单里，暂时没有歌名相同、歌手不同的情况。</div>')+'</div>':state.tab==='matches'?'<div class="tools"><div class="searchbox">'+icon('search')+'<input id="search" placeholder="搜索歌名、歌手…" value="'+e(state.search)+'" aria-label="搜索歌曲"></div><select id="sort" aria-label="歌曲排序"><option value="default" '+(state.sort==='default'?'selected':'')+'>按合拍人数排序</option><option value="votes" '+(state.sort==='votes'?'selected':'')+'>按想唱票数排序</option><option value="title" '+(state.sort==='title'?'selected':'')+'>按歌名排序</option></select></div><div class="song-list">'+(songs.length?'<div class="list-head"><span>#</span><span>歌曲 / 歌手</span><span>合拍指数</span><span>想唱</span><span>点歌</span></div>'+rows:empty)+'</div>':'<div class="song-list" style="margin-top:18px">'+(r.queue.length?r.queue.map((q,i)=>'<div class="queue-row"><span class="song-number">'+String(i+1).padStart(2,'0')+'</span><div class="cover c'+i%6+'">'+e(q.label?.title.slice(0,2)||'♫')+'</div><div class="song-info '+(q.sung?'sung':'')+'"><b>'+e(q.label?.title||'共同曲目')+'</b><small>'+e(q.label?.artist||'')+' · '+(q.sung?'已唱':'待唱')+'</small></div>'+(r.isHost?'<button class="btn btn-secondary btn-small" data-action="sung" data-hash="'+q.hash+'">'+(q.sung?'重唱':'唱完了')+'</button><button class="text-button" data-action="unqueue" data-hash="'+q.hash+'" aria-label="移出队列">×</button>':'')+'</div>').join(''):'<div class="empty"><div class="empty-icon">♬</div><b>今晚的第一首，交给你。</b>点击共同歌单里的 ＋，安排今晚的合唱。</div>')+'</div>';
 const memberAvatars=r.members.slice(0,5).map(m=>'<div class="avatar a'+m.color+' '+(!m.ready?'wait':'')+'" title="'+e(m.name)+'">'+e(m.name.slice(0,1))+'</div>').join('');
 layout('<div class="page-heading"><div><div class="eyebrow">OUR LITTLE MUSIC ROOM</div><h1>'+e(r.name)+' <span style="font-size:19px">☀</span></h1><p>不必口味相同，也能唱到一起。 <span style="margin-left:10px;color:#b1b8a6">24 小时有效</span></p></div><div class="room-actions"><button class="btn btn-outline btn-small" data-action="new">＋ 新房间</button><button class="btn btn-primary" data-action="share">'+icon('share')+'邀请好友</button></div></div>'+(state.demo?'<div class="demo-banner"><span>示例房间 · 3 位虚拟朋友及示例歌单，用来体验匹配流程</span><button data-action="new">创建真实房间 →</button></div>':'')+'<div class="content-grid"><div class="main-column"><section class="hero"><div class="hero-copy"><div class="hero-label">'+icon('music')+' 只分享交集，不定义喜好</div><h2>把喜欢留给自己，<br>把合唱留给我们。</h2><p>那些一起听过的歌，正等着被我们一起唱响。</p></div>'+art()+'</section><div class="stats"><div class="stat"><div class="stat-icon">'+icon('music')+'</div><div><div class="stat-value">'+r.matches.length+'<small>首</small></div><div class="stat-name">找到的共同旋律</div></div></div><div class="stat"><div class="stat-icon">'+icon('users')+'</div><div><div class="stat-value">'+r.members.length+'<small>位</small></div><div class="stat-name">今晚的合唱搭子</div></div></div><div class="stat"><div class="stat-icon">'+icon('file')+'</div><div><div class="stat-value">'+r.queue.length+'<small>首</small></div><div class="stat-name">已经准备好开唱</div></div></div></div><section class="section"><div class="tabs"><button class="'+(state.tab==='matches'?'active':'')+'" data-action="matches">共同歌单 <span class="count">'+r.matches.length+'</span></button><button class="'+(state.tab==='queue'?'active':'')+'" data-action="queue-tab">待唱队列 <span class="count">'+r.queue.length+'</span></button><button class="'+(state.tab==='uncertain'?'active':'')+'" data-action="uncertain">存疑 <span class="count">'+uncertain.length+'</span></button><button class="export" data-action="export">'+icon('download')+'导出歌单</button></div>'+list+'<div class="list-footer"><span>共 '+(state.tab==='matches'?songs.length:state.tab==='uncertain'?uncertain.length:r.queue.length)+' 首 · '+(state.tab==='uncertain'?'同名不同歌手，不参与投票和点歌':(r.mode==='all'?'所有成员':r.mode==='majority'?'至少半数成员':'至少 2 人')+'命中才展示 <button class="text-button" data-action="rules">调整</button>')+'</span><span>'+icon('shield')+' '+(state.tab==='uncertain'?'存疑曲目只公开歌名':'只展示共同命中的歌')+'</span></div></section><div class="footer-actions"><button class="danger" data-action="leave">退出房间并撤回摘要</button>'+(r.isHost?'<button class="danger" data-action="end">结束并清空房间</button>':'')+'</div></div><aside class="right-column"><section class="panel"><div class="panel-heading"><h3>今晚的合唱搭子</h3><small>'+r.members.length+' / 12 人</small></div><div class="member-avatars">'+memberAvatars+(r.members.length<6?'<button class="avatar invite" data-action="share" aria-label="邀请好友">＋</button>':'')+'</div><div class="progress-summary"><span>歌单准备进度</span><strong>'+r.ready+'/'+r.members.length+' 已就位</strong></div><div class="progressbar"><span style="width:'+r.ready/r.members.length*100+'%"></span></div>'+r.members.map(m=>'<div class="member-row"><div class="name"><span class="mini-dot"></span>'+e(m.name)+(m.isHost?'<i>房主</i>':'')+(m.isMe?'<i>我</i>':'')+'</div><span class="status '+(!m.ready?'wait':'')+'">'+(m.ready?'✓ 已就位':'等待导入')+'</span></div>').join('')+'<button class="btn btn-outline full" data-action="share">'+icon('share')+'喊朋友来一起唱</button></section><section class="panel playlist-panel"><div class="upload-illustration">🎶</div><h3>'+(r.mySubmitted?'你的歌单已私密就位':'你的歌单，就差你啦')+'</h3><p>'+(r.mySubmitted?'命中的共同歌曲已准备好。<br>你的小众偏爱，仍然只属于你。':'导入你喜欢的歌曲，<br>看看哪些是我们的共同主场。')+'</p><button class="btn btn-dark full" data-action="import">'+icon('file')+(r.mySubmitted?'更新我的歌单':'导入我的歌单')+' '+icon('arrow')+'</button></section><section class="panel privacy-panel"><h3>'+icon('shield')+'你的喜欢，值得被保护</h3><p>完整歌单留在本机。房间只接收匹配摘要，只有达到门槛的共同曲名和同名存疑歌名会被公开。</p><button class="text-button" data-action="privacy">了解合拍的隐私机制 ↗</button></section><div class="smallprint">'+icon('clock')+' 享受当下的合拍，房间 24 小时后失效。<br>好听的歌很多，和你们一起唱才特别。</div></aside></div>');
}
async function reveal(room){
 const prepared=M.prepare(state.songs,room.salt),own=new Map(prepared.map(s=>[s.hash,s])),titles=new Map();
 for(const s of prepared)if(!titles.has(s.titleHash))titles.set(s.titleHash,s);
 const labels=room.matches.filter(m=>!m.label&&own.has(m.hash)).map(m=>{const s=own.get(m.hash);return{hash:m.hash,title:s.title,artist:s.artist};});
 const revealTitles=(room.uncertain||[]).filter(u=>!u.label&&titles.has(u.hash)).map(u=>({hash:u.hash,title:titles.get(u.hash).title}));
 return labels.length||revealTitles.length?api('reveal',room.id,{labels,titles:revealTitles}):room;
}
async function refresh(quiet=false){
 if(!state.room||refreshing||pending)return;refreshing=true;
 try{let r=await api('get',state.room.id);r=await reveal(r);const changed=r.revision!==state.room.revision;state.room=r;if(changed)roomView();}catch(err){if(!quiet)toast(err.message);}finally{refreshing=false;}
}
function setRoom(r){state.room=r;store('lastRoom',r.id);history.replaceState(null,'','?room='+encodeURIComponent(r.id)+(state.demo?'&example=1':''));roomView();}
async function create(demo=false){
 state.nickname=$('#nickname')?.value.trim()||state.nickname||'我';store('nickname',state.nickname);
 const r=await api('create',null,{name:demo?'周末不打烊':$('#room-name')?.value||'今晚，一起开麦',nickname:state.nickname});
 state.demo=demo;
 if(demo){state.songs=M.parse(M.samples).songs;store('songs',state.songs);await api('submit',r.id,{hashes:M.prepare(state.songs,r.salt).map(s=>s.hash)});await api('demo',r.id);setRoom(await reveal(await api('get',r.id)));}
 else setRoom(r);
}
function importDialog(){
 if(!state.room){toast('请先创建或加入房间');return;}
 resolved=null;
 modal(modalHead('带上你的拿手歌。','歌名和歌手在当前设备解析，完整歌单不上传。<br>支持每行「歌名 - 歌手」、TXT / CSV / JSON，也可粘贴网易云音乐 / QQ 音乐 / 汽水音乐歌单链接解析。')+'<textarea id="import-text" rows="7" placeholder="晴天 - 周杰伦&#10;十年 - 陈奕迅&#10;小幸运 - 田馥甄" aria-label="歌单内容">'+e(state.songs.map(s=>s.title+' - '+s.artist).join('\n'))+'</textarea><div class="actions"><button class="btn btn-outline" data-action="paste">从剪贴板粘贴</button><button class="btn btn-outline" data-action="file">'+icon('file')+'导入文件</button><button class="btn btn-secondary" data-action="sample">试用示例</button></div><input type="file" id="file-input" accept=".txt,.csv,.json" hidden><div id="import-preview"></div><label class="consent"><input id="consent" type="checkbox" checked>我同意：达到房间门槛的共同曲名，以及歌名相同、歌手不同的存疑歌名，可以公开给房间成员。完整歌单仅保存在当前设备。</label><button class="btn btn-primary full" data-action="submit-import" id="submit-import">确认私密导入</button><div class="hint" style="margin-top:14px;text-align:center">每人最多 500 首 · 本机标准化 · 不读取音乐账号密码</div>');
 updateImport();
}
function updateImport(){
 const text=$('#import-text').value,p=currentImport();const b=$('#submit-import');b.disabled=!p.songs.length||!$('#consent').checked;
 b.textContent='确认导入 '+p.songs.length+' 首 · 私密匹配';
 const link=p.link?M.playlistLink(text):null;
 const linkNotice=link?'<div class="notice">识别到「'+e(link.label)+'」歌单链接。解析时由服务器访问'+e(link.label)+'公开接口获取歌名和歌手，不读取你的账号，歌曲仍只保存在本机。<div style="margin-top:10px"><button class="btn btn-secondary btn-small" data-action="resolve-link">解析歌单</button></div></div>':'<div class="notice">已识别音乐平台链接。当前支持网易云音乐、QQ 音乐和汽水音乐的公开歌单，其他平台请在原平台导出歌名和歌手后粘贴，或导入 TXT / CSV / JSON 文件。</div>';
 $('#import-preview').innerHTML=p.link?linkNotice:p.error?'<div class="notice">'+e(p.error)+'</div>':'<div class="import-result">识别到 <strong>'+p.songs.length+'</strong> 首 · 去重 '+p.duplicates+' 首 · 忽略 '+p.rejected+' 行'+(p.overflow?' · 超出 500 首已截取':'')+'</div>'+p.songs.slice(0,4).map(s=>'<div class="preview-song"><span>'+e(s.title)+'</span><span>'+e(s.artist)+'</span></div>').join('');
}
function privacy(){modal(modalHead('偏好属于你，合唱属于我们。','我们尽量少收集，也把实际边界讲清楚。')+'<div class="privacy-item"><h3>01　完整歌单只在本机</h3><p>本机解析歌名、歌手，标准化后生成带房间盐值的 SHA-256 摘要。服务器仅保存摘要与昵称，不接收完整原始歌单。为发现歌名相同、歌手不同的曲目，还会额外上传一层加盐的歌名摘要。解析网易云音乐、QQ 音乐或汽水音乐的公开歌单时，服务器只按链接读取歌名和歌手，不登录账号、不保存链接。当前不调用外部 AI。</p></div><div class="privacy-item"><h3>02　只公开符合门槛的共同曲名</h3><p>默认需要所有已加入成员命中，至少 2 人。门槛可由房主调整。命中后由参与者设备公开曲名与歌手，不公开歌曲属于哪位成员。歌名相同、歌手不同的曲目会单列为「存疑」，只公开歌名，歌手只在你自己的设备上显示。</p></div><div class="privacy-item"><h3>03　摘要不等于绝对匿名</h3><p>歌曲是可枚举数据，恶意参与者或服务端仍可能猜测摘要。这是数据最小化方案，不是密码学私有集合求交。标准化目前按歌名与歌手处理，只包含少量繁简映射；同名翻唱不会自动合并。</p></div><div class="privacy-item"><h3>04　退出、到期与删除</h3><p>退出房间将撤回你的摘要；结束房间将清空服务端记录。24 小时后拒绝访问，网页服务每分钟清理过期房间。本机歌单由你手动删除。已经公开的曲目无法从他人的截图或记忆中撤回。</p></div><div class="actions"><button class="btn btn-outline" data-action="delete-local">删除本机歌单（'+state.songs.length+' 首）</button><button class="btn btn-secondary" data-action="close">我了解了</button></div>');}
function share(){if(!state.room)return;const link=location.origin+'/?room='+state.room.id;modal(modalHead('好听的歌，喊朋友一起唱。','将邀请链接发给朋友，他们可以直接加入房间。')+'<div class="room-share">'+e(state.room.id)+'</div><div class="hint" style="text-align:center">12 位房间号 · '+(state.demo?'当前含虚拟示例成员':'仅邀请信任的朋友')+'</div><label class="form-label" for="share-url">房间邀请链接</label><input id="share-url" readonly value="'+e(link)+'"><div class="actions"><button class="btn btn-primary" data-action="copy-link">复制邀请链接</button><button class="btn btn-outline" data-action="copy-code">复制房间号</button></div><div class="notice">'+(['localhost','127.0.0.1','[::1]'].includes(location.hostname)?'当前使用本机地址，其他设备请使用服务器地址打开页面后再分享邀请链接。':'朋友打开邀请链接，即可在各自设备上加入同一房间。请只邀请信任的人。')+'</div>');}
async function copy(text){try{await navigator.clipboard.writeText(text);toast('已复制');}catch(_){modal(modalHead('请手动复制','当前浏览器未开放剪贴板权限。')+'<textarea readonly rows="8">'+e(text)+'</textarea>');}}
async function execute(action,target){
 const r=state.room,h=target.dataset.hash;
 if(action==='close'){closeModal();return;}
 if(action==='home'||action==='new'){state.room=null;state.demo=false;history.replaceState(null,'',location.pathname);welcome();return;}
 if(action==='room'){if(r)roomView();else{const id=local('lastRoom','');if(id){setRoom(await api('get',id));}else toast('先创建一个我们的房间吧');}return;}
 if(action==='create'){await create();return;}
 if(action==='demo'){await create(true);return;}
 if(action==='join'){const id=$('#room-code').value.trim().toUpperCase();if(!/^[A-F0-9]{12}$/.test(id)){toast('请输入有效的 12 位房间号');return;}state.nickname=$('#nickname')?.value.trim()||state.nickname;store('nickname',state.nickname);state.demo=false;setRoom(await api('join',id,{nickname:state.nickname}));return;}
 if(action==='import'){importDialog();return;}
 if(action==='privacy'){privacy();return;}
 if(action==='share'){share();return;}
 if(action==='copy-link'){await copy($('#share-url').value);return;}
 if(action==='copy-code'){await copy(r.id);return;}
 if(action==='matches'||action==='queue-tab'||action==='uncertain'){state.tab=action==='matches'?'matches':action==='uncertain'?'uncertain':'queue';roomView();return;}
 if(action==='local'){modal(modalHead('我的歌单，只给自己看。','当前设备保存了 '+state.songs.length+' 首歌曲。退出房间不会删除本机歌单。')+'<div style="max-height:320px;overflow:auto">'+(state.songs.length?state.songs.map(s=>'<div class="preview-song"><span>'+e(s.title)+'</span><span>'+e(s.artist)+'</span></div>').join(''):'<p class="hint">还没有本机歌单。加入房间后即可导入。</p>')+'</div><div class="actions"><button class="btn btn-primary" data-action="import">更新歌单</button><button class="btn btn-outline" data-action="delete-local">删除本机歌单</button></div>');return;}
 if(action==='delete-local'){modal(modalHead('删除当前设备的歌单？','此操作只清除本机歌名和歌手。若要撤回房间摘要，请先退出相应房间。')+'<div class="actions"><button class="btn btn-outline" data-action="close">保留</button><button class="btn btn-primary" data-action="confirm-delete-local">确认删除</button></div>');return;}
 if(action==='confirm-delete-local'){state.songs=[];localStorage.removeItem('hepai:songs');closeModal();toast('本机歌单已删除');return;}
 if(action==='guide'){modal(modalHead('三步，找到今晚的共同主场。','浏览器客户端连接同一服务端，房间和共同曲目自动同步。')+'<div class="privacy-item"><h3>01　创建房间，邀请朋友</h3><p>每个房间最多 12 人，24 小时有效。进入房间即计入「所有成员」的匹配人数，尚未导入的朋友会影响全员匹配结果。</p></div><div class="privacy-item"><h3>02　各自粘贴或导入歌单</h3><p>每行一首「歌名 - 歌手」。支持 UTF-8 TXT、两列 CSV，以及含 title / artist 字段的 JSON 数组；也可直接粘贴网易云音乐、QQ 音乐或汽水音乐的公开歌单链接解析。其他平台请先在原平台导出歌名和歌手。</p></div><div class="privacy-item"><h3>03　一起点歌，轮流开麦</h3><p>共同歌曲出现后，点击爱心投想唱票，点击 ＋ 加入待唱队列。歌名相同、歌手不同的曲目会单列在「存疑」，只公开歌名，不能投票或点歌。房主可以标记已唱和移除；任何成员都能导出共同曲目。本版本不播放、下载或提供伴奏音源。</p></div><button class="btn btn-secondary full" data-action="close" style="margin-top:20px">开始合拍</button>');return;}
 if(action==='wechat'){modal(modalHead('为微信聚会而生。','已提供原生微信小程序工程，无需用 WebView 套壳。')+'<div class="privacy-item"><h3>原生页面 + 微信云开发</h3><p>支持微信会话分享、房间号加入、本机导入、共同曲目、投票与待唱队列。默认游客演示可在开发者工具查看；好友同房需绑定真实 AppID、启用云环境并部署云函数。</p></div><div class="notice">小程序工程、云函数和部署说明已经包含在交付文件夹中。网页版通过浏览器连接 Linux 服务端；小程序正式联网仍需单独配置微信云开发。</div><button class="btn btn-secondary full" data-action="close">了解</button>');return;}
 if(action==='rename'){modal(modalHead('换一个开麦昵称','新昵称将在下次加入房间时同步。')+'<input id="new-nickname" value="'+e(state.nickname)+'" maxlength="12"><button class="btn btn-primary full" data-action="save-name" style="margin-top:20px">保存昵称</button>');return;}
 if(action==='save-name'){state.nickname=$('#new-nickname').value.trim()||'我';store('nickname',state.nickname);if(r)await api('join',r.id,{nickname:state.nickname});closeModal();if(r){state.room=await api('get',r.id);roomView();}else welcome();return;}
 if(action==='resolve-link'){
  const data=await api('playlist',null,{url:$('#import-text').value.trim()});
  const text=data.songs.map(s=>s.title+' - '+s.artist).join('\n');
  resolved={text,result:M.fromPlaylist(data.songs)};
  $('#import-text').value=text;updateImport();
  toast('已解析「'+data.name+'」'+resolved.result.songs.length+' 首'+(data.truncated?' · 仅取前 500 首':''));
  return;
 }
 if(action==='paste'){try{$('#import-text').value=await navigator.clipboard.readText();updateImport();}catch(_){toast('请在文本框中手动粘贴');}return;}
 if(action==='sample'){$('#import-text').value=M.samples;updateImport();return;}
 if(action==='file'){$('#file-input').click();return;}
 if(action==='submit-import'){
  const parsed=currentImport();if(!parsed.songs.length||!$('#consent').checked)return;
  const room=await api('get',r.id),prepared=M.prepare(parsed.songs,room.salt);
  await api('submit',r.id,{hashes:prepared.map(s=>s.hash),items:prepared.map(s=>({hash:s.hash,titleHash:s.titleHash}))});
  state.songs=parsed.songs;store('songs',state.songs);state.room=await reveal(await api('get',r.id));closeModal();roomView();toast('你的 '+state.songs.length+' 首歌已私密就位');return;
 }
 if(action==='rules'){if(!r.isHost){toast('匹配规则由房主调整');return;}modal(modalHead('多少位朋友听过，才算合拍？','调整后立即重新匹配。所有已加入成员都会计入人数门槛。')+'<div class="actions" style="flex-direction:column">'+[['all','所有成员（默认）'],['majority','至少半数成员'],['two','至少 2 人']].map(([value,label])=>'<button class="btn '+(r.mode===value?'btn-primary':'btn-outline')+'" data-action="set-rule" data-mode="'+value+'">'+label+'</button>').join('')+'</div>');return;}
 if(action==='set-rule'){state.room=await reveal(await api('settings',r.id,{mode:target.dataset.mode}));closeModal();roomView();return;}
 if(action==='vote'){state.room=await api('vote',r.id,{hash:h});roomView();return;}
 if(['queue','sung','unqueue'].includes(action)){state.room=await api('queue',r.id,{hash:h,op:action==='sung'?'sung':action==='unqueue'?'remove':'add'});roomView();if(action==='queue')toast('已加入今晚的待唱队列');return;}
 if(action==='export'){
  if(state.tab==='uncertain'){toast('存疑曲目尚未确认，暂不支持导出');return;}
  const list=state.tab==='queue'?r.queue.map(q=>q.label).filter(Boolean):songData().filter(s=>s.label);
  if(!list.length){toast('还没有可导出的共同曲目');return;}
  const text='「'+r.name+'」共同歌单\n'+list.map((s,i)=>(i+1)+'. '+s.title+' - '+s.artist).join('\n');
  const blob=new Blob(['\ufeff'+text],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='合拍-共同歌单.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('共同歌单已导出');return;
 }
 if(action==='leave'||action==='end'){modal(modalHead(action==='end'?'结束并清空房间？':'退出并撤回你的摘要？',action==='end'?'所有成员、摘要和共同曲目将立即清空。本机原始歌单不会删除。':'退出后将重新计算共同歌曲。本机原始歌单仍然保留。')+'<div class="actions"><button class="btn btn-outline" data-action="close">再唱一会儿</button><button class="btn btn-primary" data-action="'+(action==='end'?'confirm-end':'confirm-leave')+'">确认'+(action==='end'?'结束':'退出')+'</button></div>');return;}
 if(action==='confirm-leave'||action==='confirm-end'){await api(action==='confirm-end'?'close':'leave',r.id);state.room=null;state.demo=false;store('lastRoom','');closeModal();history.replaceState(null,'',location.pathname);welcome();toast('房间数据已更新');}
}
document.addEventListener('click',async event=>{
 const target=event.target.closest('[data-action]');if(!target||pending)return;
 const action=target.dataset.action;pending++;target.disabled=true;
 try{await execute(action,target);}catch(err){toast(err.message||'操作失败，请重试');}finally{pending--;if(target.isConnected)target.disabled=false;}
});
document.addEventListener('input',event=>{
 if(event.target.id==='import-text')updateImport();
 if(event.target.id==='search'){const pos=event.target.selectionStart;state.search=event.target.value;roomView();$('#search').focus();$('#search').setSelectionRange(pos,pos);}
});
document.addEventListener('change',async event=>{
 if(event.target.id==='consent')updateImport();
 if(event.target.id==='sort'){state.sort=event.target.value;roomView();}
 if(event.target.id==='file-input'){
  const f=event.target.files[0];if(!f)return;if(f.size>1048576){toast('文件不能超过 1MB');return;}
  $('#import-text').value=await f.text();updateImport();
 }
});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeModal();});
setInterval(()=>{if(!document.hidden&&!$('#dialog-root').firstChild)refresh(true);},5000);
(async()=>{
 welcome();const q=new URLSearchParams(location.search);
 try{if(q.get('demo')==='1'){await create(true);}else if(q.get('room')){state.demo=q.get('example')==='1';setRoom(await api('join',q.get('room').toUpperCase(),{nickname:state.nickname}));await refresh();}}catch(err){toast(err.message);history.replaceState(null,'',location.pathname);welcome();}
})();
