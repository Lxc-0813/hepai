const config=require('../config');
const Music=require('./music');
const Core=require('./core');
const demo=()=>getApp().globalData.demo;
function getLocal(key, fallback){try{return wx.getStorageSync('hepai:'+key)||fallback;}catch(_){return fallback;}}
function setLocal(key,v){wx.setStorageSync('hepai:'+key,v);}
function profile(){return getLocal('nickname','我');}
function saveNickname(name){setLocal('nickname',String(name||'我').trim().slice(0,12));}
function call(action,roomId,input={}) {
  if(demo()) return Promise.resolve().then(()=>{
    let rooms=getLocal('rooms',{}),r=rooms[roomId],result;
    const actor='local-demo-owner';
    if(action==='create'){
      const id=String(Date.now()).slice(-8),salt=Music.sha256('demo'+id);
      r=Core.createRoom(id,salt,actor,{...input,nickname:profile()});roomId=id;rooms[id]=r;result=Core.snapshot(r,actor);
    }else result=Core.operate(r,actor,action,input);
    if(r)rooms[roomId]=r;setLocal('rooms',rooms);return result;
  });
  return wx.cloud.callFunction({name:config.functionName,data:{action,roomId,input}}).then(({result})=>{
    if(!result||!result.ok){const e=new Error(result&&result.message||'云服务暂不可用');e.code=result&&result.code;throw e;}return result.data;
  });
}
async function request(action,id,input={}){const r=await call(action,id,input);if(r&&r.id)setLocal('lastRoom',r.id);return r;}
async function reveal(room){
  const prepared=Music.prepare(getLocal('songs',[]),room.salt),map=new Map(prepared.map(s=>[s.hash,s])),titles=new Map();
  for(const s of prepared)if(!titles.has(s.titleHash))titles.set(s.titleHash,s);
  const labels=room.matches.filter(m=>!m.label&&map.has(m.hash)).map(m=>{const s=map.get(m.hash);return{hash:m.hash,title:s.title,artist:s.artist};});
  const revealTitles=(room.uncertain||[]).filter(u=>!u.label&&titles.has(u.hash)).map(u=>({hash:u.hash,title:titles.get(u.hash).title}));
  if(labels.length||revealTitles.length)room=await request('reveal',room.id,{labels,titles:revealTitles});
  return room;
}
async function seed(roomId){
  if(!demo())return;
  const rooms=getLocal('rooms',{}),r=rooms[roomId];if(!r)return;
  const source=Music.parse(Music.samples).songs;
  for(const [i,name]of ['小满','阿舟','可可'].entries()){
    const actor='demo-friend-'+i;Core.operate(r,actor,'join',{nickname:name});
    const prepared=Music.prepare(source.filter((_,n)=>n<8||n%3!==i),r.salt);
    Core.operate(r,actor,'submit',{hashes:prepared.map(s=>s.hash),items:prepared.map(({hash,titleHash})=>({hash,titleHash}))});
  }
  setLocal('rooms',rooms);
}
module.exports={request,getLocal,setLocal,profile,saveNickname,reveal,seed,isDemo:demo};
