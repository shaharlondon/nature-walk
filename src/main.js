import * as THREE from 'three';
import S from '../tex/scene.json';
import S2 from '../tex/scene2.json';
import texA from '../build/a.webp';
import texB from '../build/b.webp';
import texC from '../build/c.webp';
import texA2 from '../build/a2.webp';
import texB2 from '../build/b2.webp';
import texC2 from '../build/c2.webp';

/* A walkable landscape made of ink drawings. It is printed, not lit: every ink is rendered to its own
   screen and the screens are multiplied on the paper. A fourth, darker screen carries the shadows. */
const PAPER = '#fcf9ee';
const INKS = ['#f5ecc2', '#437742', '#97acc8'];           // combination #135
const SHADE = '#587a72';                                  // what a shadow does to the ink under it
const F = 0.5 / Math.tan(Math.PI * 25 / 180), EYE = 1.6;
const L = 52, FAR0 = 15, FAR1 = 25.5;                     // planting tile; where the ink wears off
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let seed = 20261223;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const range = (a, b) => a + (b - a) * rnd(), pick = (a) => a[Math.floor(rnd() * a.length)], side = () => (rnd() < .5 ? -1 : 1);
const mod = (a, n) => ((a % n) + n) % n, mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ the land
/* Three landscapes follow each other without end: forest, lake, mushroom slope, forest...
   Walking on moves through them, and so does drifting sideways; their borders wander. */
const BAND = 38;
const GLSL_LAND = `
float phase(vec2 p){ return (-p.y+.2*p.x+7.*sin(p.x*.061+.8)+5.*sin(p.y*.083+p.x*.034))/${BAND.toFixed(1)}+.42; }
float zone(float f,float i){ float d=abs(mod(f-i-.5+1.5,3.)-1.5); return 1.-smoothstep(.34,.66,d); }
float height(vec2 p){
  float f=phase(p), a=zone(f,0.), b=zone(f,1.), c=zone(f,2.);
  float hills=1.5*sin(p.x*.13+.4)*cos(p.y*.05)+.7*sin(p.y*.17+p.x*.06);
  float slope=3.1*sin(p.x*.17-p.y*.04+1.)+.5*sin(p.y*.21);
  return a*hills+b*(-.9+.12*sin(p.x*.2)*sin(p.y*.17))+c*slope;
}`;
const phase = (x, z) => (-z + .2 * x + 7 * Math.sin(x * .061 + .8) + 5 * Math.sin(z * .083 + x * .034)) / BAND + .42;
const zone = (f, i) => 1 - smooth(.34, .66, Math.abs(mod(f - i - .5 + 1.5, 3) - 1.5));
const height = (x, z) => {
  const f = phase(x, z);
  return zone(f, 0) * (1.5 * Math.sin(x * .13 + .4) * Math.cos(z * .05) + .7 * Math.sin(z * .17 + x * .06))
    + zone(f, 1) * (-.9 + .12 * Math.sin(x * .2) * Math.sin(z * .17))
    + zone(f, 2) * (3.1 * Math.sin(x * .17 - z * .04 + 1) + .5 * Math.sin(z * .21));
};
// The land curves up a little away from the walker, so that what is far shows above what is near.
const GLSL_BEND = `uniform vec3 eye; vec3 bend(vec3 p){ vec2 d=p.xz-eye.xz; p.y+=min(dot(d,d),1200.)*.0019; return p; }`;
/* Wind: gusts run over the land; a thing leans with the square of its height and its twigs tremble.
   The same function moves the standing drawing and its shadow. */
const GLSL_WIND = `uniform float time;
float gust(vec2 p){ float a=dot(p,vec2(.83,.55));
  return .45+.55*sin(a*.16-time*.95)+.3*sin(a*.37-time*1.7+p.x*.11)+.12*sin(time*3.1+a); }
vec2 blow(vec2 l,vec2 foot,vec4 w){                       // w: lean, tremble, phase, height
  float k=clamp(l.y/w.w,0.,1.2), g=gust(foot);
  l.x+=g*w.x*k*k+w.y*(.4+.6*abs(g))*k*sin(time*2.6+w.z+l.x*1.9+l.y*1.3);
  l.y+=w.y*.5*k*sin(time*2.1+w.z*1.7+l.x*2.3);
  return l; }`;
