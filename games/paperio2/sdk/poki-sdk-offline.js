/* Paper.io 2 离线版 · Poki SDK 本地桩
 * 作用：替代在线 poki-sdk.js，去除广告与联网统计；
 *       - 广告奖励类（复活 / 开局 x5 或 x3 增益）直接发放奖励，不播放广告
 *       - 插屏广告直接跳过
 *       - 玩家登录状态存于本地，昵称离线可改
 */
(function () {
  'use strict';
  var noop = function () {};

  var savedName = '纸片玩家';
  try {
    var raw = localStorage.getItem('paperio2.offline.user');
    if (raw) {
      var obj = JSON.parse(raw);
      if (obj && typeof obj.username === 'string' && obj.username.trim()) savedName = obj.username.trim().slice(0, 16);
    } else {
      // 兼容原版存档中的 name 字段
      var legacy = localStorage.getItem('name');
      if (legacy) {
        try { var n = JSON.parse(legacy); if (typeof n === 'string' && n.trim()) savedName = n.trim().slice(0, 16); } catch (e) {}
      }
    }
  } catch (e) {}

  var user = { username: savedName, avatarUrl: './assets/images/players/aidan.jpg', id: 'offline-player' };

  function saveUser() {
    try { localStorage.setItem('paperio2.offline.user', JSON.stringify(user)); } catch (e) {}
  }

  // 修改昵称时同步更新 Voodoo SDK 平台信息与游戏内配置
  function syncGameName(name) {
    try {
      if (window.H5SDK && window.H5SDK.getPlatform) {
        var p = window.H5SDK.getPlatform();
        if (p && p.getPlayerInfo) {
          var info = p.getPlayerInfo();
          if (info) info.playerName = name;
        }
      }
    } catch (e) {}
    try {
      var input = document.querySelector('[data-element="UserNameInput"]');
      if (input) input.value = name;
      localStorage.setItem('name', JSON.stringify(name));
    } catch (e) {}
  }

  window.PokiSDK = {
    init: function (config) { return Promise.resolve(true); },
    gameLoadingFinished: noop,
    gameplayStart: noop,
    gameplayStop: noop,
    commercialBreak: function (cb) {
      if (typeof cb === 'function') { try { cb(); } catch (e) {} }
      return Promise.resolve(true);
    },
    rewardedBreak: function (cb) {
      // 离线版直接发放广告奖励（提前调用回调以兼容 Poki 中途暂停逻辑）
      if (typeof cb === 'function') { try { cb(); } catch (e) {} }
      return Promise.resolve(true);
    },
    isAdBlocked: function () { return false; },
    setDebug: noop,
    happyTime: noop,
    getLanguage: function () { return 'zh'; },
    getUser: function () { return Promise.resolve(Object.assign({ avatarUrl: './assets/images/players/aidan.jpg' }, user)); },
    login: function () {
      return new Promise(function (resolve) {
        window.dispatchEvent(new CustomEvent('paperio:login', {
          detail: {
            user: Object.assign({}, user),
            done: function (newName) {
              if (typeof newName === 'string' && newName.trim()) {
                user.username = newName.trim().slice(0, 16);
                if (!user.avatarUrl) user.avatarUrl = './assets/images/players/aidan.jpg';
                saveUser();
                syncGameName(user.username);
              }
              resolve(Object.assign({}, user));
            },
            cancel: function () { resolve(Object.assign({}, user)); }
          }
        }));
      });
    },
    register: function (cb) { if (cb) cb(); },
    movePill: noop,
    displayAdvertisement: function () { return Promise.resolve(); },
    getURLParam: function () { return null; },
    shareableURL: function (u) { return Promise.resolve(u || location.href); },
    getLeaderboard: function () { return Promise.resolve(null); },
    sendLeaderboard: function () { return Promise.resolve(null); }
  };
  window.pokiInited = true;
})();
