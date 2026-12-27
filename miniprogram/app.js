const config = require('./config');
App({
  onLaunch() {
    this.globalData = { demo: config.demo || !config.cloudEnv };
    if (!this.globalData.demo && wx.cloud) wx.cloud.init({ env: config.cloudEnv, traceUser: false });
  }
});
