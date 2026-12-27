const S=require('../../utils/service');
Page({
 data:{count:0},onShow(){this.setData({count:S.getLocal('songs',[]).length});},
 clear(){wx.showModal({title:'删除本机歌单？',content:'删除当前设备保存的原始歌名和歌手。已加入房间的匹配摘要需返回房间退出后撤回。',confirmText:'删除',success:r=>{if(r.confirm){wx.removeStorageSync('hepai:songs');this.setData({count:0});wx.showToast({title:'本机歌单已删除'});}}});}
});
