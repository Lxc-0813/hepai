const cloud=require('wx-server-sdk');
cloud.init({env:cloud.DYNAMIC_CURRENT_ENV});
exports.main=async()=>{
 const context=cloud.getWXContext();
 if(context.OPENID)return{ok:false,code:'TIMER_ONLY'};
 const db=cloud.database();let removed=0;
 for(const name of ['hepai_rooms','hepai_quotas']){
   // Bound each invocation. The hourly timer handles remaining batches.
   for(let batch=0;batch<10;batch++){
     const rows=await db.collection(name).where({expires:db.command.lt(Date.now())}).limit(100).get();
     if(!rows.data.length)break;
     for(const row of rows.data){await db.collection(name).doc(row._id).remove();removed++;}
   }
 }
 return{ok:true,removed};
};