const GLSL_INK = `uniform sampler2D map; uniform vec2 size;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float ink(vec2 uv,float wear){                             // r: ink, g: distance to the edge of the stroke
  vec2 t=texture(map,uv).rg, q=uv*size;
  float r=max(.02,.5*(length(dFdx(q))+length(dFdy(q)))), w=clamp(r*.6,.05,.5);
  float sd=(t.g*255.-128.)/8., n=vn(q/26.)*.7+vn(q/7.)*.3, T=mix(-14.,30.,wear), a=max(1.,r);
  return smoothstep(.5-w,.5+w,t.r)*smoothstep(T-a,T+a,sd+n*12.); }`;

// ------------------------------------------------------------------ planting
const upright = [[], [], [], [], [], []], flat = [[], [], [], [], [], []], air = [[], [], [], [], [], []];
const by = {};
const FRAGMENTS = ['t1', 't13', 't3', 't25', 't27', 't14', 't4', 'k0', 'k1'];
S.pieces.forEach((p) => { p.list = p.ink; if (!FRAGMENTS.includes(p.name)) (by[p.kind] ||= []).push(p); });
S2.pieces.forEach((p) => { p.list = p.ink + 3; (by[p.kind] ||= []).push(p); });

// how likely a thing is in [forest, lake, mushroom slope]
const WHERE = {
  tree: [1.2, .02, .3], bark: [1, 0, .3], leaf: [1.1, 0, .35], crown: [1.2, 0, .42], bush: [.9, .35, .6], tuft: [1, .7, .5],
  pine: [.3, .02, 1], pole: [.25, 0, 1], thicket: [.2, 0, 1], mound: [.05, 0, 1], limb: [.5, 0, .2],
  grass: [.3, 1, .22], field: [.3, 1, .25], scrub: [.35, 1, .3], water: [0, 1.25, 0],
  soil: [1, .5, .35], shade: [1.2, .06, .45], slope: [.35, .28, 1], blot: [.12, .03, 1], litter: [.35, .08, 1],
};
const LEAN = { tree: .24, pine: .3, pole: .22, thicket: .16, bark: .12, leaf: .5, crown: .55, bush: .16, tuft: .14, grass: .2, limb: .3, mound: 0 };
const SHIVER = { tree: .03, pine: .035, pole: .03, thicket: .02, bark: .02, leaf: .07, crown: .06, bush: .035, tuft: .02, grass: .025, limb: .04, mound: 0 };
const taken = [];
function spot(gap) {
  for (let i = 0; i < 50; i++) {
    const x = range(0, L), z = range(0, L);
    if (gap && taken.some(([a, b, g]) => Math.hypot(mod(x - a + L / 2, L) - L / 2, mod(z - b + L / 2, L) - L / 2) < Math.max(gap, g) * .5 + Math.min(gap, g) * .5)) continue;
    if (gap) taken.push([x, z, gap]);
    return [x, z];
  }
  return null;
}
// a piece on its feet: k = metres per print height
function stand(p, x, z, k, o = {}) {
  const [x0, y1, w, h] = p.f, flip = o.flip || side(), y0 = y1 - h;
  const t = { kind: p.kind, uv: p.uv, x, z, y: -.03 * k, w: w * k, h: h * k, left: flip > 0 ? (x0 - p.bx) * k : -(x0 + w - p.bx) * k, low: (y0 - p.base) * k,
    flip, r: rnd(), ph: rnd() * 6.28, tilt: range(-.4, .4), cast: 0, near: 1.5, ...o };
  t.lean = LEAN[p.kind] * Math.min(1.3, t.h / 6 + .25); t.shiver = SHIVER[p.kind]; upright[p.list].push(t); return t;
}
function plant(kind, n, gap, make) { for (let i = 0; i < n; i++) { const s = spot(gap); if (s) make(pick(by[kind]), s[0], s[1]); } }
const tall = (kind, n, gap, a, b, o) => plant(kind, n, gap, (p, x, z) => stand(p, x, z, range(a, b) / p.f[3], o));
// a trunk grows out of a dark patch of ground, which comes and goes with it
const root = (t) => { const p = pick(by.shade), w = range(1.8, 3.6); flat[p.list].push({ kind: t.kind, uv: p.uv, x: t.x, z: t.z, w, h: w * range(.45, .7), yaw: range(-.5, .5), flip: side(), r: t.r }); };
plant('tree', 130, 1.65, (p, x, z) => root(stand(p, x, z, range(6.5, 10.5) / p.f[3], { cast: 1 })));
plant('pine', 60, 1.8, (p, x, z) => root(stand(p, x, z, range(7.5, 11) / p.f[3], { cast: 1 })));
tall('pole', 46, 1.6, 7, 10, { cast: 0 });
tall('thicket', 34, 2.3, 6, 8.5, { y: -.5 });
tall('bark', 44, 1.4, 5.5, 8);
tall('bush', 70, .8, .5, 1.3, { cast: 1 });
// the great stump is three drawings in register: they are planted as one
for (let i = 0; i < 3; i++) { const s = spot(3.5); if (!s) continue; const flip = side(), r = rnd(), tilt = range(-.3, .3), k = range(5.5, 7.5);
  for (const p of by.mound) stand({ ...p, bx: -.45, base: -.06 }, s[0], s[1], k, { flip, r, tilt, y: -.3, cast: p.ink === 1 ? 1 : 0 });
  const b = by.branch[0]; stand({ ...b, kind: 'mound', bx: -.45, base: -.06 }, s[0], s[1], k, { flip, r, tilt, y: -.3, cast: 1 }); }
