'use strict';
const cloud=require('wx-server-sdk');
const crypto=require('crypto');
const Core=require('./core');
const Playlist=require('./playlist');
cloud.init({env:cloud.DYNAMIC_CURRENT_ENV});
const db=cloud.database();
function id(){return crypto.randomBytes(6).toString('hex').toUpperCase();}
exports.main=async event=>{
  try {
    const actor=cloud.getWXContext().OPENID;
    if(!actor)return{ok:false,code:'AUTH_REQUIRED',message:'请从微信小程序访问'};
    const {action,roomId,input={}}=event||{};
    if(action==='playlist'){
      const data=await Playlist.resolvePlaylist(input.url);
      return{ok:true,data};
    }
    if(action==='create') {
      // Transactional per-user daily quota; never accept a caller-supplied identity.
      const key=crypto.createHash('sha256').update(actor+new Date().toISOString().slice(0,10)).digest('hex');
      await db.runTransaction(async tx=>{
        const quota=tx.collection('hepai_quotas').doc(key);
        let q;try{q=(await quota.get()).data;}catch(e){if(e.errCode!==-502001&&!/not exist|does not exist|not found/i.test(e.errMsg||e.message||''))throw e;}
        if(q&&q.count>=10)throw new Core.AppError('RATE_LIMIT','今日开房次数已达 10 次');
        await quota.set({data:{count:(q?q.count:0)+1,expires:Date.now()+172800000}});
      });
      const room=Core.createRoom(id(),crypto.randomBytes(24).toString('hex'),actor,input);
      // add() rejects collisions; document ID has 48 bits of entropy.
      await db.collection('hepai_rooms').add({data:{_id:room.id,room,expires:room.expires}});
      return{ok:true,data:Core.snapshot(room,actor)};
    }
    if(!/^[A-F0-9]{12}$/.test(String(roomId||'')))throw new Core.AppError('NOT_FOUND','房间号格式不正确');
    const data=await db.runTransaction(async tx=>{
      const ref=tx.collection('hepai_rooms').doc(roomId);
      const record=await ref.get();
      if(!record.data||!record.data.room)throw new Core.AppError('NOT_FOUND','房间不存在或已结束');
      const room=record.data.room;
      const result=Core.operate(room,actor,action,input);
      if(room.closed)await ref.remove();
      else if(action!=='get')await ref.update({data:{room}});
      return result;
    });
    return{ok:true,data};
  }catch(e){
    // Fail closed: only explicit product errors may leave this function.
    if(e instanceof Core.AppError||e instanceof Playlist.PlaylistError)return{ok:false,code:e.code,message:e.message};
    return{ok:false,code:'SERVICE_UNAVAILABLE',message:'云服务暂不可用，请检查云环境和数据库集合配置'};
  }
};
