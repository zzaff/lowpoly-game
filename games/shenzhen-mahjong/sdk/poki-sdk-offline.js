/* 离线版 Poki SDK 桩：去除广告与联网统计，保留游戏内奖励逻辑（直接发放奖励）。 */
(function () {
  var noop = function () {};
  window.PokiSDK = {
    init: function () { return Promise.resolve(); },
    gameLoadingFinished: noop,
    gameplayStart: noop,
    gameplayStop: noop,
    commercialBreak: function () { return Promise.resolve(); },
    rewardedBreak: function () { return Promise.resolve(true); },
    isAdBlocked: function () { return false; },
    setDebug: noop,
    happyTime: noop,
    getLanguage: function () { return 'zh-CN'; },
  };
  // 防止原站统计脚本或广告位初始化时报错
  window.pokiInited = true;
})();