const row = (kind, n, a, b, o) => plant(kind, n, 0, (p, x, z) => { const w = range(a, b); stand({ ...p, bx: p.f[0] + p.f[2] / 2 }, x, z, w / p.f[2], { y: -.05, near: .9, ...o }); });
row('grass', 430, 1.3, 3.2); row('tuft', 170, .5, 1.2);
const cloud = (kind, n, a, b, lo, hi, cast) => plant(kind, n, 0, (p, x, z) => { const w = range(a, b), k = w / p.f[2];
  stand({ ...p, bx: p.f[0] + p.f[2] / 2, base: p.f[1] - p.f[3] / 2 }, x, z, k, { y: range(lo, hi), near: 4.5, cast: rnd() < cast ? 1 : 0, tilt: range(-.6, .6) }); });
cloud('leaf', 130, 4, 7, 4.6, 8, .16); cloud('crown', 230, 3.6, 7, 3.2, 8, .05);

function lay(kind, n, a, b, deep) { for (let i = 0; i < n; i++) { const p = pick(by[kind]), w = range(a, b);
  flat[p.list].push({ kind, uv: p.uv, x: range(0, L), z: range(0, L), w, h: w * p.f[3] / p.f[2] * deep, yaw: range(-.7, .7) + (rnd() < .5 ? Math.PI : 0), flip: side(), r: rnd() }); } }
lay('soil', 120, 7, 13, 1.9); lay('slope', 110, 6, 11, 1.8); lay('shade', 130, 3.5, 8, 1.8);
lay('field', 260, 2, 4.4, 1.3); lay('scrub', 130, 2.2, 4.6, 1.4); lay('water', 46, 13, 26, 2.4); lay('blot', 60, .7, 1.7, 1.5); lay('litter', 110, 1.3, 3, 1.6);

// sky strokes and hills hang on a far drum around the walker, each on its own
for (let i = 0; i < 150; i++) { const p = pick(by.sky), up = Math.pow(rnd(), 1.25), w = range(14, 36), R = 74;
  air[p.list].push({ uv: p.uv, a: rnd() * 6.283, R, y: 9 + up * 66, w, h: w * p.f[3] / p.f[2] * range(.8, 1.3), flip: side(), r: .15 + .5 * rnd(), drift: range(.0016, .0042), kind: 'sky' }); }
