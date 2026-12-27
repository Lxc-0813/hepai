const S=require('../../utils/service');
Page({
  data:{nickname:'',roomName:'周末不打烊',roomCode:'',demo:true,busy:false,lastRoom:''},
  onShow(){this.setData({nickname:S.profile(),demo:S.isDemo(),lastRoom:S.getLocal('lastRoom','')});},
  input(e){this.setData({[e.currentTarget.dataset.field]:e.detail.value});},
  async create(){if(this.data.busy)return;this.setData({busy:true});try{S.saveNickname(this.data.nickname);const r=await S.request('create',null,{name:this.data.roomName,nickname:this.data.nickname});wx.navigateTo({url:'/pages/room/index?id='+r.id});}catch(e){wx.showToast({title:e.message,icon:'none'});}finally{this.setData({busy:false});}},
  async join(){if(this.data.busy)return;const id=this.data.roomCode.trim().toUpperCase();if(!/^[A-Z0-9]{6,12}$/.test(id)){wx.showToast({title:'请输入有效房间号',icon:'none'});return;}this.setData({busy:true});try{S.saveNickname(this.data.nickname);await S.request('join',id,{nickname:this.data.nickname});wx.navigateTo({url:'/pages/room/index?id='+id});}catch(e){wx.showToast({title:e.message,icon:'none'});}finally{this.setData({busy:false});}},
  resume(){wx.navigateTo({url:'/pages/room/index?id='+this.data.lastRoom});},
  privacy(){wx.navigateTo({url:'/pages/privacy/index'});}
});
