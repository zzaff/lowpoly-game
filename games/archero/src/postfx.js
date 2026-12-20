/* ============================================================
   postfx.js — 自研 HDR 后处理管线（不依赖 addons）
   Scene(HalfFloat, MSAA) → 亮度提取 → 多级高斯 Bloom →
   ACES 色调映射 → 动漫调色(饱和/对比/暖度/暗部染色) → 暗角 → sRGB
   ============================================================ */
import * as THREE from 'three';

const QUAD_VERT = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4( position.xy, 0.0, 1.0 );
}`;

const BRIGHT_FRAG = /* glsl */`
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uKnee;
void main() {
  vec2 o = uTexel * 0.5;
  vec3 c = texture2D( tSrc, vUv + vec2( -o.x, -o.y ) ).rgb;
  c += texture2D( tSrc, vUv + vec2( o.x, -o.y ) ).rgb;
  c += texture2D( tSrc, vUv + vec2( -o.x, o.y ) ).rgb;
  c += texture2D( tSrc, vUv + vec2( o.x, o.y ) ).rgb;
  c *= 0.25;
  c = min( c, vec3( 24.0 ) );
  float lum = max( c.r, max( c.g, c.b ) );
  float soft = clamp( lum - uThreshold + uKnee, 0.0, 2.0 * uKnee );
  soft = soft * soft / ( 4.0 * uKnee + 1e-5 );
  float contrib = max( soft, lum - uThreshold ) / max( lum, 1e-4 );
  gl_FragColor = vec4( c * contrib, 1.0 );
}`;

const DOWN_FRAG = /* glsl */`
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
void main() {
  vec2 o = uTexel * 0.5;
  vec3 c = texture2D( tSrc, vUv + vec2( -o.x, -o.y ) ).rgb;
  c += texture2D( tSrc, vUv + vec2( o.x, -o.y ) ).rgb;
  c += texture2D( tSrc, vUv + vec2( -o.x, o.y ) ).rgb;
  c += texture2D( tSrc, vUv + vec2( o.x, o.y ) ).rgb;
  gl_FragColor = vec4( c * 0.25, 1.0 );
}`;

const BLUR_FRAG = /* glsl */`
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uDir;
void main() {
  vec3 c = texture2D( tSrc, vUv ).rgb * 0.2270270270;
  c += texture2D( tSrc, vUv + uDir * 1.3846153846 ).rgb * 0.3162162162;
  c += texture2D( tSrc, vUv - uDir * 1.3846153846 ).rgb * 0.3162162162;
  c += texture2D( tSrc, vUv + uDir * 3.2307692308 ).rgb * 0.0702702703;
  c += texture2D( tSrc, vUv - uDir * 3.2307692308 ).rgb * 0.0702702703;
  gl_FragColor = vec4( c, 1.0 );
}`;

const COMPOSITE_FRAG = /* glsl */`
varying vec2 vUv;
uniform sampler2D tScene;
uniform sampler2D tB0;
uniform sampler2D tB1;
uniform sampler2D tB2;
uniform sampler2D tB3;
uniform sampler2D tB4;
uniform float uBloom;
uniform float uExposure;
uniform float uSaturation;
uniform float uContrast;
uniform float uVignette;
uniform float uWarmth;
uniform float uChroma;
uniform float uLift;
uniform vec3 uShadowTint;
uniform float uTime;