for (const [n, ink, R, a, b] of [[17, 2, 70, 30, 58], [15, 0, 58, 26, 50]]) for (let i = 0; i < n; i++) {
  const p = pick(by.hills.filter((q) => q.ink === ink)), w = range(a, b), h = w * p.f[3] / p.f[2] * range(.62, 1.15);
  air[p.list].push({ uv: p.uv, a: (i + range(-.38, .38)) / n * 6.283, R, y: range(-1.9, .5), w, h, flip: side(), r: .5 * rnd(), drift: 0, kind: 'hills' }); }

// ------------------------------------------------------------------ renderer
const canvas = document.querySelector('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.autoClear = false;
const camera = new THREE.PerspectiveCamera(62, 1, .08, 160); camera.rotation.order = 'YXZ';
const screens = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(4, 4, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: true, generateMipmaps: false }));
const sheets = screens.map(() => new THREE.Scene());      // yellow, green, blue, shadow
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const press = new THREE.Scene(), pressCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
press.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: { a: { value: screens[0].texture }, b: { value: screens[1].texture }, c: { value: screens[2].texture }, s: { value: screens[3].texture },
    paper: { value: rgb(PAPER) }, ia: { value: rgb(INKS[0]) }, ib: { value: rgb(INKS[1]) }, ic: { value: rgb(INKS[2]) }, sh: { value: rgb(SHADE) } },
  vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `varying vec2 v; uniform sampler2D a,b,c,s; uniform vec3 paper,ia,ib,ic,sh;
    void main(){ vec3 o=paper; o*=mix(vec3(1.),ia,texture(a,v).r); o*=mix(vec3(1.),ib,texture(b,v).r); o*=mix(vec3(1.),ic,texture(c,v).r);
      o*=mix(vec3(1.),sh,texture(s,v).r); gl_FragColor=vec4(o,1.); }` })));

async function texture(url) {
  const bmp = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = new THREE.Texture(bmp);
  t.format = THREE.RGFormat; t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}

// ------------------------------------------------------------------ meshes
const shared = { time: { value: 0 }, eye: { value: new THREE.Vector3() } };
const over = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const wipe = { ...over, blendSrc: THREE.ZeroFactor };     // takes the shadow off whatever stands in front of it
const NAMES = ['iA', 'iF', 'iUV', 'iC', 'iD'];
function inst(base, n) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
  for (const a of NAMES) g.setAttribute(a, new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0; return g;
}
const put = (sheet, g, order, mat) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial(mat)); m.frustumCulled = false; m.renderOrder = order; sheets[sheet].add(m); return m; };
const card = new THREE.PlaneGeometry(1, 1, 8, 12), carpet = new THREE.PlaneGeometry(1, 1, 14, 8), cast = new THREE.PlaneGeometry(1, 1, 6, 22), far = new THREE.PlaneGeometry(1, 1, 16, 1);
const FRAG = `${GLSL_INK} varying vec2 u; varying float wear; void main(){ float c=ink(u,wear); if(c<.004) discard; gl_FragColor=vec4(c,0.,0.,c); }`;
const ATTR = 'attribute vec4 iA,iF,iUV,iC,iD; varying vec2 u; varying float wear;';
const UV = 'u=iUV.xy+iUV.zw*vec2(iC.y>0.?uv.x:1.-uv.x,1.-uv.y); wear=iC.x;';
const SUN = new THREE.Vector2(.8, -.6);                   // the way shadows fall
const land = new THREE.PlaneGeometry(92, 92, 184, 184).rotateX(-Math.PI / 2);
const lands = [], G = { up: [], flat: [], air: [], cast: [] };
for (let i = 0; i < 4; i++) lands.push(put(i, land, 0, {    // only hides what is behind a rise
  uniforms: { ...shared, at: { value: new THREE.Vector2() } },
  vertexShader: `${GLSL_LAND}${GLSL_BEND} uniform vec2 at; void main(){ vec3 w=position; w.xz+=at; w.y=height(w.xz); gl_Position=projectionMatrix*viewMatrix*vec4(bend(w),1.); }`,
  fragmentShader: 'void main(){ gl_FragColor=vec4(0.); }' }));
