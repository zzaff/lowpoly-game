/* Chop a Million Bamboo! 离线版 · Poki SDK 本地桩
 * 作用：替代在线 poki-sdk.js（https://game-cdn.poki.com/scripts/v2/poki-sdk.js），
 *       去除广告与联网统计，不向任何服务器发请求；
 *       - 激励广告（技能立即恢复 / 疾风加速 / 离线收益双倍）直接返回成功，不播放广告
 *       - 插屏广告（菜单 / 竹林切换断点）直接跳过
 *       - 语言固定返回简体中文，云存档不启用（进度只存浏览器本地）
 * 与原版在线 SDK 的对应关系（本游戏实际用到的接口）：
 *   init / getLanguage / gameLoadingFinished / gameplayStart / gameplayStop /
 *   commercialBreak / rewardedBreak / measure / shareableURL / getURLParam
 */
(function () {
  'use strict';
  var noop = function () {};

  window.PokiSDK = {
    init: function () { return Promise.resolve(true); },
    gameLoadingFinished: noop,
    gameplayStart: noop,
    gameplayStop: noop,
    // 插屏广告：直接跳过；兼容原版可能传入的回调参数
    commercialBreak: function (cb) {
      if (typeof cb === 'function') { try { cb(); } catch (e) {} }
      return Promise.resolve(true);
    },
    // 激励广告：离线直接发放对应奖励（技能冷却清零 / 疾风加速 / 离线收益双倍）
    rewardedBreak: function (cb) {
      if (typeof cb === 'function') { try { cb(); } catch (e) {} }
      return Promise.resolve(true);
    },
    measure: noop,
    getLanguage: function () { return 'zh'; },
    // 返回 null，让游戏回退到读取地址栏参数（如 ?room= 联机参数仍按原版逻辑处理）
    getURLParam: function () { return null; },
    shareableURL: function (u) { return Promise.resolve(u || location.href); },
    displayAdvertisement: function () { return Promise.resolve(); },
    setDebug: noop,
    happyTime: noop,
    isAdBlocked: function () { return false; }
  };
  window.pokiInited = true;
})();
