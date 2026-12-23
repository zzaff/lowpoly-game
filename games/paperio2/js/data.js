/* Paper.io 2 中文版 · 游戏数据 */
(function () {
  'use strict';

  const RARITY = {
    common: { name: '普通', color: '#39B9F3', bg: '#E4F6FF' },
    rare: { name: '稀有', color: '#3B82F6', bg: '#E3EEFF' },
    epic: { name: '史诗', color: '#8B5CF6', bg: '#EFE7FF' },
    legend: { name: '传说', color: '#F59E0B', bg: '#FFF3D6' }
  };

  /* 每位英雄都有可在对局中生效的被动能力 */
  const SKINS = [
    {
      id: 'chick', name: '纸片小鸡', rarity: 'common', price: 0, currency: 'coins', kind: 'chick',
      title: '初露锋芒', desc: '初始领地范围 +1 格，开局更宽敞。', power: { base: 1 },
      colors: { main: '#FFD43B', light: '#FFEA8A', dark: '#E39A12', accent: '#FF8A3D', detail: '#2B3A8F', extra: '#FFF8E1' },
      tag: '经典'
    },
    {
      id: 'cake', name: '草莓蛋糕', rarity: 'common', price: 320, currency: 'coins', kind: 'cake',
      title: '甜心护盾', desc: '所有护盾持续时间延长 1 秒。', power: { shield: 1 },
      colors: { main: '#FFB3D1', light: '#FFDCEA', dark: '#DE6497', accent: '#FF4F74', detail: '#5A2A4C', extra: '#FFF6E8' },
      tag: '甜品'
    },
    {
      id: 'cat', name: '喵喵骑士', rarity: 'rare', price: 460, currency: 'coins', kind: 'cat',
      title: '猫步轻盈', desc: '移动速度提升 4%，转向更从容。', power: { speed: 0.04 },
      colors: { main: '#8D7BFF', light: '#BCB0FF', dark: '#5741D6', accent: '#FF8FB1', detail: '#242257', extra: '#FFF4D6' },
      tag: '人气'
    },
    {
      id: 'dog', name: '汪汪队长', rarity: 'rare', price: 480, currency: 'coins', kind: 'dog',
      title: '忠诚守卫', desc: '每局可复活次数 +1。', power: { revive: 1 },
      colors: { main: '#FFA25C', light: '#FFC593', dark: '#D56821', accent: '#5B3A29', detail: '#2B2A4A', extra: '#FFF3DE' },
      tag: '守护'
    },
    {
      id: 'melon', name: '西瓜先锋', rarity: 'rare', price: 520, currency: 'coins', kind: 'melon',
      title: '清凉一夏', desc: '围地获得的金币提升 8%。', power: { coins: 0.08 },
      colors: { main: '#FF5D6E', light: '#FF939E', dark: '#C92A42', accent: '#5ED16B', detail: '#2A2140', extra: '#FFF2D9' },
      tag: '夏日'
    },
    {
      id: 'donut', name: '糖霜甜甜圈', rarity: 'rare', price: 560, currency: 'coins', kind: 'donut',
      title: '糖霜护体', desc: '每局首次被淘汰时，可免费复活一次。', power: { freeRevive: 1 },
      colors: { main: '#FF9BC7', light: '#FFC9DF', dark: '#D4588F', accent: '#54D8FF', detail: '#5B2A4B', extra: '#FFF6E8' },
      tag: '甜蜜'
    },
    {
      id: 'robot', name: '薄荷机甲', rarity: 'epic', price: 880, currency: 'coins', kind: 'robot',
      title: '精准扫描', desc: '每次成功围地，额外获得 3 金币。', power: { captureFlat: 3 },
      colors: { main: '#5FE0CF', light: '#A6F4E9', dark: '#1D9B95', accent: '#FFE45C', detail: '#24316B', extra: '#F7FFFE' },
      tag: '史诗'
    },
    {
      id: 'unicorn', name: '星梦独角兽', rarity: 'epic', price: 920, currency: 'coins', kind: 'unicorn',
      title: '幸运星尘', desc: '每次成功围地，有 15% 几率获得 1 宝石。', power: { gemChance: 0.15 },
      colors: { main: '#F4E4FF', light: '#FFFFFF', dark: '#B188EE', accent: '#FF8EDB', detail: '#5B3E9E', extra: '#FFE45C' },
      tag: '梦幻'
    },
    {
      id: 'ninja', name: '忍者喵', rarity: 'epic', price: 900, currency: 'coins', kind: 'ninja',
      title: '影步疾行', desc: '移动速度提升 6%，来去如风。', power: { speed: 0.06 },
      colors: { main: '#3D476C', light: '#6573A8', dark: '#1E2442', accent: '#FFD23F', detail: '#F7F8FF', extra: '#FF6B81' },
      tag: '极速'
    },
    {
      id: 'panda', name: '机甲熊猫', rarity: 'epic', price: 940, currency: 'coins', kind: 'panda',
      title: '钢铁装甲', desc: '所有护盾持续时间延长 2 秒。', power: { shield: 2 },
      colors: { main: '#F5F7FF', light: '#FFFFFF', dark: '#AEB9DF', accent: '#3D476C', detail: '#22284B', extra: '#5FE0CF' },
      tag: '装甲'
    },
    {
      id: 'dino', name: '蹦蹦小恐龙', rarity: 'epic', price: 960, currency: 'coins', kind: 'dino',
      title: '远古之力', desc: '初始领地范围 +1 格，气势十足。', power: { base: 1 },
      colors: { main: '#78D955', light: '#ACF08C', dark: '#38A148', accent: '#FFE45C', detail: '#23442D', extra: '#FFF4D6' },
      tag: '史前'
    },
    {
      id: 'wizard', name: '星光魔法师', rarity: 'legend', price: 28, currency: 'gems', kind: 'wizard',
      title: '时空回溯', desc: '每局首次免费复活；复活宝石消耗 -1，复活次数 +1。', power: { freeRevive: 1, reviveDiscount: 1, revive: 1 },
      colors: { main: '#7A5AFF', light: '#AD95FF', dark: '#4930C2', accent: '#FFE45C', detail: '#FFF7E0', extra: '#5FE0FF' },
      tag: '传说'
    },
    {
      id: 'king', name: '黄金国王', rarity: 'legend', price: 36, currency: 'gems', kind: 'king',
      title: '王者征税', desc: '围地金币提升 12%，每次击杀额外获得 8 金币。', power: { coins: 0.12, killCoins: 8 },
      colors: { main: '#FFCA2C', light: '#FFE783', dark: '#CE8A06', accent: '#FF5D73', detail: '#6A3B14', extra: '#FFF8E1' },
      tag: '尊贵'
    },
    {
      id: 'dragon', name: '烈焰龙', rarity: 'legend', price: 40, currency: 'gems', kind: 'dragon',
      title: '烈焰疾行', desc: '移动速度提升 8%，抢占先机。', power: { speed: 0.08 },
      colors: { main: '#FF6A3C', light: '#FFA47A', dark: '#C33B19', accent: '#FFD23F', detail: '#FFE45C', extra: '#FFF3DE' },
      tag: '传说'
    },
    {
      id: 'astro', name: '星际宇航员', rarity: 'legend', price: 42, currency: 'gems', kind: 'astro',
      title: '星际商队', desc: '围地获得的金币提升 20%。', power: { coins: 0.20 },
      colors: { main: '#F4F7FF', light: '#FFFFFF', dark: '#A6B9E6', accent: '#59D8FF', detail: '#2D3E8C', extra: '#FFD23F' },
      tag: '限定'
    },
    {
      id: 'phoenix', name: '幻彩凤凰', rarity: 'legend', price: 48, currency: 'gems', kind: 'phoenix',
      title: '浴火重生', desc: '每局首次免费复活，护盾时间延长 1 秒。', power: { freeRevive: 1, shield: 1 },
      colors: { main: '#FFB03A', light: '#FFD573', dark: '#D65B17', accent: '#FF4D6D', detail: '#FFF4D6', extra: '#5FE0FF' },
      tag: '传说'
    }
  ];

  const MODES = [
    {
      id: 'classic', name: '经典模式', short: '经典', mobileDesc: '8 人乱斗', icon: '⚔', color: '#FFB21C',
      desc: '8 人乱斗 · 围地称王', long: '与 7 名对手同场竞技，圈住空地就能占领，率先拿下 100% 触发奖励关卡！',
      players: 8, teams: false, br: false, badge: '推荐'
    },
    {
      id: 'teams', name: '团队模式', short: '团队', mobileDesc: '3 v 3 对决', icon: '🛡', color: '#3B9CFF',
      desc: '3 v 3 · 领地共享', long: '与两位队友并肩作战，队友领地同样是安全区，合力把黄队旗帜插满全图。',
      players: 6, teams: true, br: false, badge: '合作'
    },
    {
      id: 'br', name: '淘汰赛', short: '淘汰', mobileDesc: '6 人一命制', icon: '👑', color: '#FF5D86',
      desc: '6 人一命制 · 活到最后', long: '只有一次宝石复活机会，淘汰所有对手或占领 100% 领地即可获胜，紧张刺激的生存乱斗。',
      players: 6, teams: false, br: true, badge: '刺激'
    }
  ];

  const MAPS = [
    {
      id: 'candy', name: '糖果乐园', desc: '粉彩糖霜世界', bg: '#FFEFF6', side: '#F3BED6', accent: '#FFB7D9',
      theme: { base: '#FFF4E8', grid: 'rgba(214,138,173,.12)', blobA: '#FFE1EF', blobB: '#FFEFC9', pattern: 'sprinkles', sky1: '#FFD1E8', sky2: '#FFE9B8' }
    },
    {
      id: 'paper', name: '纸艺原野', desc: '清爽方格纸境', bg: '#EAF4FF', side: '#B8D4F5', accent: '#9CCBFF',
      theme: { base: '#F5F9FF', grid: 'rgba(109,153,214,.12)', blobA: '#E2F0FF', blobB: '#E7FBF1', pattern: 'paper', sky1: '#A9DEFF', sky2: '#D9F3FF' }
    },
    {
      id: 'neon', name: '霓虹夜市', desc: '赛博暗夜霓虹', bg: '#1B1F4B', side: '#101331', accent: '#5B5BFF',
      theme: { base: '#252A62', grid: 'rgba(126,140,255,.15)', blobA: '#2F3678', blobB: '#30275F', pattern: 'stars', sky1: '#2B3AA8', sky2: '#6A3BD6' }
    },
    {
      id: 'desert', name: '黄金沙海', desc: '暖阳沙漠遗迹', bg: '#FFEAC0', side: '#E4B366', accent: '#F5C56E',
      theme: { base: '#FFEBC2', grid: 'rgba(186,128,48,.12)', blobA: '#FFDF9E', blobB: '#FFF3D6', pattern: 'dunes', sky1: '#FFC76B', sky2: '#FFE7A8' }
    }
  ];

  /* 玩家与对手的领地配色：亮色为主，深色用于立体侧边与描边 */
  const PALETTE = [
    { name: '蜜糖黄', top: '#FFC928', light: '#FFE373', dark: '#D88900', side: '#B46A00', text: '#6B3D00' },
    { name: '蜜桃粉', top: '#FF5C8A', light: '#FF94B3', dark: '#C9275C', side: '#A61B4B', text: '#64112F' },
    { name: '晴空蓝', top: '#35BDF8', light: '#84D9FF', dark: '#0F87C9', side: '#0B6EA8', text: '#093E63' },
    { name: '葡萄紫', top: '#9B6BFF', light: '#C4A6FF', dark: '#693BD9', side: '#5329B7', text: '#32196F' },
    { name: '薄荷绿', top: '#34D6A0', light: '#7FEDC7', dark: '#0D9C71', side: '#0A7F5C', text: '#075640' },
    { name: '香橙橘', top: '#FF8A3D', light: '#FFB47E', dark: '#D45A13', side: '#AE470B', text: '#6E2C05' },
    { name: '樱桃红', top: '#FF5252', light: '#FF8E8E', dark: '#C9262B', side: '#A51A22', text: '#661015' },
    { name: '宝石蓝', top: '#4B7BFF', light: '#8DACFF', dark: '#244CD6', side: '#1B3BB0', text: '#102567' },
    { name: '莓果粉', top: '#FF66D9', light: '#FFA3E9', dark: '#CC2FA9', side: '#A8208A', text: '#64104F' },
    { name: '青碧色', top: '#19C7B7', light: '#6BE8DC', dark: '#078D86', side: '#056F6B', text: '#044B48' }
  ];

  const BOT_NAMES = [
    '小甜饼', '喵喵酱', '纸飞机', '布丁骑士', '奶茶三分糖', '闪电小侠', '西瓜太郎', '糯米团子',
    '霸王龙', '橘猫警长', '可乐加冰', '夜行者', '糖葫芦', '星星糖', '墨墨', '飞飞', '小笼包', '云朵'
  ];

  const BOT_NAME_POOL = {
    classic: ['小甜饼', '喵喵酱', '纸飞机', '布丁骑士', '奶茶三分糖', '闪电小侠', '西瓜太郎', '糯米团子', '糖葫芦', '星星糖', '橘猫警长', '夜行者'],
    ally: ['布丁骑士', '星星糖', '糯米团子', '糖葫芦'],
    enemy: ['紫电侠', '暗夜喵', '葡萄布丁', '黑加仑', '夜行者', '墨墨', '小恶魔', '紫罗兰']
  };

  const LEADERBOARD = [
    { name: '星河漫游者', hero: 'astro', score: 9860, tag: '传奇' },
    { name: '糖霜女王', hero: 'cake', score: 9240, tag: '大师' },
    { name: '纸片大魔王', hero: 'dragon', score: 8890, tag: '宗师' },
    { name: '闪电小笼包', hero: 'robot', score: 7210, tag: '大师' },
    { name: '奶茶三分糖', hero: 'cat', score: 6480, tag: '钻石' },
    { name: '西瓜太郎', hero: 'melon', score: 5830, tag: '钻石' },
    { name: '夜行喵', hero: 'ninja', score: 5120, tag: '铂金' },
    { name: '布丁骑士', hero: 'donut', score: 4460, tag: '铂金' },
    { name: '黄金公爵', hero: 'king', score: 3820, tag: '黄金' },
    { name: '星星糖', hero: 'unicorn', score: 3210, tag: '黄金' },
    { name: '幻彩旅人', hero: 'phoenix', score: 2640, tag: '黄金' },
    { name: '小恐龙阿布', hero: 'dino', score: 2080, tag: '白银' },
    { name: '魔法小樱', hero: 'wizard', score: 1560, tag: '白银' }
  ];

  const DAILY_MISSIONS = [
    { id: 'cap', name: '圈地达人', desc: '累计占领 120 格土地', target: 120, field: 'cap', reward: { coins: 160 }, icon: 'flag' },
    { id: 'kill', name: '猎手时刻', desc: '淘汰 2 名对手', target: 2, field: 'kills', reward: { gems: 2 }, icon: 'sword' },
    { id: 'game', name: '再来一局', desc: '完成 1 场对战', target: 1, field: 'games', reward: { coins: 220 }, icon: 'play' }
  ];

  const ACHIEVEMENTS = [
    { id: 'firstCap', name: '初次落笔', desc: '首次成功围住一块领地', target: 1, stat: 'hasCaptured', reward: { coins: 100 }, icon: 'pencil' },
    { id: 'cap500', name: '圈地新星', desc: '累计占领 500 格土地', target: 500, stat: 'totalCaptured', reward: { coins: 260 }, icon: 'flag' },
    { id: 'kill5', name: '收割者', desc: '累计淘汰 5 名对手', target: 5, stat: 'totalKills', reward: { gems: 2 }, icon: 'sword' },
    { id: 'pct25', name: '四分天下', desc: '单局领地占比达到 25%', target: 25, stat: 'bestPercent', reward: { gems: 3 }, icon: 'pie' },
    { id: 'win1', name: '初尝胜果', desc: '赢得 1 场对局胜利', target: 1, stat: 'wins', reward: { coins: 320 }, icon: 'crown' },
    { id: 'skins3', name: '时尚收藏家', desc: '拥有 3 位英雄', target: 3, stat: 'ownedCount', reward: { gems: 3 }, icon: 'hanger' }
  ];

  const TIPS = [
    '围出封闭的圈，圈内的空地就会变成你的领地。',
    '踩到对手留下的彩色轨迹，就能把他淘汰出局。',
    '沿着自己的领地走是安全的，离开领地才会留下轨迹。',
    '领地占比达到 100% 就能进入金币宝石雨奖励关卡！',
    '护盾存在时，对手的领地和轨迹都伤不到你。',
    '身法灵活一些：贴近对手的尾巴，然后快速折返！'
  ];

  const CONTROL_HINTS = [
    { keys: ['W', 'A', 'S', 'D'], text: '移动' },
    { keys: ['↑', '←', '↓', '→'], text: '方向键移动' },
    { keys: ['空格'], text: '暂停 / 继续' }
  ];

  const DEFAULT_SAVE = {
    version: 1,
    name: '纸片玩家',
    hero: 'chick',
    owned: ['chick'],
    coins: 680,
    gems: 12,
    bestPercent: 0,
    bestScore: 0,
    wins: 0,
    gamesPlayed: 0,
    totalKills: 0,
    totalCaptured: 0,
    hasCaptured: 0,
    bestKills: 0,
    selectedMode: 'classic',
    selectedMap: 'candy',
    missionsDate: '',
    missions: { cap: 0, kills: 0, games: 0, claimed: [] },
    achievementsClaimed: [],
    dailyClaimed: '',
    streak: 0,
    settings: { music: 0.55, sfx: 0.75, shake: true },
    seenTutorial: false
  };

  window.PaperData = {
    RARITY, SKINS, MODES, MAPS, PALETTE, BOT_NAMES, BOT_NAME_POOL,
    LEADERBOARD, DAILY_MISSIONS, ACHIEVEMENTS, TIPS, DEFAULT_SAVE
  };
})();
