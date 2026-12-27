const S=require('../../utils/service');
const Music=require('../../utils/music');
Page({
  data:{room:null,songs:[],visible:[],queue:[],uncertain:[],tab:'matches',search:'',busy:false,demo:true},
  async onLoad(q){this.roomId=q.id;this.joining=true;this.setData({demo:S.isDemo()});if(S.isDemo())wx.hideShareMenu();else wx.showShareMenu({menus:['shareAppMessage']});try{await S.request('join',this.roomId,{nickname:S.profile()});this.joining=false;await this.refresh();}catch(e){wx.showModal({title:'无法进入房间',content:e.message,showCancel:false,success:()=>wx.reLaunch({url:'/pages/home/index'})});}},
  onShow(){if(this.roomId&&!this.joining)this.refresh();this.timer=setInterval(()=>{if(!this.joining)this.refresh(true);},6000);},
  onHide(){clearInterval(this.timer);},onUnload(){clearInterval(this.timer);},
  async refresh(quiet){if(this.fetching)return;this.fetching=true;try{let r=await S.request('get',this.roomId);r=await S.reveal(r);const queueSet=new Set(r.queue.map(q=>q.hash)),prepared=Music.prepare(S.getLocal('songs',[]),r.salt),local=new Map(prepared.map(s=>[s.hash,s])),ownTitles=new Map();for(const s of prepared)if(!ownTitles.has(s.titleHash))ownTitles.set(s.titleHash,s);const songs=r.matches.map((m,i)=>({...m,...(m.label||local.get(m.hash)||{title:'等待公开曲名',artist:'知晓这首歌的成员上线后自动补全'}),color:i%4,queued:queueSet.has(m.hash)})),uncertain=(r.uncertain||[]).map(u=>({...u,title:u.label?u.label.title:'等待公开歌名',own:ownTitles.get(u.hash)||null}));this.setData({room:r,songs,uncertain,queue:r.queue.map(q=>({...q,...q.label}))});this.filter();}catch(e){if(!quiet)wx.showToast({title:e.message||'刷新失败',icon:'none'});}finally{this.fetching=false;}},
  filter(){const q=this.data.search.trim().toLowerCase();this.setData({visible:this.data.songs.filter(s=>(s.title+s.artist).toLowerCase().includes(q))});},
  search(e){this.setData({search:e.detail.value});this.filter();},
  tab(e){this.setData({tab:e.currentTarget.dataset.tab});},
  importSongs(){wx.navigateTo({url:'/pages/import/index?id='+this.roomId});},
  onShareAppMessage(){return{title:'来「'+(this.data.room&&this.data.room.name||'合拍')+'」找一首我们都会的歌',path:'/pages/room/index?id='+this.roomId};},
  copy(){wx.setClipboardData({data:this.roomId});},
  async rule(){if(!this.data.room.isHost){wx.showToast({title:'由房主调整匹配规则',icon:'none'});return;}wx.showActionSheet({itemList:['所有成员都听过（默认）','至少半数成员听过','至少 2 人听过'],success:async r=>{try{await S.request('settings',this.roomId,{mode:['all','majority','two'][r.tapIndex]});await this.refresh();}catch(e){wx.showToast({title:e.message,icon:'none'});}}});},
  async vote(e){try{await S.request('vote',this.roomId,{hash:e.currentTarget.dataset.hash});await this.refresh();}catch(err){wx.showToast({title:err.message,icon:'none'});}},
  async queue(e){try{await S.request('queue',this.roomId,{hash:e.currentTarget.dataset.hash,op:e.currentTarget.dataset.op||'add'});await this.refresh();}catch(err){wx.showToast({title:err.message,icon:'none'});}},
  export(){if(this.data.tab==='uncertain'){wx.showToast({title:'存疑曲目暂不支持导出',icon:'none'});return;}const list=this.data.tab==='queue'?this.data.queue:this.data.songs;if(!list.length){wx.showToast({title:'还没有可导出的歌曲',icon:'none'});return;}wx.setClipboardData({data:'「'+this.data.room.name+'」共同歌单\n'+list.filter(s=>s.title&&s.title!=='等待公开曲名').map((s,i)=>(i+1)+'. '+s.title+' - '+s.artist).join('\n')});},
  async demoFriends(){await S.seed(this.roomId);const songs=Music.parse(Music.samples).songs;S.setLocal('songs',songs);const r=await S.request('get',this.roomId);await S.request('submit',this.roomId,{hashes:Music.prepare(songs,r.salt).map(s=>s.hash),items:Music.prepare(songs,r.salt).map(s=>({hash:s.hash,titleHash:s.titleHash}))});await this.refresh();},
  exit(){wx.showModal({title:this.data.room.isHost?'离开或结束房间':'退出房间',content:'退出将撤回你的匹配摘要，本机歌单可在隐私页删除。',confirmText:'退出房间',success:async r=>{if(!r.confirm)return;try{await S.request('leave',this.roomId);S.setLocal('lastRoom','');wx.reLaunch({url:'/pages/home/index'});}catch(e){wx.showToast({title:e.message,icon:'none'});}}});},
  close(){wx.showModal({title:'结束并清空房间？',content:'所有成员和房间数据将立即清空，无法恢复。',confirmText:'结束房间',success:async r=>{if(!r.confirm)return;await S.request('close',this.roomId);S.setLocal('lastRoom','');wx.reLaunch({url:'/pages/home/index'});}});},
  privacy(){wx.navigateTo({url:'/pages/privacy/index'});}
});
