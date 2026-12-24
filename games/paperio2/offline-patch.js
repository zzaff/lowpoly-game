/* Paper.io 2 中文版离线补丁
 * 提供：
 *  1. 中文字体样式回退 + 隐藏原版广告 / 分享 / 内购占位
 *  2. 中文昵称修改弹窗（配合离线 PokiSDK.login）以及本地保存
 *  3. 对动态注入的英文文本做运行时汉化兜底（皮肤进度提示、商店、横幅等）
 *  4. 分享按钮本地化（离线复制成绩文案到剪贴板）
 */
(function () {
  'use strict';

  function injectStyles() {
    var st = document.createElement('style');
    st.id = 'offline-zh-styles';
    st.textContent = [
      'html, body, button, input, .skin-selector__title, .game-over__title, .store__title {',
      '  font-family: "Avenir Next Rounded Pro", "Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Hiragino Sans GB", sans-serif !important;',
      '}',
      '.placeholder.advertisment, .placeholder.share, .placeholder.payment, .fb-spinner { display: none !important; }',
      '.skin-selector__title { font-size: 20px !important; line-height: 1.32 !important; white-space: normal !important; max-width: 290px; margin: 0 auto; }',
      '.skin-selector__text { font-family: "Microsoft YaHei", "PingFang SC", sans-serif !important; }',
      '.skin-selector__text:after { content: "" !important; }',
      '.user-info__title { font-family: "Microsoft YaHei", "PingFang SC", sans-serif !important; }',
      '.game-over__revive, .game-over__title, .end-screen .button__content, .popin__title, .popin__content + .button .button__content { font-family: "Microsoft YaHei", "PingFang SC", sans-serif !important; }',
      '.popin .button__content, .skin-selector .button__content, .store .button__content, .game-over .button__content, .quit .button__content, [data-element="Store"] .button__content { font-family: "Microsoft YaHei", "PingFang SC", sans-serif !important; }',
      '#tuto0 div, #tuto1 div, #tutoText { font-family: "Microsoft YaHei", "PingFang SC", sans-serif !important; font-weight: 700; }',
      '#quit-pop { font-family: "Microsoft YaHei", "PingFang SC", sans-serif !important; }',
      /* 昵称修改弹窗 */
      '#zh-name-modal { position: fixed; inset: 0; z-index: 99999; background: rgba(12, 25, 50, .55); display: none; align-items: center; justify-content: center; font-family: "Microsoft YaHei", "PingFang SC", sans-serif; }',
      '#zh-name-modal.show { display: flex; }',
      '#zh-name-modal .box { background: #fff; border-radius: 24px; padding: 26px 28px 22px; width: 86%; max-width: 360px; box-shadow: 0 12px 40px rgba(0,0,0,.25); text-align: center; }',
      '#zh-name-modal h3 { margin: 0 0 6px; font-size: 22px; color: #1f2d5a; }',
      '#zh-name-modal p { margin: 0 0 16px; font-size: 13px; color: #7a86a8; }',
      '#zh-name-modal input { width: 100%; height: 48px; border: 2.5px solid #cbd6ee; border-radius: 14px; font-size: 20px; font-weight: 700; text-align: center; color: #1f2d5a; outline: none; box-sizing: border-box; user-select: text; -webkit-user-select: text; }',
      '#zh-name-modal input:focus { border-color: #3498db; }',
      '#zh-name-modal .btns { display: flex; gap: 10px; margin-top: 18px; }',
      '#zh-name-modal .btns button { flex: 1; height: 44px; border: 0; border-radius: 12px; font-size: 16px; font-weight: 800; cursor: pointer; }',
      '#zh-name-modal .ok { background: #2ecc71; color: #fff; }',
      '#zh-name-modal .cancel { background: #ecf0f7; color: #55627e; }'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
  }

  var TEXT_MAP = {
    'Back': '返回', 'Select': '使用皮肤', 'Ok': '确定', 'Store': '商店', 'Skin selector': '皮肤',
    'Skin unlocked !': '新皮肤已解锁！', 'Bonus unlocked !': '获得增益道具！',
    'Game over': '游戏结束', 'Revive?': '要复活吗？', 'No, thank you': '放弃复活',
    'Best': '最高', 'Try again': '再来一局', 'Share my score': '分享成绩',
    'Share with friend': '分享给好友', 'Best score': '最高领地', 'Pseudo': '昵称',
    'Start': '开始', 'Bigger': '更大', 'Faster': '加速', 'days': '天', 'kills': '次',
    'seconds': '秒', 'times': '次'
  };
  function translateTextNode(node) {
    var v = node.nodeValue;
    if (!v || !v.trim()) return;
    var trimmed = v.trim();
    if (Object.prototype.hasOwnProperty.call(TEXT_MAP, trimmed) && TEXT_MAP[trimmed] !== trimmed) {
      node.nodeValue = v.replace(trimmed, TEXT_MAP[trimmed]);
      return;
    }
    var m;
    // 皮肤滑块进度文本：把纯数字（如 0 / 2.5）格式化为更易读的进度，例如 “2.5 秒 / 5 秒”
    var box = node.parentElement;
    if (box && box.classList && box.classList.contains('skin-selector__text')) {
      var wrap = box.closest('[data-type]');
      var type = wrap ? wrap.getAttribute('data-type') : '';
      if (box.getAttribute('data-unit') !== '') box.setAttribute('data-unit', '');
      if (/^[\d.]+%?$/.test(trimmed) || /^[\d.]+\s+[天次秒]$/.test(trimmed)) {
        // 已经被格式化过（含 % 或中文单位），不再重复处理
        return;
      }
      if (/^[\d.]+$/.test(trimmed)) {
        var val = Number(trimmed);
        if (type === 'percentCovered' || type === 'percentCoveredWithoutKill') {
          node.nodeValue = Math.round(val * 10) / 10 + '%';
          return;
        } else {
          var unitLabel = { consecutiveDays: '天', killCount: '次', consecutiveKills: '次', timeOutsideZone: '秒', revive: '次' }[type] || '';
          node.nodeValue = (Math.round(val * 10) / 10) + (unitLabel ? ' ' + unitLabel : '');
          return;
        }
      }
    }
    if ((m = trimmed.match(/^([\d.]+)\s*\/\s*([\d.]+)\s+(days|kills|seconds|times|percents)$/))) {
      var unit = { days: '天', kills: '次', seconds: '秒', times: '次', percents: '%' }[m[3]];
      node.nodeValue = m[1] + ' / ' + m[2] + ' ' + unit;
    } else if ((m = trimmed.match(/^([\d.]+)\s+(days|kills|seconds|times)$/))) {
      var u2 = { days: '天', kills: '次', seconds: '秒', times: '次' }[m[2]];
      node.nodeValue = m[1] + ' ' + u2;
    }
  }
  function walkText(root) {
    if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = walker.nextNode())) {
      if (n.parentElement && (n.parentElement.tagName === 'SCRIPT' || n.parentElement.tagName === 'STYLE')) continue;
      translateTextNode(n);
    }
  }
  function startObserver() {
    if (!document.body) return;
    var obs = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'attributes' && m.attributeName === 'data-unit' && m.target && m.target.classList && m.target.classList.contains('skin-selector__text')) {
          if (m.target.getAttribute('data-unit') !== '') m.target.setAttribute('data-unit', '');
          var box = m.target;
          var wrap = box.closest('[data-type]');
          var type = wrap ? wrap.getAttribute('data-type') : '';
          var txt = box.textContent.trim();
          if (/^[\d.]+$/.test(txt)) {
            var v0 = Math.round(Number(txt) * 10) / 10;
            if (type === 'percentCovered' || type === 'percentCoveredWithoutKill') box.textContent = v0 + '%';
            else { var u0 = { consecutiveDays: '天', killCount: '次', consecutiveKills: '次', timeOutsideZone: '秒', revive: '次' }[type] || ''; box.textContent = v0 + (u0 ? ' ' + u0 : ''); }
          }
        } else if (m.type === 'characterData') translateTextNode(m.target);
        else if (m.addedNodes) {
          for (var j = 0; j < m.addedNodes.length; j++) {
            var n = m.addedNodes[j];
            if (n.nodeType === 3) translateTextNode(n);
            else if (n.nodeType === 1 && n.id !== 'zh-name-modal' && n.id !== 'zh-toast') walkText(n);
          }
        }
      }
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-unit'] });
  }

  function ensureNameModal() {
    var modal = document.getElementById('zh-name-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'zh-name-modal';
    modal.innerHTML =
      '<div class="box">' +
      '<h3>设置你的昵称</h3>' +
      '<p>昵称会保存在本地，显示在你的角色头顶和排行榜上</p>' +
      '<input id="zh-name-input" maxlength="12" autocomplete="off" placeholder="输入昵称（支持中文）">' +
      '<div class="btns">' +
      '<button class="cancel" type="button">取消</button>' +
      '<button class="ok" type="button">确定</button>' +
      '</div></div>';
    document.body.appendChild(modal);
    var input = document.getElementById('zh-name-input');
    function closeWith(val) {
      modal.classList.remove('show');
      var cb = modal._resolve; modal._resolve = null;
      if (cb) cb(val);
    }
    modal.querySelector('.cancel').addEventListener('click', function () { closeWith(null); });
    modal.querySelector('.ok').addEventListener('click', function () {
      var val = input.value.trim();
      if (!val) { input.focus(); return; }
      closeWith(val);
    });
    input.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Enter') { var val = input.value.trim(); if (val) closeWith(val); }
      if (e.key === 'Escape') closeWith(null);
    });
    input.addEventListener('keyup', function (e) { e.stopPropagation(); });
    return modal;
  }
  window.addEventListener('paperio:login', function (ev) {
    var d = ev.detail || {};
    var modal = ensureNameModal();
    var input = document.getElementById('zh-name-input');
    input.value = (d.user && d.user.username) || '';
    modal._resolve = function (name) {
      if (name) d.done && d.done(name);
      else d.cancel && d.cancel();
    };
    modal.classList.add('show');
    setTimeout(function () { input.focus(); input.select(); }, 60);
  });

  function hookShareButtons() {
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest && e.target.closest('[data-element="ButtonShareFeed"],[data-element="ButtonShareFriend"]');
      if (!el) return;
      e.stopPropagation();
      e.preventDefault();
      var pctEl = document.querySelector('[data-element="EndScreen"] [data-element="PercentCovered"]');
      var pct = pctEl ? pctEl.textContent : '';
      var text = '我在 Paper.io 2 中占领了 ' + pct + '% 的地图！';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          showToast('成绩已复制到剪贴板：占领了 ' + pct + '% 地图');
        }, function () { showToast('本局领地：' + pct + '%'); });
      } else {
        showToast('本局领地：' + pct + '%');
      }
    }, true);
  }
  function showToast(text) {
    var t = document.getElementById('zh-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'zh-toast';
      t.style.cssText = 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:100000;background:rgba(20,40,90,.92);color:#fff;padding:10px 20px;border-radius:999px;font-size:15px;font-weight:700;pointer-events:none;opacity:0;transition:opacity .2s;font-family:"Microsoft YaHei",sans-serif;';
      document.body.appendChild(t);
    }
    t.textContent = text;
    t.style.opacity = '1';
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.style.opacity = '0'; }, 2000);
  }

  function init() {
    injectStyles();
    walkText(document.body);
    startObserver();
    hookShareButtons();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
