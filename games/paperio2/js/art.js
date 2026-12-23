/* Paper.io 2 中文版 · 程序化美术（英雄、大厅场景） */
(function () {
  'use strict';

  const TAU = Math.PI * 2;

  /* ---------- 颜色工具 ---------- */
  function clamp255(v) { return Math.max(0, Math.min(255, Math.round(v))); }
  function hexToRgb(hex) {
    let h = String(hex || '#000').replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgbToHex(r, g, b) { return '#' + [r, g, b].map((v) => clamp255(v).toString(16).padStart(2, '0')).join(''); }
  function shade(hex, pct) {
    const c = hexToRgb(hex);
    if (pct >= 0) return rgbToHex(c.r + (255 - c.r) * pct, c.g + (255 - c.g) * pct, c.b + (255 - c.b) * pct);
    return rgbToHex(c.r * (1 + pct), c.g * (1 + pct), c.b * (1 + pct));
  }
  function mix(a, b, t) {
    const ca = hexToRgb(a), cb = hexToRgb(b);
    return rgbToHex(ca.r + (cb.r - ca.r) * t, ca.g + (cb.g - ca.g) * t, ca.b + (cb.b - ca.b) * t);
  }
  function rgba(hex, a) { const c = hexToRgb(hex); return `rgba(${c.r},${c.g},${c.b},${a})`; }

  function rr(ctx, x, y, w, h, r) {
    const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
  function poly(ctx, pts, fill, stroke, lw) {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 4; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
  }
  function circ(ctx, x, y, r, fill, stroke, lw) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 4; ctx.stroke(); }
  }
  function ell(ctx, x, y, rx, ry, fill, stroke, lw, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 4; ctx.stroke(); }
  }
  function line(ctx, x1, y1, x2, y2, stroke, lw, cap) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.strokeStyle = stroke; ctx.lineWidth = lw || 4; ctx.lineCap = cap || 'round'; ctx.stroke();
  }
  function star(ctx, x, y, r, fill, stroke, lw, points, inner) {
    const n = points || 5, ir = r * (inner || 0.48);
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / n, rad = i % 2 ? ir : r;
      const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 3; ctx.lineJoin = 'round'; ctx.stroke(); }
  }
  function sprinkle(ctx, x, y, len, ang, color, lw) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    line(ctx, -len / 2, 0, len / 2, 0, color, lw || 5);
    ctx.restore();
  }

  /* ---------- 英雄程序化绘制（逻辑画布 200 × 200） ---------- */
  function getOutline(c) { return mix(c.dark, '#1D1F4D', 0.42); }

  function drawBaseCube(ctx, c, opt) {
    const o = opt || {};
    const ol = getOutline(c);
    const leftFace = c.main, rightFace = mix(c.main, c.dark, 0.38), topFace = c.light;
    // 左侧面
    ctx.beginPath();
    ctx.moveTo(46, 62); ctx.lineTo(100, 90); ctx.lineTo(100, 172);
    ctx.quadraticCurveTo(100, 177, 95, 174); ctx.lineTo(51, 148);
    ctx.quadraticCurveTo(46, 145, 46, 138); ctx.closePath();
    const lg = ctx.createLinearGradient(46, 70, 100, 170);
    lg.addColorStop(0, shade(leftFace, 0.06)); lg.addColorStop(1, shade(leftFace, -0.06));
    ctx.fillStyle = lg; ctx.fill();
    ctx.strokeStyle = ol; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
    // 右侧面
    ctx.beginPath();
    ctx.moveTo(154, 62); ctx.lineTo(100, 90); ctx.lineTo(100, 172);
    ctx.quadraticCurveTo(100, 177, 105, 174); ctx.lineTo(149, 148);
    ctx.quadraticCurveTo(154, 145, 154, 138); ctx.closePath();
    const rg = ctx.createLinearGradient(100, 86, 154, 160);
    rg.addColorStop(0, rightFace); rg.addColorStop(1, shade(rightFace, -0.1));
    ctx.fillStyle = rg; ctx.fill();
    ctx.strokeStyle = ol; ctx.lineWidth = 5; ctx.stroke();
    // 顶面
    poly(ctx, [[100, 32], [155, 62], [100, 90], [45, 62]], topFace, ol, 5);
    // 顶面高光
    poly(ctx, [[100, 39], [137, 59], [100, 78], [63, 59]], rgba('#ffffff', 0.28));
    if (!o.noHighlight) {
      line(ctx, 52, 139, 54, 70, rgba('#ffffff', 0.28), 4);
    }
    return ol;
  }

  function eyes(ctx, c, opt) {
    const o = Object.assign({ y: 120, gap: 17, rx: 7.5, ry: 10, color: c.detail, white: true }, opt || {});
    [-1, 1].forEach((s) => {
      const x = 100 + s * o.gap;
      // 白色眼白
      if (o.white) ell(ctx, x, o.y, o.rx + 3, o.ry + 3, '#FFFFFF', getOutline(c), 3);
      ell(ctx, x + s * 0.8, o.y + 1, o.rx, o.ry, o.color);
      circ(ctx, x - 2.2 + s * 0.8, o.y - 3.5, 2.9, '#FFFFFF');
      circ(ctx, x + 3 + s * 0.5, o.y + 4.5, 1.5, rgba('#ffffff', 0.6));
    });
  }
  function blush(ctx, c, alpha, y) {
    ell(ctx, 67, y || 139, 8, 4.5, rgba(c.accent || '#FF7D9C', alpha || 0.55));
    ell(ctx, 133, y || 139, 8, 4.5, rgba(c.accent || '#FF7D9C', alpha || 0.55));
  }

  const DRAW = {
    chick(ctx, c) {
      const ol = drawBaseCube(ctx, c);
      // 小翅膀
      ell(ctx, 66, 113, 11, 15, shade(c.main, 0.12), ol, 4, 0.35);
      ell(ctx, 134, 113, 11, 15, shade(c.dark, 0.18), ol, 4, -0.35);
      // 呆毛
      [86, 100, 114].forEach((x, i) => {
        ctx.beginPath(); ctx.moveTo(x - 5, 42 + Math.abs(i - 1) * 3);
        ctx.quadraticCurveTo(x, 8 + Math.abs(i - 1) * 5, x + 6, 40 + Math.abs(i - 1) * 3);
        ctx.fillStyle = c.accent; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke();
      });
      eyes(ctx, c, { y: 116, gap: 18, color: c.detail });
      // 喙
      poly(ctx, [[100, 121], [113, 132], [100, 143], [87, 132]], c.accent, ol, 4);
      line(ctx, 91, 132, 109, 132, rgba('#7A2E00', 0.55), 2.5);
      blush(ctx, c, 0.38, 140);
      // 小脚
      ell(ctx, 74, 173, 9, 5, c.accent, ol, 3.5);
      ell(ctx, 126, 173, 9, 5, c.accent, ol, 3.5);
    },

    cake(ctx, c) {
      const ol = drawBaseCube(ctx, c);
      // 奶油淋面：左侧
      ctx.beginPath();
      ctx.moveTo(47, 64); ctx.lineTo(100, 92); ctx.lineTo(100, 114);
      ctx.quadraticCurveTo(92, 108, 88, 118); ctx.quadraticCurveTo(83, 102, 76, 110);
      ctx.quadraticCurveTo(70, 96, 62, 104); ctx.quadraticCurveTo(58, 92, 53, 96);
      ctx.lineTo(47, 92); ctx.closePath();
      ctx.fillStyle = c.extra; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke();
      // 奶油淋面：右侧
      ctx.beginPath();
      ctx.moveTo(153, 64); ctx.lineTo(100, 92); ctx.lineTo(100, 114);
      ctx.quadraticCurveTo(108, 108, 112, 118); ctx.quadraticCurveTo(117, 102, 124, 110);
      ctx.quadraticCurveTo(130, 96, 138, 104); ctx.quadraticCurveTo(142, 92, 147, 96);
      ctx.lineTo(153, 92); ctx.closePath();
      ctx.fillStyle = shade(c.extra, -0.07); ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4; ctx.stroke();
      // 顶面奶油
      poly(ctx, [[100, 34], [153, 62], [100, 88], [47, 62]], c.extra, ol, 4);
      // 糖针
      const cols = ['#37C6FF', '#FFD43B', '#9B6BFF', '#FF6B8A', '#56D98B'];
      const pts = [[82, 54, 0.5], [103, 42, -0.4], [122, 58, 0.8], [96, 68, -0.2], [70, 64, 1.1], [116, 72, 0.3], [88, 76, -0.9], [132, 68, 1.2]];
      pts.forEach((p, i) => sprinkle(ctx, p[0], p[1], 11, p[2], cols[i % cols.length], 4.5));
      // 顶部草莓
      ctx.beginPath(); ctx.moveTo(100, 58);
      ctx.bezierCurveTo(84, 54, 82, 38, 100, 30);
      ctx.bezierCurveTo(118, 38, 116, 54, 100, 58); ctx.closePath();
      ctx.fillStyle = c.accent; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4; ctx.stroke();
      poly(ctx, [[93, 35], [100, 26], [107, 35], [100, 39]], '#4FCE6C', ol, 3);
      circ(ctx, 94, 44, 1.6, '#FFE9A8'); circ(ctx, 103, 48, 1.6, '#FFE9A8'); circ(ctx, 106, 40, 1.6, '#FFE9A8');
      // 表情
      eyes(ctx, c, { y: 127, gap: 17, rx: 6.5, ry: 8.5 });
      ctx.beginPath(); ctx.arc(100, 137, 6, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.strokeStyle = ol; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.stroke();
      blush(ctx, c, 0.55, 139);
    },

    cat(ctx, c) {
      const ol = getOutline(c);
      // 耳朵
      poly(ctx, [[52, 66], [58, 20], [88, 44]], c.main, ol, 5);
      poly(ctx, [[62, 55], [64, 33], [78, 45]], c.accent, null, 0);
      poly(ctx, [[148, 66], [142, 20], [112, 44]], c.main, ol, 5);
      poly(ctx, [[138, 55], [136, 33], [122, 45]], c.accent, null, 0);
      drawBaseCube(ctx, c);
      // 额头条纹
      line(ctx, 92, 40, 94, 51, c.dark, 4); line(ctx, 100, 36, 100, 48, c.dark, 4); line(ctx, 108, 40, 106, 51, c.dark, 4);
      // 眼睛
      eyes(ctx, c, { y: 119, gap: 18, rx: 7.5, ry: 10, color: c.detail });
      // 鼻子与嘴
      poly(ctx, [[94, 131], [106, 131], [100, 138]], c.accent, ol, 3);
      ctx.beginPath(); ctx.moveTo(100, 138); ctx.quadraticCurveTo(96, 144, 90, 140); ctx.moveTo(100, 138); ctx.quadraticCurveTo(104, 144, 110, 140);
      ctx.strokeStyle = ol; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke();
      // 胡须
      [[72, 132, 50, 126], [72, 139, 48, 140], [128, 132, 150, 126], [128, 139, 152, 140]].forEach((w) => line(ctx, w[0], w[1], w[2], w[3], ol, 2.6));
      // 铃铛
      circ(ctx, 100, 154, 7, '#FFD43B', ol, 3.2);
      line(ctx, 95, 154, 105, 154, ol, 2.2); circ(ctx, 100, 158, 1.8, ol);
      blush(ctx, c, 0.45, 137);
    },

    dog(ctx, c) {
      const ol = getOutline(c);
      // 垂耳
      ell(ctx, 46, 84, 14, 32, c.accent, ol, 5, 0.22);
      ell(ctx, 154, 84, 14, 32, c.accent, ol, 5, -0.22);
      drawBaseCube(ctx, c);
      // 眉毛斑点
      ell(ctx, 83, 102, 6, 4, shade(c.accent, 0.25), null, 0, -0.2);
      ell(ctx, 117, 102, 6, 4, shade(c.accent, 0.25), null, 0, 0.2);
      eyes(ctx, c, { y: 120, gap: 18, rx: 7.5, ry: 10, color: c.detail });
      // 口鼻
      ell(ctx, 100, 138, 26, 17, c.extra, ol, 4);
      ell(ctx, 100, 130, 9, 6.5, c.accent);
      ctx.beginPath(); ctx.moveTo(100, 136); ctx.lineTo(100, 143); ctx.moveTo(100, 143); ctx.quadraticCurveTo(92, 146, 88, 139);
      ctx.moveTo(100, 143); ctx.quadraticCurveTo(108, 146, 112, 139);
      ctx.strokeStyle = ol; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke();
      // 舌头
      ell(ctx, 100, 153, 6, 8, '#FF7D9C', ol, 3);
      line(ctx, 100, 148, 100, 157, rgba(ol, 0.45), 2.2);
      // 项圈
      ctx.beginPath(); ctx.moveTo(66, 160); ctx.quadraticCurveTo(100, 176, 134, 160);
      ctx.strokeStyle = c.accent; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.stroke();
      circ(ctx, 100, 169, 6.5, '#FFD43B', ol, 3);
    },

    melon(ctx, c) {
      const ol = drawBaseCube(ctx, c);
      // 瓜皮顶面
      poly(ctx, [[100, 32], [155, 62], [100, 90], [45, 62]], c.accent, ol, 5);
      for (let i = -2; i <= 2; i++) {
        line(ctx, 100 + i * 17, 37 + Math.abs(i) * 4, 100 + i * 23, 80 - Math.abs(i) * 3, '#2F9A48', 5);
      }
      // 瓜皮边缘
      poly(ctx, [[46, 62], [100, 90], [100, 105], [46, 77]], c.accent, ol, 4.5);
      poly(ctx, [[154, 62], [100, 90], [100, 105], [154, 77]], shade(c.accent, -0.16), ol, 4.5);
      line(ctx, 54, 70, 92, 92, shade(c.accent, 0.35), 4);
      // 叶子
      poly(ctx, [[100, 32], [112, 20], [124, 28], [110, 36]], '#54CC6A', ol, 3.5);
      // 西瓜籽
      const seeds = [[76, 112, -0.5], [86, 146, 0.3], [69, 132, 0.2], [115, 116, 0.5], [130, 140, -0.3], [112, 152, 0.2]];
      seeds.forEach((s) => ell(ctx, s[0], s[1], 3.2, 5.5, c.detail, null, 0, s[2]));
      eyes(ctx, c, { y: 127, gap: 17, rx: 7, ry: 9.5 });
      ctx.beginPath(); ctx.arc(100, 138, 7, 0.1 * Math.PI, 0.9 * Math.PI); ctx.strokeStyle = ol; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.stroke();
      blush(ctx, c, 0.4, 140);
    },

    donut(ctx, c) {
      const ol = getOutline(c);
      const cx = 100, cy = 108;
      // 甜甜圈本体
      circ(ctx, cx, cy + 3, 68, '#F6B967', ol, 6);
      // 下半阴影
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy + 3, 66, 0, TAU); ctx.clip();
      const dg = ctx.createLinearGradient(0, cy, 0, cy + 72);
      dg.addColorStop(0, 'rgba(255,255,255,0)'); dg.addColorStop(1, 'rgba(180,96,20,.35)');
      ctx.fillStyle = dg; ctx.fillRect(cx - 70, cy, 140, 75);
      ctx.restore();
      // 粉色糖霜（带波浪边）
      ctx.beginPath();
      ctx.moveTo(34, 102);
      ctx.quadraticCurveTo(28, 50, 100, 42);
      ctx.quadraticCurveTo(172, 50, 166, 102);
      const drips = [[166, 106, 158, 122], [151, 114, 143, 128], [134, 120, 126, 110], [119, 112, 111, 126], [102, 118, 94, 108], [85, 118, 77, 130], [68, 122, 60, 112], [50, 116, 42, 120], [34, 104, 34, 102]];
      for (let i = 0; i < drips.length - 1; i++) {
        const a = drips[i], b = drips[i + 1];
        ctx.quadraticCurveTo(a[2], a[3], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      }
      ctx.closePath();
      const ig = ctx.createLinearGradient(0, 42, 0, 132);
      ig.addColorStop(0, c.light); ig.addColorStop(0.55, c.main); ig.addColorStop(1, c.dark);
      ctx.fillStyle = ig; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
      // 高光
      ctx.beginPath(); ctx.ellipse(72, 62, 24, 8, -0.55, 0, Math.PI * 1.25);
      ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke();
      // 糖针
      const cols = ['#FFFFFF', '#FFE45C', '#54D8FF', '#9B6BFF', '#FF6B8A', '#5FE0A0'];
      [[66, 76, 0.5], [88, 58, -0.3], [113, 55, 0.9], [135, 73, -0.6], [56, 98, -0.9], [148, 99, 0.6], [100, 76, 1.1], [76, 102, 0.2], [126, 104, -0.2], [128, 58, 1.3]].forEach((p, i) => sprinkle(ctx, p[0], p[1], 12, p[2], cols[i % cols.length], 4.5));
      // 中心孔
      ell(ctx, 100, 92, 22, 19, '#8E4E20', ol, 5);
      ell(ctx, 100, 94, 15, 12, '#6F3B18');
      // 表情（在下方糖霜上）
      eyes(ctx, c, { y: 132, gap: 17, rx: 6.5, ry: 8.5, white: true });
      ctx.beginPath(); ctx.arc(100, 139, 5.5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.strokeStyle = ol; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke();
      blush(ctx, c, 0.5, 140);
    },

    robot(ctx, c) {
      const ol = drawBaseCube(ctx, c);
      // 天线
      line(ctx, 100, 34, 100, 14, ol, 5);
      circ(ctx, 100, 12, 9, c.accent, ol, 4);
      circ(ctx, 97, 9, 2.5, '#FFFFFF');
      // 侧边耳麦
      rr(ctx, 31, 92, 18, 32, 8); ctx.fillStyle = c.accent; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4.5; ctx.stroke();
      rr(ctx, 151, 92, 18, 32, 8); ctx.fillStyle = c.accent; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4.5; ctx.stroke();
      // 面罩
      rr(ctx, 64, 100, 72, 30, 14); ctx.fillStyle = '#202A5C'; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 5; ctx.stroke();
      rr(ctx, 70, 105, 30, 5, 2.5); ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fill();
      // 发光眼睛
      rr(ctx, 76, 112, 14, 10, 5); ctx.fillStyle = c.accent; ctx.fill();
      rr(ctx, 110, 112, 14, 10, 5); ctx.fillStyle = c.accent; ctx.fill();
      circ(ctx, 80, 115, 2, '#FFFFFF'); circ(ctx, 114, 115, 2, '#FFFFFF');
      // 胸口面板
      rr(ctx, 86, 140, 28, 20, 6); ctx.fillStyle = c.extra; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4; ctx.stroke();
      poly(ctx, [[100, 144], [93, 152], [99, 152], [98, 158], [107, 149], [101, 149]], c.accent, ol, 2.2);
      // 铆钉
      circ(ctx, 57, 132, 3.2, c.accent); circ(ctx, 143, 132, 3.2, c.accent);
    },

    unicorn(ctx, c) {
      const ol = getOutline(c);
      // 鬃毛（后）
      [[62, 48, 15, c.accent], [50, 76, 14, '#9B8CFF'], [146, 60, 15, '#5FE0FF'], [154, 90, 13, c.accent], [58, 108, 11, '#FFE45C']].forEach((b) => circ(ctx, b[0], b[1], b[2], b[3], ol, 4));
      drawBaseCube(ctx, c);
      // 角
      poly(ctx, [[88, 42], [100, 2], [112, 42], [100, 50]], '#FFD43B', ol, 5);
      line(ctx, 92, 32, 108, 36, '#D7950A', 3.5); line(ctx, 96, 21, 106, 25, '#D7950A', 3.5);
      // 前额鬃毛
      [[84, 54, 12, c.accent], [100, 46, 13, '#FFE45C'], [116, 54, 12, '#5FE0FF'], [128, 68, 10, '#B28CFF']].forEach((b) => circ(ctx, b[0], b[1], b[2], b[3], ol, 4));
      // 耳朵
      poly(ctx, [[58, 55], [52, 34], [72, 46]], c.main, ol, 4);
      eyes(ctx, c, { y: 122, gap: 18, rx: 8, ry: 10.5, color: c.detail });
      // 星星高光
      star(ctx, 74, 119, 4.5, '#FFE45C', null, 0, 4, 0.4);
      star(ctx, 120, 124, 3.5, '#FFE45C', null, 0, 4, 0.4);
      ctx.beginPath(); ctx.arc(100, 136, 5.5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.strokeStyle = ol; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke();
      blush(ctx, c, 0.55, 139);
    },

    ninja(ctx, c) {
      const ol = drawBaseCube(ctx, c);
      // 头巾
      ctx.beginPath(); ctx.moveTo(46, 86); ctx.lineTo(100, 110); ctx.lineTo(154, 86); ctx.lineTo(154, 102); ctx.lineTo(100, 126); ctx.lineTo(46, 102); ctx.closePath();
      ctx.fillStyle = c.accent; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4.5; ctx.lineJoin = 'round'; ctx.stroke();
      // 头巾结与飘带
      ctx.beginPath(); ctx.moveTo(154, 94); ctx.quadraticCurveTo(184, 86, 188, 108); ctx.quadraticCurveTo(172, 104, 160, 116);
      ctx.closePath(); ctx.fillStyle = c.accent; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4; ctx.stroke();
      // 面罩
      ctx.beginPath(); ctx.moveTo(46, 130); ctx.lineTo(100, 146); ctx.lineTo(154, 130); ctx.lineTo(154, 146); ctx.lineTo(100, 176); ctx.lineTo(46, 146); ctx.closePath();
      ctx.fillStyle = c.dark; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4.5; ctx.lineJoin = 'round'; ctx.stroke();
      // 眼睛
      [-1, 1].forEach((s) => {
        ell(ctx, 100 + s * 18, 118, 9, 7, '#FFFFFF', ol, 3.5, s * 0.18);
        ell(ctx, 100 + s * 17, 118, 3.6, 5.2, c.detail);
        circ(ctx, 100 + s * 17 - 1.5, 116, 1.4, '#FFFFFF');
      });
      // 胸口徽章
      star(ctx, 100, 154, 8, c.accent, ol, 3, 4, 0.42);
      // 飘带
      ctx.beginPath(); ctx.moveTo(60, 152); ctx.quadraticCurveTo(42, 170, 26, 156); ctx.quadraticCurveTo(44, 178, 68, 164);
      ctx.fillStyle = c.accent; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 3.5; ctx.stroke();
    },

    panda(ctx, c) {
      const ol = getOutline(c);
      // 圆耳朵
      circ(ctx, 58, 38, 18, c.accent, ol, 5); circ(ctx, 142, 38, 18, c.accent, ol, 5);
      circ(ctx, 58, 38, 8, shade(c.accent, 0.25)); circ(ctx, 142, 38, 8, shade(c.accent, 0.25));
      drawBaseCube(ctx, c);
      // 机甲耳麦
      rr(ctx, 28, 96, 18, 30, 8); ctx.fillStyle = c.extra; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4.5; ctx.stroke();
      rr(ctx, 154, 96, 18, 30, 8); ctx.fillStyle = c.extra; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4.5; ctx.stroke();
      // 黑眼圈
      ell(ctx, 81, 118, 17, 21, c.accent, null, 0, 0.35);
      ell(ctx, 119, 118, 17, 21, c.accent, null, 0, -0.35);
      [-1, 1].forEach((s) => {
        ell(ctx, 100 + s * 18, 118, 8, 9.5, '#FFFFFF');
        ell(ctx, 100 + s * 17, 119, 4.5, 6, c.detail);
        circ(ctx, 100 + s * 17 - 2, 116.5, 2.2, '#FFFFFF');
      });
      // 鼻子嘴
      ell(ctx, 100, 136, 6.5, 4.5, c.detail);
      ctx.beginPath(); ctx.moveTo(100, 140); ctx.quadraticCurveTo(94, 147, 88, 141); ctx.moveTo(100, 140); ctx.quadraticCurveTo(106, 147, 112, 141);
      ctx.strokeStyle = ol; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke();
      // 胸口反应堆
      circ(ctx, 100, 154, 10, c.extra, ol, 4);
      circ(ctx, 100, 154, 4.5, '#FFFFFF');
      blush(ctx, c, 0.35, 138);
    },

    dino(ctx, c) {
      const ol = getOutline(c);
      // 背刺
      [[70, 38, -0.5], [100, 26, 0], [130, 38, 0.5], [156, 76, 1.1], [164, 112, 1.4]].forEach((s) => {
        ctx.save(); ctx.translate(s[0], s[1]); ctx.rotate(s[2]);
        poly(ctx, [[-12, 10], [0, -14], [12, 10]], c.accent, ol, 4.5); ctx.restore();
      });
      drawBaseCube(ctx, c);
      // 肚皮
      ell(ctx, 100, 150, 25, 19, c.extra, ol, 4);
      line(ctx, 86, 146, 114, 146, rgba(ol, 0.3), 3); line(ctx, 90, 156, 110, 156, rgba(ol, 0.3), 3);
      // 斑点
      circ(ctx, 63, 100, 4.5, c.dark); circ(ctx, 138, 98, 4.5, c.dark);
      // 眼睛
      eyes(ctx, c, { y: 115, gap: 18, rx: 7.5, ry: 10, color: c.detail });
      // 鼻孔
      circ(ctx, 79, 144, 2.4, ol); circ(ctx, 121, 144, 2.4, ol);
      // 嘴与小牙
      ctx.beginPath(); ctx.moveTo(82, 148); ctx.quadraticCurveTo(100, 156, 118, 148); ctx.strokeStyle = ol; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke();
      poly(ctx, [[86, 151], [91, 151], [88.5, 157]], '#FFFFFF', ol, 2.4);
      poly(ctx, [[109, 151], [114, 151], [111.5, 157]], '#FFFFFF', ol, 2.4);
      blush(ctx, c, 0.45, 135);
    },

    wizard(ctx, c) {
      const ol = getOutline(c);
      // 胡须（后层）
      ell(ctx, 78, 143, 15, 21, c.detail, ol, 4, 0.2);
      ell(ctx, 122, 143, 15, 21, c.detail, ol, 4, -0.2);
      drawBaseCube(ctx, c);
      // 胡须前层
      ctx.beginPath(); ctx.moveTo(78, 133); ctx.quadraticCurveTo(100, 145, 122, 133);
      ctx.quadraticCurveTo(122, 168, 100, 180); ctx.quadraticCurveTo(78, 168, 78, 133); ctx.closePath();
      ctx.fillStyle = c.detail; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4.5; ctx.lineJoin = 'round'; ctx.stroke();
      // 大胡子
      ctx.beginPath(); ctx.moveTo(100, 137); ctx.quadraticCurveTo(82, 128, 72, 142); ctx.quadraticCurveTo(86, 139, 100, 146);
      ctx.quadraticCurveTo(114, 139, 128, 142); ctx.quadraticCurveTo(118, 128, 100, 137); ctx.closePath();
      ctx.fillStyle = c.detail; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4; ctx.stroke();
      // 眼睛
      eyes(ctx, c, { y: 119, gap: 17, rx: 7, ry: 9, color: c.detail });
      // 巫师帽
      ell(ctx, 100, 50, 68, 15, c.dark, ol, 5);
      ctx.beginPath(); ctx.moveTo(56, 46); ctx.quadraticCurveTo(88, 26, 108, -2); ctx.quadraticCurveTo(112, 22, 144, 46); ctx.quadraticCurveTo(100, 62, 56, 46); ctx.closePath();
      const hg = ctx.createLinearGradient(60, 0, 144, 50); hg.addColorStop(0, c.light); hg.addColorStop(1, c.main);
      ctx.fillStyle = hg; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
      // 帽带
      ctx.beginPath(); ctx.moveTo(67, 38); ctx.quadraticCurveTo(100, 52, 133, 38); ctx.lineTo(140, 47); ctx.quadraticCurveTo(100, 62, 60, 47); ctx.closePath();
      ctx.fillStyle = c.accent; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4; ctx.stroke();
      // 星星
      star(ctx, 96, 16, 8, '#FFE45C', ol, 3, 5, 0.45);
      star(ctx, 122, 27, 5, c.extra, ol, 2.5, 5, 0.45);
      circ(ctx, 62, 122, 12, 'rgba(255,255,255,.16)', null, 0);
    },

    king(ctx, c) {
      const ol = getOutline(c);
      // 披风
      poly(ctx, [[48, 70], [22, 156], [46, 166], [62, 132]], c.accent, ol, 5);
      poly(ctx, [[152, 70], [178, 156], [154, 166], [138, 132]], shade(c.accent, -0.14), ol, 5);
      // 毛领
      circ(ctx, 46, 126, 11, '#FFFFFF', ol, 4); circ(ctx, 154, 126, 11, '#FFFFFF', ol, 4);
      drawBaseCube(ctx, c);
      // 王冠
      ctx.beginPath(); ctx.moveTo(55, 58); ctx.lineTo(52, 18); ctx.lineTo(76, 36); ctx.lineTo(100, 8); ctx.lineTo(124, 36); ctx.lineTo(148, 18); ctx.lineTo(145, 58);
      ctx.quadraticCurveTo(100, 82, 55, 58); ctx.closePath();
      const cg = ctx.createLinearGradient(0, 10, 0, 70); cg.addColorStop(0, '#FFE886'); cg.addColorStop(1, '#FFC21C');
      ctx.fillStyle = cg; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
      // 王冠底带
      ctx.beginPath(); ctx.moveTo(55, 50); ctx.quadraticCurveTo(100, 72, 145, 50); ctx.lineTo(145, 62); ctx.quadraticCurveTo(100, 84, 55, 62); ctx.closePath();
      ctx.fillStyle = '#F2A900'; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4; ctx.stroke();
      circ(ctx, 100, 33, 6, c.accent, ol, 3); circ(ctx, 70, 43, 4.5, '#5FE0FF', ol, 2.5); circ(ctx, 130, 43, 4.5, '#5FE0FF', ol, 2.5);
      circ(ctx, 100, 68, 5, c.accent, ol, 2.5);
      // 眼睛
      eyes(ctx, c, { y: 120, gap: 18, rx: 7, ry: 9, color: c.detail });
      // 八字胡
      ctx.beginPath(); ctx.moveTo(100, 134); ctx.quadraticCurveTo(84, 128, 70, 140); ctx.quadraticCurveTo(86, 139, 100, 142);
      ctx.quadraticCurveTo(114, 139, 130, 140); ctx.quadraticCurveTo(116, 128, 100, 134); ctx.closePath();
      ctx.fillStyle = c.detail; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 3.5; ctx.stroke();
      // 小胡子
      poly(ctx, [[94, 150], [106, 150], [100, 163]], c.detail, ol, 3);
      blush(ctx, c, 0.35, 138);
    },

    dragon(ctx, c) {
      const ol = getOutline(c);
      // 翅膀
      poly(ctx, [[48, 80], [8, 42], [18, 96], [36, 118], [24, 118], [50, 128]], c.dark, ol, 5);
      poly(ctx, [[152, 80], [192, 42], [182, 96], [164, 118], [176, 118], [150, 128]], shade(c.dark, -0.1), ol, 5);
      poly(ctx, [[42, 86], [20, 65], [28, 102]], c.accent);
      poly(ctx, [[158, 86], [180, 65], [172, 102]], c.accent);
      // 角
      poly(ctx, [[62, 52], [50, 16], [78, 42]], c.extra, ol, 5);
      poly(ctx, [[138, 52], [150, 16], [122, 42]], c.extra, ol, 5);
      drawBaseCube(ctx, c);
      // 肚皮鳞片
      ell(ctx, 100, 148, 27, 22, c.extra, ol, 4);
      [[84, 143], [116, 143], [92, 154], [108, 154]].forEach((p) => {
        ctx.beginPath(); ctx.arc(p[0], p[1], 7, 0.1 * Math.PI, 0.9 * Math.PI); ctx.strokeStyle = rgba(ol, 0.45); ctx.lineWidth = 3; ctx.stroke();
      });
      // 眼睛（竖瞳）
      [-1, 1].forEach((s) => {
        const x = 100 + s * 18, y = 115;
        ell(ctx, x, y, 11, 12, '#FFFFFF', ol, 3.5);
        ell(ctx, x + s, y + 1, 4, 8.5, c.detail);
        circ(ctx, x - 2, y - 3.5, 2.4, '#FFFFFF');
      });
      // 鼻孔 & 嘴
      circ(ctx, 87, 136, 2.6, ol); circ(ctx, 113, 136, 2.6, ol);
      ctx.beginPath(); ctx.moveTo(82, 142); ctx.quadraticCurveTo(100, 150, 118, 142); ctx.strokeStyle = ol; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.stroke();
      poly(ctx, [[88, 145], [94, 146], [91, 153]], '#FFFFFF', ol, 2.5);
      poly(ctx, [[112, 145], [106, 146], [109, 153]], '#FFFFFF', ol, 2.5);
      // 眉骨
      line(ctx, 68, 100, 86, 104, ol, 5); line(ctx, 132, 100, 114, 104, ol, 5);
    },

    astro(ctx, c) {
      const ol = getOutline(c);
      // 背包侧翼
      rr(ctx, 30, 82, 22, 62, 10); ctx.fillStyle = shade(c.dark, 0.25); ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 5; ctx.stroke();
      rr(ctx, 148, 82, 22, 62, 10); ctx.fillStyle = c.dark; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 5; ctx.stroke();
      drawBaseCube(ctx, c);
      // 天线
      line(ctx, 136, 44, 150, 16, ol, 4.5); circ(ctx, 151, 13, 7, c.accent, ol, 3.5);
      // 头盔面罩
      rr(ctx, 62, 94, 76, 42, 20); ctx.fillStyle = '#1C2559'; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 5.5; ctx.stroke();
      const vg = ctx.createLinearGradient(64, 96, 130, 136);
      vg.addColorStop(0, 'rgba(95,224,255,.75)'); vg.addColorStop(0.55, 'rgba(50,100,220,.25)'); vg.addColorStop(1, 'rgba(10,20,70,.15)');
      rr(ctx, 66, 98, 68, 34, 16); ctx.fillStyle = vg; ctx.fill();
      // 面罩高光与星星
      ctx.beginPath(); ctx.ellipse(88, 107, 20, 5, -0.25, 0, Math.PI * 1.2); ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 4.5; ctx.lineCap = 'round'; ctx.stroke();
      star(ctx, 122, 112, 4, '#FFFFFF', null, 0, 4, 0.4);
      // 眼睛
      [-1, 1].forEach((s) => {
        ell(ctx, 100 + s * 16, 121, 7, 8.5, '#FFFFFF');
        ell(ctx, 100 + s * 15, 122, 3.6, 5, '#22306F');
        circ(ctx, 100 + s * 15 - 1.6, 119, 1.8, '#FFFFFF');
      });
      // 胸前控制台
      rr(ctx, 76, 144, 48, 22, 8); ctx.fillStyle = c.extra; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4; ctx.stroke();
      circ(ctx, 86, 155, 4, '#FF5D6E', ol, 2); circ(ctx, 100, 155, 4, '#5FE0A0', ol, 2); circ(ctx, 114, 155, 4, '#59D8FF', ol, 2);
      // 小徽章
      star(ctx, 146, 134, 7, c.accent, ol, 2.5, 5, 0.45);
    },

    phoenix(ctx, c) {
      const ol = getOutline(c);
      // 火焰羽翼
      [[0, 1], [1, -1]].forEach(([s]) => {
        const x = 100 + s * 56;
        const wing = [[x, 76], [x + s * 40, 40], [x + s * 32, 82], [x + s * 48, 86], [x + s * 26, 106], [x + s * 38, 122], [x + s * 8, 122]];
        poly(ctx, wing, c.accent, ol, 5);
        poly(ctx, [[x + s * 2, 82], [x + s * 26, 60], [x + s * 18, 92], [x + s * 28, 104], [x + s * 6, 112]], '#FFD43B');
        poly(ctx, [[x + s * 22, 84], [x + s * 34, 78], [x + s * 22, 100]], c.extra);
      });
      // 头顶羽冠
      [[-24, -10], [-10, -22], [4, -26], [18, -22], [28, -8]].forEach(([dx, dy], i) => {
        const a = (dx / 30) * 0.45;
        ctx.save(); ctx.translate(100 + dx * 0.7, 40 + dy * 0.45); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(-11, 12); ctx.quadraticCurveTo(-5, -16, 2, -24); ctx.quadraticCurveTo(14, -8, 12, 12); ctx.closePath();
        ctx.fillStyle = i % 2 ? c.accent : c.extra; ctx.fill(); ctx.strokeStyle = ol; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke();
        ctx.restore();
      });
      drawBaseCube(ctx, c);
      // 额头宝石
      poly(ctx, [[100, 96], [108, 108], [100, 120], [92, 108]], c.extra, ol, 4);
      // 眼睛
      eyes(ctx, c, { y: 130, gap: 18, rx: 7, ry: 8.5, color: c.detail });
      // 金色喙
      poly(ctx, [[100, 134], [110, 142], [100, 152], [90, 142]], c.extra, ol, 3.6);
      // 眼线
      line(ctx, 72, 121, 84, 117, ol, 4); line(ctx, 128, 121, 116, 117, ol, 4);
      blush(ctx, c, 0.5, 142);
    }
  };

  let _spriteCache = {};
  const SPRITE_SIZE = 300;

  function buildHeroSprite(skin) {
    const cv = document.createElement('canvas');
    cv.width = SPRITE_SIZE; cv.height = SPRITE_SIZE;
    const ctx = cv.getContext('2d');
    ctx.save();
    ctx.scale(1.5, 1.5);
    // 轻微底座阴影
    ell(ctx, 100, 178, 58, 13, 'rgba(24,38,84,.18)');
    ell(ctx, 100, 178, 38, 8, 'rgba(24,38,84,.16)');
    try {
      (DRAW[skin.kind] || DRAW.chick)(ctx, skin.colors || {}, skin);
    } catch (err) {
      drawBaseCube(ctx, skin.colors || { main: '#FFD43B', light: '#FFEA8A', dark: '#E39A12', accent: '#FF8A3D', detail: '#2B3A8F' });
    }
    ctx.restore();
    return cv;
  }

  function getHeroSprite(skinOrId) {
    const skin = typeof skinOrId === 'string' ? (window.PaperData.SKINS.find((s) => s.id === skinOrId) || window.PaperData.SKINS[0]) : skinOrId;
    if (!skin) return buildHeroSprite(window.PaperData.SKINS[0]);
    if (!_spriteCache[skin.id]) _spriteCache[skin.id] = buildHeroSprite(skin);
    return _spriteCache[skin.id];
  }

  function drawHeroSprite(ctx, skinId, x, y, size, opts) {
    const o = opts || {};
    const spr = getHeroSprite(skinId);
    ctx.save();
    ctx.translate(x, y);
    if (o.rotate) ctx.rotate(o.rotate);
    if (o.scaleX || o.scaleY) ctx.scale(o.scaleX || 1, o.scaleY || 1);
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    ctx.drawImage(spr, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  /* ---------- 大厅动态插画场景 ---------- */
  class LobbyScene {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.w = 0; this.h = 0; this.dpr = 1;
      this.t0 = performance.now();
      this.mapCanvas = null;
      this.floating = [];
      this.running = false;
      this._tick = this._tick.bind(this);
      this.resize();
    }
    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(320, rect.width || window.innerWidth);
      const h = Math.max(320, rect.height || window.innerHeight);
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      this.canvas.width = Math.round(w * this.dpr);
      this.canvas.height = Math.round(h * this.dpr);
      this.w = w; this.h = h;
      this.buildMap();
      this.floating = [];
      const rnd = mulberry32(20261223);
      const colors = ['#FFE45C', '#FF6B9E', '#5FE0FF', '#FFFFFF', '#B28CFF', '#FFB03A'];
      for (let i = 0; i < 22; i++) {
        this.floating.push({
          x: rnd() * w, y: rnd() * h, s: 8 + rnd() * 18,
          sp: 0.25 + rnd() * 0.55, ph: rnd() * TAU, kind: rnd() < 0.3 ? 'gem' : rnd() < 0.5 ? 'coin' : 'spark',
          c: colors[Math.floor(rnd() * colors.length)], rot: rnd() * TAU
        });
      }
    }
    start() {
      if (this.running) return;
      this.running = true;
      requestAnimationFrame(this._tick);
    }
    stop() { this.running = false; }

    buildMap() {
      const cv = document.createElement('canvas');
      cv.width = 1280; cv.height = 860;
      const ctx = cv.getContext('2d');
      const W = 1280, H = 860;
      // 圆角底图
      ctx.save();
      rr(ctx, 0, 0, W, H, 72); ctx.clip();
      // 底色与渐变
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#FFF7EB'); bg.addColorStop(0.55, '#FFEFF4'); bg.addColorStop(1, '#E9F8FF');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      // 柔和色块
      softBlob(ctx, 170, 210, 250, '#FFE2EF', 0.9);
      softBlob(ctx, 1020, 200, 250, '#FFEFC4', 0.85);
      softBlob(ctx, 1060, 710, 260, '#DDF4FF', 0.9);
      softBlob(ctx, 270, 760, 230, '#E5F9EA', 0.85);
      // 纸格纹
      ctx.strokeStyle = 'rgba(173,134,170,.10)'; ctx.lineWidth = 2;
      for (let x = 0; x <= W; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y <= H; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

      // 装饰糖针
      const rnd = mulberry32(77);
      const spCols = ['#FFB7D9', '#FFD86B', '#8ADCFF', '#B8A2FF', '#8CE8BD'];
      for (let i = 0; i < 80; i++) {
        const x = rnd() * W, y = rnd() * H, a = rnd() * TAU;
        ctx.save(); ctx.globalAlpha = 0.5; sprinkle(ctx, x, y, 14 + rnd() * 14, a, spCols[i % spCols.length], 5); ctx.restore();
      }

      // 领地：绘制带立体侧边的圆润色块
      const blobs = [
        { pts: [[60, 560], [150, 420], [330, 380], [500, 430], [560, 560], [490, 720], [290, 790], [110, 730]], top: '#FFC928', light: '#FFE58A', dark: '#D58A00' },
        { pts: [[720, 80], [960, 40], [1180, 100], [1240, 270], [1170, 410], [990, 420], [860, 330], [760, 220]], top: '#FF6B9E', light: '#FFA9C5', dark: '#C72E67' },
        { pts: [[820, 520], [1010, 470], [1180, 540], [1230, 690], [1100, 820], [880, 800], [770, 690]], top: '#42C6FF', light: '#96E0FF', dark: '#0D7FC4' },
        { pts: [[570, 250], [680, 210], [740, 320], [700, 470], [590, 500], [520, 390]], top: '#9B6BFF', light: '#C5A9FF', dark: '#6034CF' }
      ];
      blobs.forEach((b) => {
        // 立体侧边
        ctx.save(); ctx.translate(0, 24);
        drawSmoothBlob(ctx, b.pts, b.dark);
        ctx.restore();
        // 顶面
        drawSmoothBlob(ctx, b.pts, b.top);
        ctx.save();
        smoothPath(ctx, b.pts); ctx.clip();
        // 高光与纹理
        ctx.fillStyle = 'rgba(255,255,255,.16)';
        for (let y = -40; y < H + 80; y += 86) {
          ctx.save(); ctx.translate(0, y); ctx.rotate(-0.32);
          ctx.fillRect(-200, 0, W + 500, 24); ctx.restore();
        }
        const hl = ctx.createLinearGradient(0, 100, 0, 500); hl.addColorStop(0, 'rgba(255,255,255,.35)'); hl.addColorStop(0.3, 'rgba(255,255,255,0)');
        ctx.fillStyle = hl; ctx.fillRect(0, 0, W, H);
        ctx.restore();
        // 轮廓
        ctx.save(); ctx.strokeStyle = rgba(b.dark, 0.75); ctx.lineWidth = 5; smoothPath(ctx, b.pts); ctx.stroke(); ctx.restore();
      });

      // 轨迹线
      const trails = [
        { col: '#FFC928', dark: '#D58A00', pts: [[300, 560], [250, 450], [340, 350], [430, 420], [420, 540], [530, 590], [640, 540], [700, 620]] },
        { col: '#FF6B9E', dark: '#C72E67', pts: [[1020, 270], [900, 220], [830, 300], [860, 420], [950, 450]] },
        { col: '#42C6FF', dark: '#0D7FC4', pts: [[900, 660], [990, 600], [1080, 640], [1090, 730]] }
      ];
      trails.forEach((t) => {
        ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        const path = () => { ctx.beginPath(); t.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1] + 12) : ctx.moveTo(p[0], p[1] + 12))); };
        path(); ctx.strokeStyle = 'rgba(40,34,90,.16)'; ctx.lineWidth = 52; ctx.stroke();
        path(); ctx.strokeStyle = t.dark; ctx.lineWidth = 46; ctx.stroke();
        ctx.beginPath(); t.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.strokeStyle = t.col; ctx.lineWidth = 42; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.42)'; ctx.lineWidth = 9; ctx.setLineDash([26, 34]); ctx.stroke();
        ctx.restore();
      });

      // 地图上的小装饰
      const deco = [[640, 130, '#FFD86B'], [705, 150, '#FF9CC9'], [570, 640, '#A7E8FF'], [1150, 560, '#FFE58A'], [760, 760, '#FFC928'], [1140, 430, '#9B6BFF'], [200, 250, '#FF9CC9'], [1000, 760, '#8CE8BD']];
      deco.forEach(([x, y, c], i) => {
        ctx.save(); ctx.globalAlpha = 0.9;
        star(ctx, x, y, 16 + (i % 3) * 4, c, 'rgba(255,255,255,.85)', 4, i % 2 ? 4 : 5, 0.48);
        ctx.restore();
      });
      ctx.restore();
      // 外边框
      ctx.save(); rr(ctx, 3, 3, W - 6, H - 6, 70); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 9; ctx.stroke(); ctx.restore();
      this.mapCanvas = cv;
      this.mapW = W; this.mapH = H;
    }

    _tick(now) {
      if (!this.running) return;
      this.draw((now - this.t0) / 1000);
      requestAnimationFrame(this._tick);
    }

    draw(t) {
      const ctx = this.ctx, w = this.w, h = this.h;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      // 天空渐变
      const g = ctx.createLinearGradient(0, 0, w * 0.4, h);
      g.addColorStop(0, '#45C4FF'); g.addColorStop(0.45, '#58CFFF'); g.addColorStop(1, '#8EEBFF');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // 太阳光晕
      const sun = ctx.createRadialGradient(w * 0.78, h * 0.05, 10, w * 0.78, h * 0.05, Math.max(w, h) * 0.75);
      sun.addColorStop(0, 'rgba(255,248,190,.75)'); sun.addColorStop(0.35, 'rgba(255,241,170,.22)'); sun.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sun; ctx.fillRect(0, 0, w, h);
      // 旋转光线
      ctx.save(); ctx.translate(w * 0.8, h * 0.12); ctx.rotate(t * 0.035);
      for (let i = 0; i < 12; i++) {
        ctx.rotate(TAU / 12);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(900, -55); ctx.lineTo(900, 55); ctx.closePath();
        ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(255,244,180,.06)'; ctx.fill();
      }
      ctx.restore();
      // 大云朵
      drawCloud(ctx, w * 0.14 + Math.sin(t * 0.12) * 22, h * 0.16, 150, 0.22);
      drawCloud(ctx, w * 0.58 + Math.sin(t * 0.09 + 1) * 28, h * 0.1, 110, 0.18);
      drawCloud(ctx, w * 0.92 + Math.sin(t * 0.11 + 2) * 18, h * 0.46, 130, 0.14);
      // 背景大圆装饰
      ctx.save(); ctx.globalAlpha = 0.12; ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(w * 0.7, h * 0.98, h * 0.48, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(w * 0.08, h * 0.95, h * 0.3, 0, TAU); ctx.fill();
      ctx.restore();

      // 地图岛屿
      if (this.mapCanvas) {
        const mobile = w < 820;
        const mw = mobile ? Math.max(760, w * 1.5) : Math.min(w * 0.86, h * 1.42, 1180);
        const mh = mw * (860 / 1280);
        const cx = mobile ? w * 0.55 : w * 0.68;
        const cy = mobile ? h * 0.64 : h * 0.55;
        const scale = mobile ? 0.92 : 1;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.13 + Math.sin(t * 0.16) * 0.008);
        // 阴影
        ctx.save(); ctx.globalAlpha = 0.26; ctx.fillStyle = '#0B3F8A';
        rr(ctx, -mw / 2 + 12, -mh / 2 + 46, mw, mh, mw * 0.056); ctx.fill(); ctx.restore();
        // 立体侧边
        ctx.fillStyle = '#C7E9FB';
        rr(ctx, -mw / 2, -mh / 2 + 24, mw, mh, mw * 0.056); ctx.fill();
        ctx.drawImage(this.mapCanvas, -mw / 2, -mh / 2, mw, mh);
        // 浮空大英雄
        const bob = (ph, amp) => Math.sin(t * 2.1 + ph) * amp;
        const heroScale = mobile ? 0.72 : 1;
        // 粉色蛋糕（右上方）
        drawHeroSprite(ctx, 'cake', mw * 0.27, -mh * 0.22 + bob(1, 10) - 10, 182 * heroScale, { rotate: 0.05 + Math.sin(t * 1.2) * 0.03 });
        // 蓝色小恐龙/机器人在右侧
        drawHeroSprite(ctx, 'robot', mw * 0.36, mh * 0.18 + bob(2.4, 9), 150 * heroScale, { rotate: -0.04 });
        // 主视觉：纸片小鸡（前景）
        drawHeroSprite(ctx, 'chick', mw * 0.07, mh * 0.22 + bob(0.2, 12), 256 * heroScale, { rotate: 0.025 + Math.sin(t * 1.25) * 0.025 });
        ctx.restore();
      }

      // 漂浮的小元素
      this.floating.forEach((p, i) => {
        const y = (p.y - t * 18 * p.sp) % (h + 80); const yy = y < -40 ? y + h + 80 : y;
        const x = p.x + Math.sin(t * 0.8 + p.ph) * 18;
        const a = 0.45 + Math.sin(t * 1.6 + p.ph) * 0.25;
        ctx.save(); ctx.translate(x, yy); ctx.globalAlpha = Math.max(0.08, a); ctx.rotate(Math.sin(t * 0.6 + p.ph) * 0.35 + p.rot * 0.2);
        if (p.kind === 'gem') drawGemShape(ctx, 0, 0, p.s, p.c);
        else if (p.kind === 'coin') drawCoinShape(ctx, 0, 0, p.s, p.c);
        else { spark(ctx, 0, 0, p.s * 0.7, p.c); }
        ctx.restore();
      });
    }
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function softBlob(ctx, x, y, r, color, alpha) {
    ctx.save(); ctx.globalAlpha = alpha || 1;
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function smoothPath(ctx, pts) {
    ctx.beginPath();
    const n = pts.length;
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let m = mid(pts[n - 1], pts[0]); ctx.moveTo(m[0], m[1]);
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n], mm = mid(p, q);
      ctx.quadraticCurveTo(p[0], p[1], mm[0], mm[1]);
    }
    ctx.closePath();
  }
  function drawSmoothBlob(ctx, pts, fill) { smoothPath(ctx, pts); ctx.fillStyle = fill; ctx.fill(); }
  function drawCloud(ctx, x, y, s, alpha) {
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = alpha || 0.2; ctx.fillStyle = '#FFFFFF';
    [[0, 0, 0.55], [0.48, -0.12, 0.42], [-0.5, 0.08, 0.38], [0.22, 0.16, 0.45], [-0.18, 0.18, 0.4]].forEach(([dx, dy, r]) => {
      ctx.beginPath(); ctx.arc(dx * s, dy * s, r * s, 0, TAU); ctx.fill();
    });
    ctx.restore();
  }
  function spark(ctx, x, y, s, color) {
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = color || '#FFFFFF';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, rad = i % 2 ? s * 0.28 : s;
      const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function drawCoinShape(ctx, x, y, s, color) {
    ctx.save(); ctx.translate(x, y);
    circ(ctx, 0, 0, s, '#E39A00', '#A86400', Math.max(2, s * 0.15));
    circ(ctx, 0, 0, s * 0.74, color || '#FFD43B', null, 0);
    star(ctx, 0, 0, s * 0.38, '#FFF3B0', null, 0, 5, 0.46);
    ctx.restore();
  }
  function drawGemShape(ctx, x, y, s, color) {
    ctx.save(); ctx.translate(x, y);
    const c = color || '#FF6BCB';
    poly(ctx, [[-s * 0.75, -s * 0.2], [-s * 0.38, -s * 0.72], [s * 0.38, -s * 0.72], [s * 0.75, -s * 0.2], [0, s * 0.86]], c, 'rgba(255,255,255,.85)', Math.max(2, s * 0.14));
    poly(ctx, [[-s * 0.75, -s * 0.2], [-s * 0.38, -s * 0.72], [-s * 0.08, -s * 0.2]], 'rgba(255,255,255,.5)');
    line(ctx, -s * 0.75, -s * 0.2, s * 0.75, -s * 0.2, 'rgba(255,255,255,.5)', Math.max(1.5, s * 0.08));
    line(ctx, -s * 0.08, -s * 0.2, 0, s * 0.86, 'rgba(255,255,255,.35)', Math.max(1.5, s * 0.07));
    ctx.restore();
  }

  window.PaperArt = {
    TAU, hexToRgb, rgbToHex, shade, mix, rgba, rr, poly, circ, ell, line, star, sprinkle,
    getHeroSprite, drawHeroSprite, LobbyScene, mulberry32,
    drawCoinShape, drawGemShape, spark, drawCloud
  };
})();