vec3 RRTAndODTFit( vec3 v ) {
  vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
  vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
  return a / b;
}
vec3 ACESFilmic( vec3 color ) {
  const mat3 ACESInputMat = mat3(
    vec3( 0.59719, 0.07600, 0.02840 ),
    vec3( 0.35458, 0.90834, 0.13383 ),
    vec3( 0.04823, 0.01566, 0.83777 ) );
  const mat3 ACESOutputMat = mat3(
    vec3( 1.60475, -0.10208, -0.00327 ),
    vec3( -0.53108, 1.10813, -0.07276 ),
    vec3( -0.07367, -0.00605, 1.07602 ) );
  color = ACESInputMat * color;
  color = RRTAndODTFit( color );
  color = ACESOutputMat * color;
  return clamp( color, 0.0, 1.0 );
}
vec3 linearToSRGB( vec3 c ) {
  return mix( pow( c, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), c * 12.92, vec3( lessThanEqual( c, vec3( 0.0031308 ) ) ) );
}
float hash( vec2 p ) {
  return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
}
void main() {
  vec2 uv = vUv;
  vec2 d = uv - 0.5;
  float r2 = dot( d, d );
  // 轻微径向色散（只在高亮边缘可见，强度约 1~2 像素）
  vec2 ca = d * r2 * uChroma * 0.014;
  vec3 col;
  col.r = texture2D( tScene, uv - ca ).r;
  col.g = texture2D( tScene, uv ).g;
  col.b = texture2D( tScene, uv + ca ).b;
  // 宽而柔的泛光
  vec3 bloom = texture2D( tB0, uv ).rgb * 0.32
             + texture2D( tB1, uv ).rgb * 0.26
             + texture2D( tB2, uv ).rgb * 0.20
             + texture2D( tB3, uv ).rgb * 0.13
             + texture2D( tB4, uv ).rgb * 0.09;
  col += bloom * uBloom;
  col *= uExposure / 0.6;
  col = ACESFilmic( col );
  // 动漫调色
  float l = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) );
  col = mix( vec3( l ), col, uSaturation );
  col = ( col - 0.5 ) * uContrast + 0.5;
  col = max( col, 0.0 );
  // 暗部染色（让阴影偏冷紫/蓝，高光保持温暖）
  float shadowW = ( 1.0 - smoothstep( 0.0, 0.5, l ) );
  col += uShadowTint * shadowW * 0.06;
  // 色温：暖色高光
  float hiW = smoothstep( 0.35, 0.95, l );
  col *= mix( vec3( 1.0 ), vec3( 1.0 + uWarmth, 1.0 + uWarmth * 0.28, 1.0 - uWarmth * 0.75 ), hiW );
  col += uLift;
  // 柔和暗角
  float vig = smoothstep( 0.98, 0.22, length( d * vec2( 1.0, 0.9 ) ) * 1.12 );
  col *= mix( 1.0, vig, uVignette );
  col = clamp( col, 0.0, 1.0 );
  col = linearToSRGB( col );
  // 细颗粒抖动，消除色带
  col += ( hash( gl_FragCoord.xy + fract( uTime ) * 61.7 ) - 0.5 ) / 255.0;
  gl_FragColor = vec4( col, 1.0 );
}`;

const BLOOM_WEIGHTS = null;

export class PostFX {
  constructor(renderer, opts = {}) {
    this.renderer = renderer;
    this.levels = opts.levels ?? 5;
    this.bloomScale = opts.bloomScale ?? 0.5;
    this.msaa = opts.msaa ?? 4;
    this.width = 2; this.height = 2;

    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);

    const base = { depthTest: false, depthWrite: false, blending: THREE.NoBlending };
    this.brightMat = new THREE.ShaderMaterial({ ...base, vertexShader: QUAD_VERT, fragmentShader: BRIGHT_FRAG, uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0.9 }, uKnee: { value: 0.22 }, } });
    this.downMat = new THREE.ShaderMaterial({ ...base, vertexShader: QUAD_VERT, fragmentShader: DOWN_FRAG, uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, } });
    this.blurMat = new THREE.ShaderMaterial({ ...base, vertexShader: QUAD_VERT, fragmentShader: BLUR_FRAG, uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2() }, } });
    this.compMat = new THREE.ShaderMaterial({
      ...base, vertexShader: QUAD_VERT, fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        tScene: { value: null }, tB0: { value: null }, tB1: { value: null }, tB2: { value: null }, tB3: { value: null }, tB4: { value: null },
        uBloom: { value: 0.62 }, uExposure: { value: 1.04 }, uSaturation: { value: 1.12 }, uContrast: { value: 1.04 },
        uVignette: { value: 0.3 }, uWarmth: { value: 0.03 }, uChroma: { value: 0.55 }, uLift: { value: 0.0 },
        uShadowTint: { value: new THREE.Color(0.55, 0.62, 1.0) }, uTime: { value: 0 }
      }
    });

    this.sceneRT = null;
    this.mips = [];
    this._createTargets();
  }

  _rt(w, h, msaa = 0) {
    const rt = new THREE.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), {
      type: THREE.HalfFloatType, format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      depthBuffer: msaa > 0, stencilBuffer: false, samples: msaa,
      generateMipmaps: false
    });
    rt.texture.colorSpace = THREE.NoColorSpace;
    rt.texture.wrapS = rt.texture.wrapT = THREE.ClampToEdgeWrapping;
    return rt;
  }

  _createTargets() {
    this._disposeTargets();
    const w = this.width, h = this.height;
    this.sceneRT = this._rt(w, h, this.msaa);
    this.sceneRT.depthBuffer = true;
    this.mips = [];
    for (let i = 0; i < this.levels; i++) {
      const sc = this.bloomScale * Math.pow(0.5, i);
      const mw = Math.max(2, Math.round(w * sc)), mh = Math.max(2, Math.round(h * sc));
      const sc2 = sc * 0.5;
      const dw = Math.max(2, Math.round(w * sc2)), dh = Math.max(2, Math.round(h * sc2));
      this.mips.push({
        w: mw, h: mh,
        a: this._rt(mw, mh),
        tmp: this._rt(mw, mh),
        blur: this._rt(mw, mh),
        next: i < this.levels - 1 ? this._rt(dw, dh) : null
      });
    }
  }

  _disposeTargets() {
    if (this.sceneRT) this.sceneRT.dispose();
    for (const m of this.mips) { m.a.dispose(); m.tmp.dispose(); m.blur.dispose(); if (m.next) m.next.dispose(); }
    this.mips = [];
  }

  setSize(w, h) {
    w = Math.max(2, Math.floor(w)); h = Math.max(2, Math.floor(h));
    if (w === this.width && h === this.height && this.sceneRT) return;
    this.width = w; this.height = h;
    this._createTargets();
  }

  setTheme(theme) {
    const g = theme.grade || {};
    const u = this.compMat.uniforms;
    u.uExposure.value = theme.exposure ?? 1.04;
    u.uBloom.value = g.bloom ?? 0.62;
    u.uSaturation.value = g.saturation ?? 1.12;
    u.uContrast.value = g.contrast ?? 1.04;
    u.uVignette.value = g.vignette ?? 0.3;
    u.uWarmth.value = g.warmth ?? 0.04;
    u.uChroma.value = g.chroma ?? 0.5;
    u.uLift.value = g.lift ?? 0.0;
    const st = g.shadowTint || [0.55, 0.62, 1.0];
    u.uShadowTint.value.setRGB(st[0], st[1], st[2]);
    this.bloomThreshold = g.threshold ?? 0.9;
  }

  _pass(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.quadCam);
    if (this.stats) this.stats.passes++;
  }

  render(scene, camera, time = 0) {
    const r = this.renderer;
    // 1. scene → HDR MSAA target
    r.setRenderTarget(this.sceneRT);
    r.clear();
    r.render(scene, camera);
    const info = r.info.render;
    this.stats = { sceneCalls: info.calls, sceneTris: info.triangles, passes: 0 };

    // 2. bloom chain
    const L = this.mips;
    // prefilter into mip0.a
    const m0 = L[0];
    const bm = this.brightMat.uniforms;
    bm.tSrc.value = this.sceneRT.texture;
    bm.uTexel.value.set(1 / this.width, 1 / this.height);
    bm.uThreshold.value = this.bloomThreshold ?? 0.9;
    bm.uKnee.value = 0.22;
    this._pass(this.brightMat, m0.a);

    const bl = this.blurMat.uniforms;
    const dm = this.downMat.uniforms;
    for (let i = 0; i < this.levels; i++) {
      const m = L[i];
      // horizontal blur: a → tmp
      bl.tSrc.value = m.a.texture; bl.uDir.value.set(1 / m.w, 0);
      this._pass(this.blurMat, m.tmp);
      // vertical blur: tmp → blur
      bl.tSrc.value = m.tmp.texture; bl.uDir.value.set(0, 1 / m.h);
      this._pass(this.blurMat, m.blur);
      // downsample to next level's input
      if (m.next) {
        dm.tSrc.value = m.blur.texture;
        dm.uTexel.value.set(1 / m.w, 1 / m.h);
        this._pass(this.downMat, m.next);
        L[i + 1].a = m.next;
      }
    }

    // 3. composite → screen
    const cu = this.compMat.uniforms;
    cu.tScene.value = this.sceneRT.texture;
    cu.tB0.value = L[0].blur.texture;
    cu.tB1.value = (L[1] || L[0]).blur.texture;
    cu.tB2.value = (L[2] || L[0]).blur.texture;
    cu.tB3.value = (L[3] || L[0]).blur.texture;
    cu.tB4.value = (L[4] || L[0]).blur.texture;
    cu.uTime.value = time;
    this._pass(this.compMat, null);
    r.setRenderTarget(null);
  }

  dispose() {
    this._disposeTargets();
    for (const m of [this.brightMat, this.downMat, this.blurMat, this.compMat]) m.dispose();
    this.quad.geometry.dispose();
  }
}