function build(n, map) {
  const u = { ...shared, map: { value: map }, size: { value: new THREE.Vector2(map.image.width, map.image.height) }, sun: { value: SUN } }, s = n % 3;
  if (air[n].length) put(s, G.air[n] = inst(far, air[n].length), -1, { ...over, depthTest: false, uniforms: u, fragmentShader: FRAG,
    vertexShader: `${ATTR} uniform vec3 eye; void main(){ ${UV} float th=iA.w+(uv.x-.5)*iF.z/iA.x; float y=iA.y+uv.y*iF.w;
      gl_Position=projectionMatrix*viewMatrix*vec4(eye.x+sin(th)*iA.x,eye.y+y,eye.z+cos(th)*iA.x,1.); }` });
  if (flat[n].length) put(s, G.flat[n] = inst(carpet, flat[n].length), 1, { ...over, uniforms: u, fragmentShader: FRAG,
    vertexShader: `${GLSL_LAND}${GLSL_BEND}${ATTR} void main(){ ${UV} float c=cos(iA.w),k=sin(iA.w); vec2 l=(uv-.5)*iF.zw, p=iA.xz+vec2(c*l.x-k*l.y,k*l.x+c*l.y);
      gl_Position=projectionMatrix*viewMatrix*vec4(bend(vec3(p.x,height(p)+.015,p.y)),1.); gl_Position.z-=.0025*gl_Position.w; }` });
  if (!upright[n].length) return;
  const stood = `${GLSL_BEND}${GLSL_WIND}${ATTR} void main(){ ${UV} vec2 l=blow(iF.xy+uv*iF.zw,iA.xz,iD);
      vec3 p=iA.xyz+vec3(cos(iA.w)*l.x,l.y,-sin(iA.w)*l.x); p.y+=bend(vec3(iA.x,0.,iA.z)).y; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
  put(s, G.up[n] = inst(card, upright[n].length), 2, { ...over, uniforms: u, fragmentShader: FRAG, vertexShader: stood });
  if (s === 1) put(3, G.up[n], 3, { ...wipe, uniforms: u, fragmentShader: FRAG, vertexShader: stood });
  // the same drawing, blown by the same wind, laid out on the ground
  put(3, G.cast[n] = inst(cast, upright[n].length), 2, { ...over, uniforms: u, fragmentShader: FRAG,
    vertexShader: `${GLSL_LAND}${GLSL_BEND}${GLSL_WIND}${ATTR} uniform vec2 sun; void main(){ ${UV} vec2 l=blow(iF.xy+uv*iF.zw,iA.xz,iD);
      l.x+=(blow(iF.xy+uv*iF.zw,iA.xz,iD).x-(iF.x+uv.x*iF.z))*.7;
      vec2 p=iA.xz+vec2(-sun.y,sun.x)*l.x+sun*(l.y+iA.y)*.92;
      gl_Position=projectionMatrix*viewMatrix*vec4(bend(vec3(p.x,height(p)+.02,p.y)),1.); gl_Position.z-=.003*gl_Position.w; }` });
}

// ------------------------------------------------------------------ walking: the cursor is the wind in your back
const me = { x: 0, z: 0, yaw: 0, y: 0, v: 0, w: 0 };
const mouse = { x: 0, y: .34, on: false, down: false }, look = { x: 0, y: 0 }, keys = new Set();
const aim = (e) => { mouse.on = true; mouse.x = Math.max(-1, Math.min(1, e.clientX / innerWidth * 2 - 1)); mouse.y = Math.max(-1, Math.min(1, 1 - e.clientY / innerHeight * 2)); };
addEventListener('pointermove', aim);
canvas.addEventListener('pointerdown', (e) => { if (!e.button) { aim(e); mouse.down = true; } });
for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, () => { mouse.down = false; if (n === 'blur') keys.clear(); });
document.addEventListener('pointerleave', () => { if (!mouse.down) mouse.x = mouse.y = 0; });
let push = 0;
addEventListener('wheel', (e) => { e.preventDefault(); if (!e.ctrlKey) push = Math.max(-3, Math.min(3, push - e.deltaY * (e.deltaMode ? .1 : .006))); }, { passive: false });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey && /^(Arrow|Key[WASD])/.test(e.code)) { keys.add(e.code); e.preventDefault(); } });
addEventListener('keyup', (e) => keys.delete(e.code));
const key = (...c) => (c.some((k) => keys.has(k)) ? 1 : 0);

me.y = height(0, 0) + EYE;
function step(dt) {
  const to = (r) => 1 - Math.exp(-dt * r), b = mouse.y;
  let go = b > 0 ? 3 * smooth(.06, .85, b) : -1.5 * smooth(.15, .95, -b);
  if (mouse.down) go *= 1.8;
  if (calm && !mouse.on) go = 0;
  go += 2.6 * (key('ArrowUp', 'KeyW') - key('ArrowDown', 'KeyS')) + push; push *= Math.exp(-dt * 2);
  // the cursor gives the heading: held to the side one walks off that way, in a line; at the very edge one keeps turning
  look.x += (mouse.x - look.x) * to(1.5); look.y += (mouse.y - look.y) * to(2.5);
  const steer = -Math.sign(mouse.x) * .55 * smooth(.82, 1, Math.abs(mouse.x)) + .8 * (key('ArrowLeft', 'KeyA') - key('ArrowRight', 'KeyD'));
  me.v += (go - me.v) * to(2); me.w += (steer - me.w) * to(3); me.yaw += me.w * dt;
  const yaw = me.yaw - look.x * 1.05;
  me.x -= Math.sin(yaw) * me.v * dt; me.z -= Math.cos(yaw) * me.v * dt;
  me.y += (height(me.x, me.z) + EYE - me.y) * to(5);
  camera.position.set(me.x, me.y, me.z); camera.rotation.set(.03 + look.y * .09, yaw, (look.x - mouse.x) * .02);
}

// ------------------------------------------------------------------ order, place and wear of every piece
const seenAt = new Map();
const chance = (kind, x, z) => { const f = phase(x, z), w = WHERE[kind]; return w[0] * zone(f, 0) + w[1] * zone(f, 1) + w[2] * zone(f, 2); };
// the planting tile repeats, but in every tile other things come up
const place = (o, cx, cz) => {
  const tx = Math.floor((cx - o.x + L / 2) / L), tz = Math.floor((cz - o.z + L / 2) / L), x = o.x + tx * L, z = o.z + tz * L;
  const h = Math.sin(tx * 127.1 + tz * 311.7 + o.r * 74.7) * 43758.5453;
  return (h - Math.floor(h)) < .8 * chance(o.kind, x, z) ? [x, z] : null;
};
const flush = (g, n) => { g.instanceCount = n; for (const k of NAMES) g.attributes[k].needsUpdate = true; };
function arrange() {
  const cx = me.x, cz = me.z, fx = -Math.sin(camera.rotation.y), fz = -Math.cos(camera.rotation.y);
  const f = phase(cx + fx * 7, cz + fz * 7), airy = Math.min(1, zone(f, 1) + .28 * zone(f, 2));
  for (let i = 0; i < 6; i++) {
    const seen = [], shade = [];
    for (const o of upright[i]) {
      const at = place(o, cx, cz); if (!at) continue;
      const [x, z] = at, dx = cx - x, dz = cz - z, d = Math.hypot(dx, dz), wear = smooth(FAR0, FAR1, d);
      if (wear > .99) continue;
      const ahead = -(dx * fx + dz * fz);
      if (o.cast && ahead > -11) shade.push([o, x, z, wear]);
      if (ahead < -o.w) continue;
      const w = 1 - (1 - wear) * smooth(o.near * .35, o.near, d); if (w > .99) continue;
      seen.push([d, o, x, z, Math.atan2(dx, dz) + o.tilt, w]);
    }
    if (G.up[i]) {
      seen.sort((a, b) => b[0] - a[0]);
      const write = (g, n, o, x, y, z, yaw, wear) => { const A = g.attributes, j = n * 4;
        A.iA.array.set([x, y, z, yaw], j); A.iF.array.set([o.left, o.low, o.w, o.h], j); A.iUV.array.set(o.uv, j); A.iC.array.set([wear, o.flip, 0, 0], j);
        A.iD.array.set(calm ? [0, 0, 0, o.h] : [o.lean, o.shiver, o.ph, o.h], j); };
      seen.forEach(([, o, x, z, yaw, wear], n) => write(G.up[i], n, o, x, height(x, z) + o.y, z, yaw, wear)); flush(G.up[i], seen.length);
      shade.forEach(([o, x, z, wear], n) => write(G.cast[i], n, o, x, Math.max(0, o.y), z, 0, wear)); flush(G.cast[i], shade.length);
    }
    if (G.flat[i]) { let n = 0; const A = G.flat[i].attributes;
      for (const o of flat[i]) { const at = place(o, cx, cz); if (!at) continue;
        const d = Math.max(0, Math.hypot(at[0] - cx, at[1] - cz) - o.w * .3), wear = smooth(FAR0 + 1, FAR1 - 1, d); if (wear > .99) continue;
        const j = n++ * 4; A.iA.array.set([at[0], 0, at[1], o.yaw], j); A.iF.array.set([0, 0, o.w, o.h], j); A.iUV.array.set(o.uv, j); A.iC.array.set([wear, o.flip, 0, 0], j); }
      flush(G.flat[i], n); }
    if (G.air[i]) { let n = 0; const A = G.air[i].attributes;
      for (const o of air[i]) { const wear = 1 - smooth(o.r * .7, o.r * .7 + .45, airy); if (wear > .99) continue;
        const j = n++ * 4; A.iA.array.set([o.R, o.y, 0, o.a + (calm ? 0 : shared.time.value * o.drift)], j); A.iF.array.set([0, 0, o.w, o.h], j); A.iUV.array.set(o.uv, j); A.iC.array.set([wear, o.flip, 0, 0], j); }
      flush(G.air[i], n); }
  }
  for (const m of lands) m.material.uniforms.at.value.set(Math.round(cx * 2) / 2, Math.round(cz * 2) / 2);
}

// ------------------------------------------------------------------ frame
let ratio = Math.min(1.6, devicePixelRatio), pace = 1 / 60, since = 0, last = 0;
function resize() {
  renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false);
  screens.forEach((s) => s.setSize(Math.round(innerWidth * ratio), Math.round(innerHeight * ratio)));
  camera.aspect = innerWidth / Math.max(1, innerHeight); camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
function draw() {
  shared.eye.value.copy(camera.position); arrange(); renderer.setClearColor(0, 0);
  screens.forEach((s, i) => { renderer.setRenderTarget(s); renderer.clear(); renderer.render(sheets[i], camera); });
  renderer.setRenderTarget(null); renderer.render(press, pressCam);
}
function frame(t) {
  const raw = (t - last) / 1000; last = t; shared.time.value += Math.min(.12, raw);
  // a slower machine gets a coarser screen rather than a jerky walk
  if (raw < .1) { pace += (raw - pace) * .05; since += raw; }
  if (since > 1.5 && pace > .024 && ratio > .9) { ratio = Math.max(.9, ratio * .8); since = 0; resize(); }
  step(Math.min(.12, raw)); draw(); requestAnimationFrame(frame);
}
const maps = await Promise.all([texA, texB, texC, texA2, texB2, texC2].map(texture));
maps.forEach((m, i) => build(i, m)); resize(); step(0); document.body.classList.add('ready');
window.forest = { me, mouse, step, draw, renderer, shared, phase, height };
requestAnimationFrame((t) => { last = t; frame(t); });
