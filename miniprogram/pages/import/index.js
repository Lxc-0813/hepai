const S=require('../../utils/service');
const Music=require('../../utils/music');
Page({
 data:{text:'',count:0,rejected:0,duplicates:0,overflow:0,link:false,playlist:false,label:'',busy:false,resolving:false,preview:[],agreed:true,error:''},
 onLoad(q){this.roomId=q.id;const songs=S.getLocal('songs',[]);if(songs.length){const text=songs.map(s=>s.title+' - '+s.artist).join('\n');this.update(text);}},
 update(text){if(this.resolved&&this.resolved.text!==text)this.resolved=null;const p=this.resolved?this.resolved.result:Music.parse(text),link=p.link?Music.playlistLink(text):null;this.parsed=p;this.link=link;this.setData({text,count:p.songs.length,rejected:p.rejected,duplicates:p.duplicates,overflow:p.overflow||0,link:!!p.link,playlist:!!link,label:link?link.label:'',preview:p.songs.slice(0,5),error:p.error||''});},
 async resolveLink(){if(this.data.resolving||!this.link)return;if(S.isDemo()){wx.showToast({title:'演示模式无法联网解析',icon:'none'});return;}this.setData({resolving:true});try{const r=await S.request('playlist',null,{url:this.data.text.trim()});const text=r.songs.map(s=>s.title+' - '+s.artist).join('\n');this.resolved={text,result:Music.fromPlaylist(r.songs)};this.update(text);wx.showToast({title:'已解析 '+this.resolved.result.songs.length+' 首',icon:'none'});}catch(e){wx.showToast({title:e.message||'解析失败',icon:'none'});}finally{this.setData({resolving:false});}},
 input(e){this.update(e.detail.value);},example(){this.update(Music.samples);},
 clipboard(){wx.getClipboardData({success:r=>this.update(r.data)});},
 file(){wx.chooseMessageFile({count:1,type:'file',extension:['txt','csv','json'],success:r=>{const f=r.tempFiles[0];if(f.size>1048576){wx.showToast({title:'文件不能超过 1MB',icon:'none'});return;}wx.getFileSystemManager().readFile({filePath:f.path,encoding:'utf8',success:x=>this.update(x.data),fail:()=>wx.showToast({title:'读取失败，请使用 UTF-8 文件',icon:'none'})});}});},
 toggle(){this.setData({agreed:!this.data.agreed});},
 async submit(){if(this.data.busy||!this.data.count||!this.data.agreed)return;this.setData({busy:true});try{const songs=this.parsed.songs;let r=await S.request('get',this.roomId);const prepared=Music.prepare(songs,r.salt);r=await S.request('submit',this.roomId,{hashes:prepared.map(s=>s.hash),items:prepared.map(s=>({hash:s.hash,titleHash:s.titleHash}))});S.setLocal('songs',songs);await S.reveal(r);wx.showToast({title:'歌单已私密就位'});setTimeout(()=>wx.navigateBack(),500);}catch(e){wx.showToast({title:e.message||'导入失败',icon:'none'});}finally{this.setData({busy:false});}},
 privacy(){wx.navigateTo({url:'/pages/privacy/index'});}
});
