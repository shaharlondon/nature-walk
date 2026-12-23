import * as THREE from 'three';
import S from 'tex/scene.json';
import S2 from 'tex/scene2.json';
import texA from 'inks/a.webp';
import texB from 'inks/b.webp';
import texC from 'inks/c.webp';
import texA2 from 'inks/a2.webp';
import texB2 from 'inks/b2.webp';
import texC2 from 'inks/c2.webp';
import texGround from 'inks/ground.webp';
import VECTORS from 'vectors';

/* A walkable landscape made of ink drawings. It is printed, not lit: every ink is rendered to its own
   screen and the screens are multiplied on the paper. A fourth, darker screen carries the shadows. */
const BRUSH = INK_VERSION;                                // set by build.sh: the version in black, white and grey
const BW = BW_VERSION;                                    // the ink version again, but only black ink on transparent, edges smoothed
if (BW) document.documentElement.classList.add('bw');
const PAPER = BRUSH ? '#fbfaf8' : '#fcf9ee';
const INKS = BRUSH ? ['#c4c3c0', '#151515', '#b4b3b0'] : ['#f5ecc2', '#437742', '#97acc8'];           // combination #135
const SHADE = BRUSH ? '#6b6a69' : '#587a72';                                  // what a shadow does to the ink under it
const GROUND = '#85837f';                                 // ink version: the ground is a surface of its own, the sky stays paper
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
const BAND = 38, ROLL = BW ? '1.45' : '1.';               // black version: higher hills, so that they shade each other
const LANDS = BW ? 4 : 3, HALF = (LANDS / 2).toFixed(1);     // the black version has a fourth: the night, between the mushroom slope and the forest
const GLSL_LAND = `
float phase(vec2 p){ return (-p.y+.2*p.x+7.*sin(p.x*.061+.8)+5.*sin(p.y*.083+p.x*.034))/${BAND.toFixed(1)}+.42; }
float zone(float f,float i){ float d=abs(mod(f-i-.5+${HALF},${LANDS}.)-${HALF}); return 1.-smoothstep(.34,.66,d); }
float pool(vec2 p){ float d=abs(mod(phase(p)-1.5+${HALF},${LANDS}.)-${HALF});                      // ink version: open water, above 0 inside
  return .18-d+.07*sin(p.x*.19+1.)+.045*sin(p.x*.43+p.y*.31)+.02*sin(p.x*1.3-p.y*.9); }
float rough(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec4 h=fract(sin(vec4(0,1,57,58)+dot(i,vec2(1,57)))*4375.85);
  return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y)-.5; }
float shore(vec2 p,float d){ return pool(p)+.06*rough(p*vec2(.7,4.))+.03*rough(p*vec2(2.,17.))-.6*smoothstep(26.,40.,d); }
float height(vec2 p){
  float f=phase(p), a=zone(f,0.), b=zone(f,1.), c=zone(f,2.);
  float hills=1.5*sin(p.x*.13+.4)*cos(p.y*.05)+.7*sin(p.y*.17+p.x*.06);
  float slope=3.1*sin(p.x*.17-p.y*.04+1.)+.5*sin(p.y*.21);
  return ${ROLL}*a*hills+b*(-.9+.12*sin(p.x*.2)*sin(p.y*.17))+${ROLL}*c*slope${BW ? '+zone(f,3.)*(1.5*sin(p.x*.11+p.y*.05+2.)+.5*sin(p.y*.19-p.x*.07))' : ''};
}`;
const phase = (x, z) => (-z + .2 * x + 7 * Math.sin(x * .061 + .8) + 5 * Math.sin(z * .083 + x * .034)) / BAND + .42;
const zone = (f, i) => 1 - smooth(.34, .66, Math.abs(mod(f - i - .5 + LANDS / 2, LANDS) - LANDS / 2));
const pool = (x, z) => .18 - Math.abs(mod(phase(x, z) - 1.5 + LANDS / 2, LANDS) - LANDS / 2) + .07 * Math.sin(x * .19 + 1) + .045 * Math.sin(x * .43 + z * .31) + .02 * Math.sin(x * 1.3 - z * .9);
const height = (x, z) => {
  const f = phase(x, z);
  return ROLL * zone(f, 0) * (1.5 * Math.sin(x * .13 + .4) * Math.cos(z * .05) + .7 * Math.sin(z * .17 + x * .06))
    + zone(f, 1) * (-.9 + .12 * Math.sin(x * .2) * Math.sin(z * .17))
    + ROLL * zone(f, 2) * (3.1 * Math.sin(x * .17 - z * .04 + 1) + .5 * Math.sin(z * .21))
    + (BW ? zone(f, 3) * (1.5 * Math.sin(x * .11 + z * .05 + 2) + .5 * Math.sin(z * .19 - x * .07)) : 0);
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

/* The ink version: a grey in the drawing is paper showing between the hairs of a dry brush. The hairs run along
   k.x; masses (k.y) get dry rims; with distance an ink goes dry instead of melting away. */
const GLSL_BRUSH = GLSL_INK.slice(0, GLSL_INK.indexOf('float ink(')) + `varying vec2 k;
float ink(vec2 uv,float wear){
  vec2 t=texture(map,uv).rg, q=uv*size; float r=max(.02,.5*(length(dFdx(q))+length(dFdy(q)))); if(t.r<.02) return 0.; float sd=(t.g*255.-128.)/8.;
  vec2 d=vec2(cos(k.x),sin(k.x)); float s=dot(q,d), c=dot(q,vec2(-d.y,d.x))+3.*vn(q/60.);
  float hair=smoothstep(.2,.8,vn(vec2(s/70.,c/1.6))*.6+vn(vec2(s/150.+9.,c/4.1))*.4), lay=vn(vec2(s/95.+3.,c/13.));
  float far=smoothstep(.9,2.6,r), w=${BW ? 'clamp(r*.6,.03,.45)' : 'clamp(r*.35,.03,.13)'}, v=t.r;
  v*=1.-${BW ? 'step(3.5,k.y)' : 'k.y'}*(1.-smoothstep(1.,13.,sd))*smoothstep(.5,.62,hair)*(1.-far*.6);
  float ragged=smoothstep(mix(.14,.86,hair)-w,mix(.14,.86,hair)+w,v), a=mix(ragged,v,far)*smoothstep(.02,.12,v);
  float edge=wear*1.3-.13; return a*smoothstep(edge-.06,edge+.06,lay*.62+hair*.38+clamp(sd/90.,0.,.12)); }`;
const HAND = { tree: 1.53, pine: 1.53, pole: 1.53, bark: 1.45, thicket: 1.5, mound: 1.45, bush: -1.1, tuft: 1.4, grass: 1.4, leaf: 0, crown: -1, soil: -.15, shade: -.1, slope: .35, field: 1.4, scrub: 0, water: 0, blot: .1, litter: -.5, sky: 0, hills: -.6 };
const MASS = new Set(['leaf', 'crown', 'soil', 'shade', 'slope', 'mound', 'hills']);
const hand = (o, i) => [HAND[o.kind] ?? 0, BW ? i % 3 + (MASS.has(o.kind) ? 4 : 0) : MASS.has(o.kind) ? 1 : 0];

// ------------------------------------------------------------------ planting
const upright = [[], [], [], [], [], []], flat = [[], [], [], [], [], []], air = [[], [], [], [], [], []];
const by = {};
const FRAGMENTS = ['t1', 't13', 't3', 't25', 't27', 't14', 't4', 'k0', 'k1', ...(BW ? ['t18', 't26'] : [])];       // drawings with loose parts, which would hang in the air
S.pieces.forEach((p) => { p.list = p.ink; if (!FRAGMENTS.includes(p.name)) (by[p.kind] ||= []).push(p); });
S2.pieces.forEach((p) => { p.list = p.ink + 3; (by[p.kind] ||= []).push(p); });
if (BW) { by.thicket = by.thicket.slice(1, 4); by.pole = [0, 2, 3].map((i) => by.pole[i]); }      // those that have a trunk of their own

// how likely a thing is in [forest, lake, mushroom slope]
const WHERE = {
  tree: [1.2, .02, .3], bark: [1, 0, .3], leaf: [1.1, 0, .35], crown: [1.2, 0, .42], bush: [.9, .35, .6], tuft: [1, .7, .5],
  pine: [.3, .02, 1], pole: [.25, 0, 1], thicket: [.2, 0, 1], mound: [.05, 0, 1], limb: [.5, 0, .2],
  grass: [.3, 1, .22], field: [.3, 1, .25], scrub: [.35, 1, .3], water: [0, 1.25, 0],
  soil: [1, .5, .35], shade: [1.2, .06, .45], slope: [.35, .28, 1], blot: [.12, .03, 1], litter: [.35, .08, 1],
};
const NIGHT = { tree: .16, pine: .1, pole: .12, thicket: .05, bush: .2 };       // bare trunks, white against the dark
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
cloud('leaf', 130, 4, 7, 4.6, 8, .16); cloud('crown', BRUSH ? 105 : 230, 3.6, 7, BRUSH ? 5.6 : 3.2, BRUSH ? 9.5 : 8, .05);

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
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: BW, powerPreference: 'high-performance' });
renderer.autoClear = false;
const camera = new THREE.PerspectiveCamera(62, 1, .08, 160); camera.rotation.order = 'YXZ';
const screens = (BW ? [0] : BRUSH ? [0, 1, 2, 3, 4] : [0, 1, 2, 3]).map(() => new THREE.WebGLRenderTarget(4, 4, { samples: BW ? 4 : 0, format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: true, generateMipmaps: false }));
const sheets = screens.map(() => new THREE.Scene());      // yellow, green, blue, shadow
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const tex = (i) => (screens[i] || screens[0]).texture;
/* Night: the sky and the ground are black, what is drawn on them is white. What stands keeps its own black, and only the light on it
   shows. It is a clean cut, from one frame to the next. */
const night = { value: 0 }, crisp = { value: 1 };
const press = new THREE.Scene(), pressCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
press.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: { night, crisp, a: { value: tex(0) }, b: { value: tex(1) }, c: { value: tex(2) }, s: { value: tex(3) }, g: { value: tex(4) }, ig: { value: rgb(GROUND) }, on: { value: BRUSH ? 1 : 0 },
    paper: { value: rgb(PAPER) }, ia: { value: rgb(INKS[0]) }, ib: { value: rgb(INKS[1]) }, ic: { value: rgb(INKS[2]) }, sh: { value: rgb(SHADE) } },
  vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `${BW ? `uniform float night, crisp;
    /* the sheet is drawn on a coarser grid than the screen's; read through a curve and hardened, its edges are as clean as on the fine one */
    float ink(sampler2D m,vec2 v){ vec2 S=vec2(textureSize(m,0)), p=v*S-.5, i=floor(p), f=p-i, A=f*(-.5+f*(1.-.5*f)), B=1.+f*f*(-2.5+1.5*f), C=f*(.5+f*(2.-1.5*f)), D=f*f*(-.5+.5*f), E=B+C;
      vec2 x=(i-.5)/S, y=(i+.5+C/E)/S, z=(i+2.5)/S; float k=texture(m,vec2(y.x,x.y)).r*E.x*A.y+texture(m,vec2(x.x,y.y)).r*A.x*E.y+texture(m,y).r*E.x*E.y+texture(m,vec2(z.x,y.y)).r*D.x*E.y+texture(m,vec2(y.x,z.y)).r*E.x*D.y;
      return clamp((k/(E.x*A.y+A.x*E.y+E.x*E.y+D.x*E.y+E.x*D.y)-.5)*crisp+.5,0.,1.); }` : ''} varying vec2 v; uniform sampler2D a,b,c,s,g; uniform vec3 paper,ia,ib,ic,sh,ig; uniform float on;
    void main(){ ${BW ? 'float k=ink(a,v); gl_FragColor=vec4(0.,0.,0.,mix(k,1.-k,night)); return;' : ''} vec3 o=paper; o*=mix(vec3(1.),ig,texture(g,v).r*on*(1.-texture(b,v).r)); o*=mix(vec3(1.),ia,texture(a,v).r); o*=mix(vec3(1.),ib,texture(b,v).r); o*=mix(vec3(1.),ic,texture(c,v).r);
      o*=mix(vec3(1.),sh,texture(s,v).r); gl_FragColor=vec4(o,1.); }` })));

async function texture(url) {
  const bmp = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = new THREE.Texture(bmp);
  t.format = THREE.RGFormat; t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}

/* The black version holds no pictures. Every drawing is kept as the outlines of its strokes (src/vectors.js, made once from the scans
   by vectors.py) and is drawn here, when the page opens: closed curves are filled, and the distance to the nearest outline is written
   beside them, which is what lets a stroke swell, thin out and stay sharp. */
function plate({ w, h, d }) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'), seg = []; c.fillStyle = '#fff'; c.beginPath();
  for (const line of d.split('z')) { if (!line) continue;
    const v = line.match(/-?\d+/g).map(Number), n = v.length / 2, X = [], Y = []; let x = 0, y = 0;
    for (let i = 0; i < n; i++) { x += v[2 * i]; y += v[2 * i + 1]; X.push(x / 4); Y.push(y / 4); }
    let px = (X[n - 1] + X[0]) / 2, py = (Y[n - 1] + Y[0]) / 2; c.moveTo(px, py);
    for (let i = 0; i < n; i++) { const k = (i + 1) % n, qx = (X[i] + X[k]) / 2, qy = (Y[i] + Y[k]) / 2; c.quadraticCurveTo(X[i], Y[i], qx, qy);
      const m = Math.hypot(qx - 2 * X[i] + px, qy - 2 * Y[i] + py) > 1 ? 3 : 1; let ax = px, ay = py;
      for (let s = 1; s <= m; s++) { const t = s / m, u = 1 - t, bx = u * u * px + 2 * u * t * X[i] + t * t * qx, by = u * u * py + 2 * u * t * Y[i] + t * t * qy; seg.push(ax, ay, bx, by); ax = bx; ay = by; }
      px = qx; py = qy; } }
  c.fill('evenodd');
  const fill = new THREE.CanvasTexture(cv); fill.colorSpace = THREE.NoColorSpace; fill.flipY = false; fill.generateMipmaps = false; fill.minFilter = THREE.NearestFilter; fill.magFilter = THREE.NearestFilter;
  const opt = { format: THREE.RGFormat, type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false, colorSpace: THREE.NoColorSpace };
  const near = new THREE.WebGLRenderTarget(w, h, { ...opt, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const out = new THREE.WebGLRenderTarget(w, h, { ...opt, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 });
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]);
  g.setAttribute('s', new THREE.InstancedBufferAttribute(new Float32Array(seg), 4)); g.instanceCount = seg.length / 4;
  const edge = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...most, depthTest: false, uniforms: { wh: { value: new THREE.Vector2(w, h) } },
    vertexShader: 'attribute vec4 s; uniform vec2 wh; varying vec2 p; varying vec4 q; void main(){ vec2 d=s.zw-s.xy; float l=length(d); d=l>1e-4?d/l:vec2(1.,0.); p=(position.x<0.?s.xy:s.zw)+(d*position.x+vec2(-d.y,d.x)*position.y)*16.; q=s; gl_Position=vec4(p/wh*2.-1.,0.,1.); }',
    fragmentShader: 'varying vec2 p; varying vec4 q; void main(){ vec2 d=q.zw-q.xy, o=p-q.xy; float r=length(o-d*clamp(dot(o,d)/max(1e-6,dot(d,d)),0.,1.)); gl_FragColor=vec4(max(0.,1.-r/16.)); }' })); edge.frustumCulled = false;
  const both = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, blending: THREE.NoBlending, uniforms: { f: { value: fill }, n: { value: near.texture } }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: 'uniform sampler2D f,n; void main(){ ivec2 i=ivec2(gl_FragCoord.xy); float a=texelFetch(f,i,0).a, r=(1.-texelFetch(n,i,0).r)*16., sd=a>.99?r:a<.01?-r:clamp(a-.5,-.5,.5); gl_FragColor=vec4(a,(128.+sd*8.)/255.,0.,1.); }' }));
  const S = new THREE.Scene(), clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(); renderer.setClearColor(0, 0);
  S.add(edge); renderer.setRenderTarget(near); renderer.clear(); renderer.render(S, pressCam); S.remove(edge); S.add(both); renderer.setRenderTarget(out); renderer.render(S, pressCam); renderer.setRenderTarget(null); renderer.setClearColor(clear, alpha);
  for (const o of [fill, near, g, edge.material, both.geometry, both.material]) o.dispose(); cv.width = cv.height = 1;
  out.texture.image = { width: w, height: h }; return out.texture;
}

// ------------------------------------------------------------------ meshes
const shared = { px: { value: 1 }, time: { value: 0 }, eye: { value: new THREE.Vector3() } };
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
const FRAG = `${BRUSH ? GLSL_BRUSH : GLSL_INK} varying vec2 u; varying float wear; void main(){ float c=ink(u,wear); if(c<.004) discard; gl_FragColor=vec4(c,0.,0.,c); }`;
const SHORED = `${GLSL_LAND}${FRAG.replace('void main(){', 'varying vec2 g; varying float wet; uniform vec3 eye; void main(){').replace('if(c<', 'float p=shore(g,distance(g,eye.xz))*wet, e=max(fwidth(p),1e-4); c*=smoothstep(-e,e,p); if(c<')}`;
const ATTR = 'attribute vec4 iA,iF,iUV,iC,iD; varying vec2 u; varying float wear;' + (BRUSH ? ' varying vec2 k;' : '');
const UV = 'u=iUV.xy+iUV.zw*vec2(iC.y>0.?uv.x:1.-uv.x,1.-uv.y); wear=iC.x;' + (BRUSH ? ' k=iC.zw;' : '');
const SUN = new THREE.Vector2(.8, -.6);                   // the way shadows fall
const land = new THREE.PlaneGeometry(92, 92, 184, 184).rotateX(-Math.PI / 2);
/* Black version: half-metre cells near the walker, metre cells further off, none out of sight. Where the two meet, the vertex in the
   middle of a long edge lies on that edge (`seam`), so that no gap opens. */
function fineLand() {
  const N = 184, V = N + 1, near = (x, z) => x >= 0 && z >= 0 && x < N && z < N && Math.hypot(x + 1 - N / 2, z + 1 - N / 2) < 28, pos = [], seam = new Float32Array(V * V * 2), idx = [];
  for (let z = 0; z <= N; z++) for (let x = 0; x <= N; x++) pos.push((x - N / 2) / 2, 0, (z - N / 2) / 2);
  const at = (x, z) => z * V + x, quad = (x, z, k) => idx.push(at(x, z), at(x, z + k), at(x + k, z), at(x + k, z), at(x, z + k), at(x + k, z + k));
  for (let z = 0; z < N; z += 2) for (let x = 0; x < N; x += 2) {
    if (Math.hypot(x + 1 - N / 2, z + 1 - N / 2) > 94) continue;
    if (!near(x, z)) { quad(x, z, 2); continue; }
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) quad(x + a, z + b, 1);
    if (!near(x - 2, z)) seam[at(x, z + 1) * 2 + 1] = .5; if (!near(x + 2, z)) seam[at(x + 2, z + 1) * 2 + 1] = .5;
    if (!near(x, z - 2)) seam[at(x + 1, z) * 2] = .5; if (!near(x, z + 2)) seam[at(x + 1, z + 2) * 2] = .5; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('seam', new THREE.BufferAttribute(seam, 2)); g.setIndex(idx); return g;
}
/* Fields of small instances (blades, strokes on the water, water plants) are laid all round the walker, but only those in front are
   handed to the graphics card. The choice is renewed when the look turns by a few degrees. */
const fields = [];
function field(g, cells, size, far) { // cells: list of tuples; size(cell): width and depth of its cell in metres
  const list = cells.map((c) => { const [w, d] = size(c), x = (c[0] + .5) * w, z = (c[1] + .5) * d; return [c, x, z, Math.hypot(x, z), Math.hypot(w, d)]; }).filter((c) => c[3] < far(c[0]) + c[4]);
  const n = cells[0].length, a = new THREE.InstancedBufferAttribute(new Float32Array(list.length * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('cell', a); g.instanceCount = 0; fields.push({ g, a, n, list, seen: null, wide: 0 });
}
function inFront() {
  const yaw = camera.rotation.y, wide = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) + .3;
  for (const f of fields) {
    if (f.seen !== null && Math.abs(Math.atan2(Math.sin(yaw - f.seen), Math.cos(yaw - f.seen))) < .16 && f.wide === wide) continue;
    f.seen = yaw; f.wide = wide; const fx = -Math.sin(yaw), fz = -Math.cos(yaw), edge = Math.cos(Math.min(3.1, wide)), to = f.a.array; let k = 0;
    // a step back of 2.5 m, so that what stands beside the walker or leans into the picture is there too
    for (const [c, x, z] of f.list) { const X = x + fx * 2.5, Z = z + fz * 2.5; if (X * fx + Z * fz < edge * Math.hypot(X, Z)) continue; for (let i = 0; i < f.n; i++) to[k++] = c[i]; }
    f.g.instanceCount = k / f.n; f.a.clearUpdateRanges(); f.a.addUpdateRange(0, k); f.a.needsUpdate = true;
  }
}

/* The black version: one picture, in black ink on nothing. What it does it learned from Shahar's own prints:
   1 the stroke      no ruled hatching. A tone is made of single strokes that begin, swell and run out. On things they are the strokes
                     of the drawing itself: they swell in the shade and thin out in the light, until only paper is left.
   2 mass, broken    solid black, broken strokes and bare paper, each in large areas. A mass is closed where it is
     mass, paper     dark and falls apart into strokes towards the light; it has no outline.
   3 direction       the sky is a few level dashes, the floor lies, the plants stand, and a shadow runs away from the sun: solid at
                     the foot of the thing that throws it, loose at its end. Hills shade themselves with the same strokes.
   How black a thing is still comes from the ink it had in the print, never from its subject. */
const LONG = 2;                                           // length of a shadow for a height of 1
const GLSL_STROKE = `uniform float px;
float h21(vec2 p){ p=fract(p*vec2(.1234,.4562)); p+=dot(p,p+45.32); return fract(p.x*p.y*7.); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float lane(vec2 p,float e,float r,float tone,float big){  // strokes of one size: p.x runs along them
  p/=e; p.y+=1.1*vn(vec2(p.x/11.,p.y/7.)+e)+.12*vn(p*vec2(1.3,.3)); float id=floor(p.y), h=h21(vec2(id,e*17.+3.)), x=p.x/(9.+13.*h)+h*31., seg=floor(x), f=x-seg, k=h21(vec2(id*3.+seg,seg-id*7.)+e*5.);
  float body=pow(max(0.,f/.22),.7); body=min(1.,body)*pow(max(0.,1.-f),.55);              // a full head and a thin tail
  float w=step(k,.25+tone*1.5)*body*(.12+tone*(.62+.5*k))*big; return clamp((w-abs(p.y-id-.5))*e/r+.5,0.,1.)*smoothstep(0.,.05,w); }
float strokes(vec2 p,float tone,float P){                 // tone 0..1; the strokes keep their size on the page by growing in and out of each other
  float r=max(1e-6,length(vec2(dFdx(p.y),dFdy(p.y)))*mix(1.35,1.,step(1.95,px))), l=log2(r/mix(1.35,1.,step(1.95,px))*P*px), f=fract(l), e=exp2(floor(l));
  return max(lane(p,e,r,tone,min(1.,1.5*(1.-f))),lane(p,e*2.,r,tone,min(1.,1.5*f))); }`;
const GLSL_FLOOR = `uniform vec2 sun;
vec2 lie(vec2 p){ return vec2(p.x,p.y+1.2*height(p)+.9*sin(p.x*.21)); }
vec2 fall(vec2 p){ return vec2(dot(p,sun),dot(p,vec2(-sun.y,sun.x))+.25*sin(dot(p,sun)*.5)); }
float shaded(vec2 p){ float h=height(p), m=-9.; for(int i=1;i<14;i++){ float t=.35*float(i)+.09*float(i*i); m=max(m,height(p-sun*t)-h-t/${LONG.toFixed(1)}); } return m; }`;
// the drawing itself, with its strokes made thicker or thinner by `grow` (in texels of the drawing) and drying out with wear
const GLSL_DRAWN = `uniform sampler2D map; uniform vec2 size; uniform vec3 eye; varying vec2 u; varying float wear; varying vec2 k;
float texel(){ vec2 q=u*size; return max(.02,.5*(length(dFdx(q))+length(dFdy(q)))); }
vec2 soft(vec2 q){ q-=.5; vec2 i=floor(q), f=q-i, f2=f*f, f3=f2*f, a=(1.-3.*f+3.*f2-f3)/6., b=(4.-6.*f2+3.*f3)/6., c=(1.+3.*f+3.*f2-3.*f3)/6., d=f3/6.;      // seen from close by: a curve through the texels, not their grid
  vec2 g=a+b, h=c+d, m=(i-.5+b/g)/size, n=(i+1.5+d/h)/size; return g.y*(g.x*textureLod(map,m,0.).rg+h.x*textureLod(map,vec2(n.x,m.y),0.).rg)+h.y*(g.x*textureLod(map,vec2(m.x,n.y),0.).rg+h.x*textureLod(map,n,0.).rg); }
float drawn(float grow,float r){ vec2 q=u*size, t=r<1.?soft(q):texture(map,u).rg; float sd=(t.g*255.-128.)/8.; grow-=wear*(17.+14.*vn(q/9.)); grow+=(vn(q/21.)-.5)*1.8;
  float a=clamp((sd+grow)/max(.3,r)+.5,0.,1.), b=smoothstep(.3,.6,t.r+grow*.035); return mix(a,b,smoothstep(2.5,5.,r)); }`;
const most = { ...over, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
/* How the land falls around the walker (slope x, slope z, height, darkness), drawn into a small map so that every stroke on a hill
   can ask for the slope at its own middle: strokes start at the ridge and run down the side. */
/* A hill is built of two planes, as in Shahar's mountain: a winding spine comes down from the top; on the side of the sun long
   strokes open out from the summit and crumble to paper, the other side is one mass with a few nicks of paper in it. The spine is
   turned a little from the sun, so that it comes down towards the walker. The mushroom slope is a pale body in her print: even its
   far side stays open. */
const GLSL_PLANES = `float dim_(vec2 p,vec2 g,float h){ float a=-dot(g,vec2(.97,.24))/max(.02,length(g))+.7*(vn(p*.42+3.)-.5)+.16*(vn(p*1.6)-.5), top=smoothstep(-.3,2.6,h), pale=zone(phase(p),2.);
  float lit=mix(.03,.32,top*top)+.2*(vn(p*vec2(.7,.9))-.5), dark=mix(.88,.68,smoothstep(.1,1.,-a))+.1*(vn(p*.8)-.5), thrown=.8*smoothstep(-.1,1.1,shaded(p)+.5*(vn(p*vec2(.35,.6))-.5));
  dark=mix(dark,.2+.44*smoothstep(.48,.78,vn(p*vec2(.32,.5)+7.)),pale); thrown*=1.-.65*pale; float o=max(mix(dark,max(.02,lit),step(0.,a)),thrown); return ${BW ? 'mix(o,.16+.5*smoothstep(.35,.75,vn(p*vec2(.3,.45)+31.)),zone(phase(p),3.))' : 'o'}; }`;
const FIELD = 92, STRIPS = 12, reliefs = [0, 1].map(() => new THREE.WebGLRenderTarget(368, 368, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }));
// two maps: the land is drawn from one, while the other is made for the next stretch of the walk, a strip in every frame
const reliefScene = new THREE.Scene(), reliefAt = { value: new THREE.Vector2(1e9, 0) }, relief = { value: reliefs[0].texture }, nextAt = { value: new THREE.Vector2() };
let strip = -1;
function renewRelief(x, z) {
  const now = Math.max(Math.abs(x - reliefAt.value.x), Math.abs(z - reliefAt.value.y)) > 4; // far off: all of it at once
  if (now || (strip < 0 && (x !== reliefAt.value.x || z !== reliefAt.value.y))) { nextAt.value.set(x, z); strip = 0; }
  if (strip < 0) return;
  const back = reliefs[0].texture === relief.value ? reliefs[1] : reliefs[0], H = back.height, a = now ? 0 : Math.round(H * strip / STRIPS), b = now ? H : Math.round(H * (strip + 1) / STRIPS);
  back.scissorTest = true; back.scissor.set(0, a, back.width, b - a); renderer.setRenderTarget(back); renderer.render(reliefScene, pressCam);
  if (now || ++strip === STRIPS) { relief.value = back.texture; reliefAt.value.copy(nextAt.value); strip = -1; }
}
const GLSL_DOWN = `uniform sampler2D relief; uniform vec2 at;
vec4 land(vec2 p){ return texture(relief,(p-at)/${FIELD.toFixed(1)}+.5); }
vec2 downs(vec2 p,float e,float big,float r){             // bundles of strokes laid along the slope at their middle, one full and two thin beside it
  vec4 here=land(p); vec2 i=floor(p/e), c=vec2(0.), side=length(here.xy)>.1?vec2(-here.y,here.x)/length(here.xy):vec2(0.);                          // x: black strokes, y: white strokes cut out of the black
  for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 j=i+vec2(x,y); float h=h21(j+e*7.), k=h21(j.yx*1.7+e*3.+5.); vec2 m=(j+.5+.7*(vec2(h,k)-.5))*e, o=(p-m)/e; if(dot(o,o)>3.2||abs(dot(o,side))>1.15) continue;
    vec4 l=land(m); float g=length(l.xy), t=l.w, white=step(.5,t), full=white>.5?mix(.5,.1,smoothstep(.5,.8,t)):t*1.5; if(g<.16+.16*h||k>.25+1.5*full||(white>.5&&h<.35)) continue;
    vec2 d=l.xy/g; float s=dot(o,d), a=dot(o,vec2(-d.y,d.x))+.16*sin(s*1.7+h*6.)+.05*s*s*(h-.5), n=clamp(floor(a*3.2+.5),-1.,1.), z=h21(j+n*13.+e);
    s=(s+n*(z-.5)*.7)/(n==0.?1.6:1.15); if(abs(s)>=1.) continue;
    float w=(n==0.?.045+.26*full:.02+.1*full)*(.6+.8*z)*pow(max(0.,1.-abs(s)),.7)*min(1.,(1.-s)*1.3)*big, v=clamp((w-abs(a-n/3.2))*e/r+.5,0.,1.)*smoothstep(0.,.03,w);
    c=max(c,v*vec2(1.-white,white)); }
  return c; }`;
function bakeRelief() {
  reliefScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, uniforms: { ...shared, at: nextAt, sun: { value: SUN } },
    vertexShader: 'varying vec2 v; void main(){ v=position.xy*.5; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `${GLSL_LAND}${GLSL_STROKE}${GLSL_FLOOR}${GLSL_PLANES} uniform vec2 at; varying vec2 v; void main(){ vec2 p=at+v*${FIELD.toFixed(1)}, e=vec2(.25,0.); vec2 g=vec2(height(p-e)-height(p+e),height(p-e.yx)-height(p+e.yx))*2.;
      float h=height(p); gl_FragColor=vec4(g,h,dim_(p,g,h)); }` })));
}
/* Water: the two long bands of strokes from Shahar's lake, laid flat on it. Nothing here makes up a line; the page only decides where a
   band lies, how it bends, and where its ink swells until the strokes close into a mass, as the shade of the forest does.
   Between the bands is bare paper. They lie still: coming closer only brings them closer. */
const GLSL_LINE = `vec2 tx(sampler2D m,vec2 q,vec2 S){ return textureLod(m,q/S,0.).rg; }
float curve(sampler2D M,vec2 q,vec2 S){ q-=.5; vec2 i=floor(q), f=q-i, f2=f*f, f3=f2*f, a=(1.-3.*f+3.*f2-f3)/6., b=(4.-6.*f2+3.*f3)/6., c=(1.+3.*f+3.*f2-3.*f3)/6., d=f3/6., g=a+b, h=c+d, m=i-.5+b/g, n=i+1.5+d/h;
  return g.y*(g.x*tx(M,m,S).g+h.x*tx(M,vec2(n.x,m.y),S).g)+h.y*(g.x*tx(M,vec2(m.x,n.y),S).g+h.x*tx(M,n,S).g); }
float line(sampler2D M,vec2 t,vec2 S,vec2 X,vec2 Y,float grow){      // a drawn line, sharp at its own edge from any side
  float big=max(length(X),length(Y)); vec2 v=big<1.?vec2(0.,curve(M,t,S)):textureGrad(M,t/S,X/S,Y/S).rg; float sd=(v.y*255.-128.)/8.;
  vec2 g=vec2(tx(M,t+vec2(2.,0.),S).g-tx(M,t-vec2(2.,0.),S).g,tx(M,t+vec2(0.,2.),S).g-tx(M,t-vec2(0.,2.),S).g); g=length(g)>.01?normalize(g):vec2(0.,1.); float r=max(.02,length(vec2(dot(g,X),dot(g,Y))));
  return mix(clamp((sd+grow)/max(.3,r)+.5,0.,1.),smoothstep(.3,.6,v.x+grow*.035),smoothstep(2.5,6.,r)); }`;
const GLSL_WATER = `uniform sampler2D water; const vec2 WS=vec2(4096.,1152.), WK=vec2(4096./17.,600./5.3);
vec2 bed(vec2 p){ return vec2(p.x,p.y+.9*sin(p.x*.17+1.)+.35*sin(p.x*.41+p.y*.1)); }
vec4 band(vec2 q){                                        // where on her sheet this place of the lake is; z: 0 outside a band, w: turned over or not
  float row=floor(q.y/5.2), h=h21(vec2(row,3.)), x=q.x/17.2+h*7., n=floor(x), f=h21(vec2(n,row+9.)), two=step(.5,fract((row+n)*.5));
  vec2 t=vec2((x-n)*17.2*WK.x,(q.y-row*5.2)*WK.y); float in_=step(t.x,4090.)*step(2.,t.y)*step(t.y,(two>.5?530.:584.)-2.), fx=f>.5?-1.:1.; if(fx<0.) t.x=4090.-t.x; t.y+=two*600.; return vec4(t,in_,fx); }`;
const GLSL_BANDS = `float rings(vec2 p,float s,float dist){                   // s: metres to the shore
  vec2 q=bed(p), X=dFdx(q), Y=dFdy(q); vec4 b=band(q); if(b.z<.5) return 0.; vec2 k=WK*vec2(b.w,1.);
  return line(water,b.xy,WS,X*k,Y*k,.6+8.*smoothstep(.5,.72,vn(q*vec2(.2,.62)+3.))-7.*smoothstep(1.3,0.,s)-9.*smoothstep(30.,43.,dist)+(vn(b.xy/21.)-.5)*1.6); }`;
/* Between and around the bands: single strokes of the brush, from Shahar's horse print. Each lands thin and lifts heavy, none touches
   the next, and all turn together: along the water, and round a band where they come near one. */
const brush = { value: null };
function current() {
  const NX = 76, NZ = 224, EX = .92, EZ = .3, pos = [], idx = [];
  for (let i = 0; i <= 6; i++) { pos.push(i / 6 - .5, -.5, 0, i / 6 - .5, .5, 0); if (i < 6) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const c = []; for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) c.push([x - NX / 2, z - NZ / 2]);
  field(g, c, () => [EX, EZ], () => 35);
  put(0, g, .5, { ...most, depthTest: true, uniforms: { ...shared, water: lake, strokes_: brush },
    vertexShader: `${GLSL_LAND}${GLSL_BEND}${GLSL_STROKE.slice(0, GLSL_STROKE.indexOf('float lane('))}${GLSL_WATER} attribute vec2 cell; varying vec2 t; varying float thin;
      float near_(vec2 p,float l){ vec4 b=band(bed(p)); return b.z*textureLod(water,b.xy/WS,l).r; }
      vec2 flow(vec2 p){ vec2 e=vec2(.3,0.), d=vec2(1.,-.153*cos(p.x*.17+1.)-.143*cos(p.x*.41+p.y*.1)); d.y+=.5*(vn(p*vec2(.16,.3)+40.)-.5);
        vec2 G=vec2(near_(p+e,6.)-near_(p-e,6.),near_(p+e.yx,6.)-near_(p-e.yx,6.)); vec2 a=vec2(-G.y,G.x); if(a.x<0.) a=-a; return normalize(normalize(d)+min(2.5,9.*length(a))*a/max(length(a),1e-4)*vec2(1.,.8)); }
      void main(){ gl_Position=vec4(2.,2.,2.,1.); t=vec2(0.); thin=0.; vec2 E=vec2(${EX},${EZ}), j=floor(eye.xz/E)+cell, h=vec2(h21(j+3.),h21(j.yx*1.3+11.)); vec2 p=(j+vec2(.5*mod(j.y,2.),0.)+.5+.55*(h-.5))*E, to=p-eye.xz; float d=length(to); if(d>35.) return;
        vec4 clip=viewMatrix*vec4(p.x,eye.y-1.6,p.y,1.); if(clip.z>1.5) return;      // behind the walker
        float s=pool(p)*38.; if(s<.25) return; float in_=near_(p,5.); if(in_>.09) return;
        float close=smoothstep(.0,.07,near_(p,7.)), open=vn(p*vec2(.13,.36)+60.)*.7+vn(p*vec2(.4,1.1)+8.)*.3, full=max(.62*close,.95*smoothstep(.49,.63,open)); float k=h21(j*1.7+5.); if(k>full) return;
        float L=(.62+.75*h21(j+21.))*mix(.75,1.15,full)*smoothstep(35.,22.,d); if(L<.05) return; vec2 a=flow(p), b=flow(p+a*.45*L); float x=position.x*L;
        vec2 dir=normalize(a+(b-a)*position.x*2.), q=p+a*x+(b-a)*x*x/max(.9*L,.01)*sign(x); q+=vec2(-dir.y,dir.x)*position.y*L*.25*vec2(.75,1.25);
        float pick=floor(pow(h21(j.yx+33.),1.25)*58.); t=(vec2(mod(pick,4.),floor(pick/4.))+vec2(position.x+.5,.5+position.y*.96))*vec2(512.,128.); thin=1.-full;
        gl_Position=projectionMatrix*viewMatrix*vec4(bend(vec3(q.x,height(q),q.y)),1.); gl_Position.z-=.002*gl_Position.w; }`,
    fragmentShader: `${GLSL_LINE} uniform sampler2D strokes_; varying vec2 t; varying float thin; void main(){ float c=line(strokes_,t,vec2(2048.),dFdx(t),dFdy(t),-6.*thin); if(c<.01) discard; gl_FragColor=vec4(c); }` });
}
/* The floor of the forest, as in her line drawing: closed black tongues of shade with soft outlines, bare paper between them,
   and short blades growing out of their edges. */
const GLSL_TONGUES = `float tongue(vec2 p){ vec2 q=vec2(dot(p,vec2(.96,-.28)),dot(p,vec2(.28,.96))); q.y+=.35*sin(q.x*.5); return vn(q*vec2(.17,.62))*.66+vn(q*vec2(.42,1.35)+9.)*.34-.57; }`;
function inkLand() {
  bakeRelief();
  // Two layers, one over the other: the strokes of the rain slope, and all the rest. In one program together they take five times as long.
  const layer = (rest) => new THREE.ShaderMaterial({ transparent: true, depthWrite: !rest, ...(rest ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : { blending: THREE.NoBlending }), uniforms: { ...shared, night, at: reliefAt, relief, water: lake, sun: { value: SUN } },
    vertexShader: `${GLSL_LAND}${GLSL_BEND}${GLSL_FLOOR} invariant gl_Position; uniform vec2 at; attribute vec2 seam; varying vec3 g; varying vec2 lit; void main(){ vec3 w=position; w.xz+=at; vec2 o=w.xz-eye.xz; w.xz=eye.xz+o*min(1.,44./max(.01,length(o)));
      w.y=seam.x+seam.y>0.?.5*(height(w.xz-seam)+height(w.xz+seam)):height(w.xz); g=w;
      vec2 e=vec2(.2,0.); vec3 n=normalize(vec3(height(w.xz-e)-height(w.xz+e),.4,height(w.xz-e.yx)-height(w.xz+e.yx)));
      lit=vec2(dot(n,normalize(vec3(-sun.x,1./${LONG.toFixed(1)},-sun.y))),shaded(w.xz)); gl_Position=projectionMatrix*viewMatrix*vec4(bend(w),1.); }`,
    fragmentShader: `${GLSL_LAND}${GLSL_STROKE}${GLSL_FLOOR}${GLSL_DOWN}${GLSL_LINE}${GLSL_WATER}${GLSL_BANDS}${GLSL_TONGUES} uniform float night; uniform vec3 eye; varying vec3 g; varying vec2 lit; void main(){ float d=distance(g.xz,eye.xz);
      ${rest ? '' : 'if(night>.5){ gl_FragColor=vec4(strokes(lie(g.xz),(.24-.17*smoothstep(.12,.4,length(land(g.xz).xy)))*smoothstep(.42,.7,vn(g.xz*vec2(.16,.42)+12.)),9.)); return; }'}      // at night: black ground with a few fine lines
      float s=pool(g.xz)+.02*rough(g.xz*vec2(.7,1.1))-.6*smoothstep(30.,43.,d), patchy=smoothstep(.3,.75,vn(g.xz*vec2(.11,.23))*.7+vn(g.xz*vec2(.4,.9))*.3);
      float t=mix(-.12,.2,patchy)+.22*smoothstep(.4,.0,lit.x)+.2*smoothstep(16.,40.,d);
      float slope_=zone(phase(g.xz),2.), wood=zone(phase(g.xz),0.), keep=1.;
      float dim=.66*smoothstep(-.1,1.3,lit.y+.5*(vn(g.xz*vec2(.35,.6))-.5)), c=0.;
      float steep=smoothstep(.16,.34,length(land(g.xz).xy)+.12*(vn(g.xz*1.3)-.5));      // level ground lies, hillsides fall
      steep*=mix(1.,smoothstep(10.,17.,d),1.-slope_);      // close by, the forest floor is tongues of shade; further off its hills are hills
      ${rest ? '' : `if(steep<1.&&slope_>0.) c=max(strokes(lie(g.xz),max(0.,t)*(1.-steep)*slope_,9.)*step(.01,t),strokes(fall(g.xz),dim*(1.-steep)*slope_,11.)*step(.02,dim*(1.-steep)));
      gl_FragColor=vec4(c); }`}
${!rest ? '' : `      if(steep>0.){ // a hillside: black strokes in the light; in the shade they close into a mass, and white strokes are cut into it
        float r=max(.0014*d/px,mix(.85,.5,step(1.95,px))*min(length(dFdx(g.xz)),length(dFdy(g.xz)))+.0001), l=log2(max(.6,d)*.05), f=fract(l), e=exp2(floor(l)), T=land(g.xz).w*steep-.5+.16*(vn(g.xz*vec2(3.,3.)/max(.3,d*.08))-.5);
        vec2 k=max(downs(g.xz,e,min(1.,1.5*(1.-f)),r),downs(g.xz,e*2.,min(1.,1.5*f),r)); c=max(max(c,k.x),clamp(T/max(fwidth(T),1e-4)+.5,0.,1.))*(1.-k.y); keep=1.-k.y;
        // the ridge against the sky: one heavy stroke, full at the top and running out on the way down
        vec4 m=land(g.xz); vec2 o=g.xz-eye.xz; vec3 v=vec3(o.x,g.y+min(dot(o,o),1200.)*.0019-eye.y,o.y); float nv=-dot(normalize(vec3(m.x-.0038*o.x,1.,m.y-.0038*o.y)),normalize(v));
        float w=px*4.5*smoothstep(.3,2.6,m.z)*(.55+.9*vn(vec2(dot(g.xz,vec2(1.,.6))*.9,3.)))*smoothstep(5.,9.,d); c=max(c,clamp(w-nv/max(fwidth(nv),1e-5)+.5,0.,1.)*step(.05,w)); }
      if(wood>0.){ float m=tongue(g.xz)+.3*(land(g.xz).w-.3)-.5*(1.-wood)-.8*steep; c=max(c,clamp(m/max(fwidth(m),1e-5)+.5,0.,1.)); }
      float wet=clamp(s/max(fwidth(s),1e-5)+.5,0.,1.); c*=1.-wet; keep*=1.-wet; if(wet>0.) c=max(c,wet*rings(g.xz,pool(g.xz)*38.,d)*step(d,43.)); gl_FragColor=vec4(vec3(c),1.-keep*(1.-c)); }`}` });
  const G = fineLand();
  for (const rest of [false, true]) { const mesh = new THREE.Mesh(G, layer(rest)); mesh.frustumCulled = false; mesh.renderOrder = rest ? .05 : 0; sheets[0].add(mesh); if (rest) dayOnly.push(mesh); }
}
function inkBuild(n, map) {
  const u = { ...shared, map: { value: map }, size: { value: new THREE.Vector2(map.image.width, map.image.height) }, sun: { value: SUN }, night }, s = n % 3;
  const INK = ['-3.6', '1.', '-1.6'][s];                   // palest, darkest, middle ink of the print: how full its strokes are
  if (air[n].length) put(0, G.air[n] = inst(far, air[n].length), .1, { ...most, depthTest: true, uniforms: u,
    vertexShader: `${ATTR} uniform vec3 eye; void main(){ ${UV} float th=iA.w+(uv.x-.5)*iF.z/iA.x; float y=iA.y+uv.y*iF.w;
      gl_Position=projectionMatrix*viewMatrix*vec4(eye.x+sin(th)*iA.x,eye.y+y,eye.z+cos(th)*iA.x,1.); gl_Position.z=gl_Position.w*.99999; }`,
    fragmentShader: `${GLSL_STROKE}${GLSL_DRAWN} void main(){ float c=drawn(k.y>3.5?${['-1.', '4.', '1.4'][s]}:${INK},texel()); if(c<.01) discard; gl_FragColor=vec4(c); }` });      // far hills are printed fuller
  if (flat[n].length) put(0, G.flat[n] = inst(carpet, flat[n].length), 1, { ...most, uniforms: u,
    vertexShader: `${GLSL_LAND}${GLSL_BEND}${ATTR} varying vec3 g; varying vec2 e; void main(){ ${UV} e=uv; float c=cos(iA.w),k=sin(iA.w); vec2 l=(uv-.5)*iF.zw, p=iA.xz+vec2(c*l.x-k*l.y,k*l.x+c*l.y); g=vec3(p,iA.y);
      gl_Position=projectionMatrix*viewMatrix*vec4(bend(vec3(p.x,height(p)+.015,p.y)),1.); gl_Position.z-=.0025*gl_Position.w; }`,
    fragmentShader: `${GLSL_LAND}${GLSL_STROKE}${GLSL_DRAWN} varying vec3 g; varying vec2 e; void main(){ vec2 m=min(e,1.-e); float rim=smoothstep(.2,.02,min(m.x,m.y)+.16*(vn(g.xy*1.7)-.5));      // no drawing ends in a straight cut
      float c=drawn(${INK}-24.*rim-step(0.,g.z)*2.2-2.4*zone(phase(g.xy),2.),texel()), s=shore(g.xy,distance(g.xy,eye.xz))*g.z; float pale=zone(phase(g.xy),2.);
      c*=clamp(s/max(fwidth(s),1e-5)+.5,0.,1.)*mix(1.,strokes(vec2(g.x,g.y+.5*sin(g.x*.4)),.34,9.),step(.5,pale));      // on the pale slope the drawn ground is opened by paper, down the hill
      if(c<.01) discard; gl_FragColor=vec4(c); }` });
  if (!upright[n].length) return;
  // shadows: the same drawing, blown by the same wind, laid on the floor away from the sun; closed at the foot, loose at the end
  put(0, G.cast[n] = inst(cast, upright[n].length), 2, { ...most, uniforms: u,
    vertexShader: `${GLSL_LAND}${GLSL_BEND}${GLSL_WIND}${ATTR} uniform vec2 sun; varying vec3 g; void main(){ ${UV} vec2 l=blow(iF.xy+uv*iF.zw,iA.xz,iD);
      vec2 p=iA.xz+vec2(-sun.y,sun.x)*l.x+sun*(l.y+iA.y)*${LONG.toFixed(1)}; g=vec3(p,l.y+iA.y);
      gl_Position=projectionMatrix*viewMatrix*vec4(bend(vec3(p.x,height(p)+.02,p.y)),1.); gl_Position.z-=.003*gl_Position.w; }`,
    fragmentShader: `${GLSL_LAND}${GLSL_STROKE}${GLSL_DRAWN}${GLSL_FLOOR} varying vec3 g; void main(){ float c=drawn(1.5,texel()); if(c<.01) discard; float s=shore(g.xy,distance(g.xy,eye.xz));
      float hill=step(.5,zone(phase(g.xy),2.)+(vn(g.xy*1.3)-.5)*.7); c=mix(drawn(mix(3.5,-5.,smoothstep(.6,5.5,g.z)),texel()),c,hill); gl_FragColor=vec4(c*mix(1.,strokes(fall(g.xy),mix(mix(.95,.22,smoothstep(.1,3.4,g.z)),mix(.85,.12,smoothstep(.05,1.5,g.z)),hill),9.),hill)*step(s,0.)); }` });
  // what stands: the strokes of the drawing, full on the far side of the sun, thin or gone on the near side. A pale mass keeps the paper
  // between its strokes and so hides what is behind it; the dark ink goes on last, as in the print
  put(0, G.up[n] = inst(card, upright[n].length), s === 1 ? 4 : 3, { side: THREE.DoubleSide, transparent: true, blending: THREE.NoBlending, depthWrite: s === 1, alphaToCoverage: true, uniforms: u,
    vertexShader: `${GLSL_LAND}${GLSL_BEND}${GLSL_WIND}${GLSL_FLOOR}${ATTR} varying vec2 q; varying vec3 L; varying vec2 b; void main(){ ${UV} vec2 l=blow(iF.xy+uv*iF.zw,iA.xz,iD);
      vec3 p=iA.xyz+vec3(cos(iA.w)*l.x,l.y,-sin(iA.w)*l.x); p.y+=bend(vec3(iA.x,0.,iA.z)).y; q=uv*2.-1.; vec3 s=normalize(vec3(-sun.x,1./${LONG.toFixed(1)},-sun.y));
      L=vec3(dot(s.xz,vec2(cos(iA.w),-sin(iA.w))),s.y,dot(s.xz,vec2(sin(iA.w),cos(iA.w)))); b=vec2(iC.y,smoothstep(-.1,.15,shaded(iA.xz)-l.y));
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `${GLSL_STROKE}${GLSL_DRAWN} uniform float night; varying vec2 q; varying vec3 L; varying vec2 b; void main(){ float r=texel(), body=step(3.5,k.y); vec2 z=u*size, o=vec2(3.*max(1.,r))/size;
      vec3 n=vec3(q*.9*body,0.); n.z=sqrt(max(.04,1.-dot(n.xy,n.xy))); float lit=body*clamp(dot(normalize(n),L)*.8+.2,0.,1.);
      vec2 gr=vec2(texture(map,u-vec2(o.x,0.)).g-texture(map,u+vec2(o.x,0.)).g,texture(map,u+vec2(0.,o.y)).g-texture(map,u-vec2(0.,o.y)).g); gr.x*=sign(b.x);
      float side_=(1.-body)*smoothstep(.1,.9,dot(gr/max(.02,length(gr)),normalize(L.xy))*smoothstep(.0,.1,length(gr)));       // the sunny edge of a stem
      float bark=smoothstep(.45,.62,vn(vec2(z.x/3.5,z.y/38.))*.6+vn(vec2(z.x/9.,z.y/14.))*.4);
      vec2 hd=vec2(cos(k.x),sin(k.x)); float cut_=smoothstep(.5,.66,vn(vec2(dot(z,hd)/46.,dot(z,vec2(-hd.y,hd.x))/6.5))*.7+vn(z/60.)*.3);
      float grow=${INK}+(mix(1.5,-5.,lit)-mix(5.,17.,lit)*cut_)*body-side_*(.25+bark)*${s === 1 ? '13.' : '9.'}*(1.-b.y)+${s === 1 ? '0.' : '1.8*(1.-body)+2.*b.y'};
      if(night>.5){ // the trunk stays black; the paper left between its strokes, on the lit side, is all that shows of it. Far off the light closes
        float dry=wear*(17.+14.*vn(z/9.)), k_=drawn(grow+dry+26.*wear,r), all_=max(drawn(grow,r),body>.5?step(.5,textureLod(map,u,5.).r)*step(wear,.3):drawn(${INK},r)); if(all_<.02) discard; k_=min(k_,all_); gl_FragColor=vec4(1.-smoothstep(.3,.7,k_/all_),0.,0.,all_); return; }
      float c=drawn(grow,r), back=body>.5?step(.5,textureLod(map,u,5.).r)*step(wear,.3):drawn(${INK},r);
      if(max(c,back)<.02) discard; back=max(back,c); gl_FragColor=vec4(c/back,0.,0.,back); }` });
}
/* Short blades in rows, each a single comma of ink, as on her lake and forest sheets. They are shapes, not pictures; they stand on the
   floor, lean in the wind, and keep their size on the page: far off there are fewer and larger ones. */
const dayOnly = [];
function blades() {
  const N = 108, LV = 5, B = 5, pos = [], idx = [];
  for (let b = 0; b < B; b++) for (let i = 0; i <= 5; i++) { for (const e of [-1, 1]) pos.push(e, i / 5, b); if (i < 5) { const k = b * 12 + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const c = []; for (let l = 0; l < LV; l++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) c.push([x - N / 2, y - N / 2, .11 * 2 ** l]);
  field(g, c, (k) => [k[2], k[2]], (k) => Math.min(34, 52 * k[2]));
  dayOnly.push(put(0, g, 5, { ...most, depthTest: true, uniforms: { ...shared, calm: { value: calm ? 0 : 1 } },
    vertexShader: `${GLSL_LAND}${GLSL_BEND}${GLSL_STROKE.slice(0, GLSL_STROKE.indexOf('float lane('))}${GLSL_TONGUES}${GLSL_WIND} uniform float calm; attribute vec3 cell; void main(){ float e=cell.z; vec2 j=floor(eye.xz/e)+cell.xy, h=vec2(h21(j+e*31.),h21(j.yx*1.3+e*17.+5.)), p=(j+h)*e;
      vec2 to=p-eye.xz; float d=length(to), o=log2(max(d,2.)/(26.*e)), big=min(1.,1.7*(1.-abs(o))); gl_Position=vec4(2.,2.,2.,1.); if(big<=.02||d>34.||d<.5) return;
      float f=phase(p), wood=zone(f,0.), lake=zone(f,1.), slope_=zone(f,2.), s=pool(p); if(s>-.012) return;
      float m=tongue(p), patch_=vn(p*vec2(.21,.5)+20.)*.7+vn(p*vec2(.7,1.6))*.3;
      float edge=smoothstep(-.06,-.01,m)*(1.-smoothstep(.0,.03,m)), full=max(wood*max(.8*edge,.6*smoothstep(.62,.72,patch_)),lake*max(smoothstep(-.06,-.02,s)*(.35+.65*smoothstep(.3,.6,patch_)),.8*smoothstep(.56,.68,patch_)))*(1.-.75*slope_);
      if(h21(j*1.7+3.)>full) return;
      float b=position.z, r=h21(j+b*7.3), v=position.y, L=(.05+.021*d)*(.4+.75*r)*big*smoothstep(34.,24.,d); vec2 dir=to/d, right=vec2(-dir.y,dir.x);
      float bow=(vn(p*.35)-.5)*1.5+(r-.5)*.5+calm*.22*gust(p), x=(b-2.+(r-.5)*.6)*L*.5+bow*L*v*v;
      float w=L*.062*(.6+.8*r)*pow(max(0.,sin(3.1416*min(1.,v*.86+.12))),.8); x+=position.x*w; vec2 q=p+right*x;
      gl_Position=projectionMatrix*viewMatrix*vec4(bend(vec3(q.x,height(q)+v*L,q.y)),1.); gl_Position.z-=.002*gl_Position.w; }`,
    fragmentShader: 'void main(){ gl_FragColor=vec4(1.); }' }));
}
/* The short dashes between the pines of the mushroom slope: rain, not part of any tree. One curtain far behind everything that
   stands; it falls along its own slant, each file of dashes at its own pace, and comes and goes with the slope, dash by dash. */
const depth = { value: 0 }, lake = { value: null };
function rain() {
  const g = new THREE.CylinderGeometry(60, 60, 60, 96, 1, true);
  put(0, g, .1, { ...most, depthTest: true, uniforms: { ...shared, depth, fall_: { value: calm ? 0 : 1 } },
    vertexShader: 'uniform vec3 eye; varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*viewMatrix*vec4(eye+position,1.); gl_Position.z=gl_Position.w*.99999; }',
    fragmentShader: `${GLSL_STROKE} uniform float depth,time,fall_; varying vec3 v; void main(){ float a=atan(v.x,v.z), up=v.y/60.; if(depth<=0.||up<-.3||up>.95) discard; const float LEAN=.3; vec2 q=vec2((a-up*tan(LEAN))/6.2831853*300.,up/.033); float c=0.;
      float px_=fwidth(up); for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){ float col=floor(q.x)+float(x), id=mod(col,300.), go=.5*mod(col,2.)+time*fall_*(4.4+2.*h21(vec2(id,71.))); vec2 i=vec2(col,floor(q.y+go)+float(y)), j=vec2(id,mod(i.y,4096.)); float h=h21(j+2.), k=h21(j.yx*1.3+11.);
        vec2 m=vec2(i.x+.5+.85*(h-.5),i.y+.5-go+.75*(k-.5)), o=(q-m)*vec2(.0209,.033); o.x+=o.y*tan(LEAN); if(dot(o,o)>.0004) continue;      // too far to be touched by this dash
        float A=m.x/300.*6.2831853+m.y*.033*tan(LEAN); vec2 C=vec2(cos(A),sin(A));
        float open=vn(C*2.6+vec2(m.y*.07,5.))*.7+vn(C*8.+vec2(m.y*.19,1.))*.3;                 // bare paper between the denser places
        float there=depth*1.35-1.5*smoothstep(.5,.72,open)-.5*fract(h*7.3)-smoothstep(5.,22.,m.y+13.*vn(C*3.+9.)-6.); if(there<=0.) continue;
        float lean=LEAN+.2*(fract(k*9.1)-.5), g=min(1.,2.2*there); vec2 d=vec2(sin(lean),cos(lean)); float s=dot(o,d), t=dot(o,vec2(d.y,-d.x)), L=(.0045+.0085*k*k+.002*fract(h*5.))*g;
        t=abs(t+9.*(h-.5)*s*s); float w=(.0011+.0013*fract(k*3.7))*g, e=length(vec2(t,max(0.,abs(s)-L)))-w*(1.-.3*clamp(s/L,-1.,1.)); c=max(c,clamp(.5-e/px_,0.,1.)); }
      if(c<.01) discard; gl_FragColor=vec4(c); }`, side: THREE.DoubleSide });
}
/* The night sky, from Shahar's painting: her four planets, round stars of uneven size, fine dots in slanting rows, and falling stars.
   Each falls along an arc and draws after it one of the trails of fire from the painting, which bends with its path. */
const heaven = { value: null }, weeds = { value: null };
function nightSky() {
  const g = new THREE.SphereGeometry(60, 48, 24);
  const m = put(0, g, .1, { ...most, depthTest: true, uniforms: { ...shared, heaven, fly_: { value: calm ? 0 : 1 } },
    vertexShader: 'uniform vec3 eye; varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*viewMatrix*vec4(eye+position,1.); gl_Position.z=gl_Position.w*.99999; }',
    fragmentShader: `${GLSL_STROKE}${GLSL_LINE} uniform sampler2D heaven; uniform float time,fly_; varying vec3 v;
      const vec4 RECT[4]=vec4[4](vec4(1430.,8.,552.,608.),vec4(1430.,640.,355.,360.),vec4(1800.,640.,232.,248.),vec4(1430.,1020.,329.,340.));
      const vec4 BODY[8]=vec4[8](vec4(-.8,.5,.25,0.),vec4(.62,.52,.14,1.),vec4(1.12,.36,.085,2.),vec4(-1.35,.27,.11,3.),vec4(1.95,.45,.21,0.),vec4(-2.1,.5,.13,1.),vec4(2.7,.26,.08,3.),vec4(-1.72,.3,.08,2.));
      float turn(float a){ return mod(a+3.14159265,6.2831853)-3.14159265; }
      void main(){ vec3 d=normalize(v); if(d.y<-.25) discard;
        float a=atan(d.x,-d.z), el=asin(d.y), ce=cos(el), c=0., free=1.; vec3 dx=dFdx(d), dy=dFdy(d); float f2=max(1e-4,dot(d.xz,d.xz)); vec2 Ax=vec2((-d.z*dx.x+d.x*dx.z)/f2,dx.y/ce), Ay=vec2((-d.z*dy.x+d.x*dy.z)/f2,dy.y/ce); float px_=max(1e-5,length(vec2(Ax.y,Ay.y)));
        for(int i=0;i<8;i++){ vec4 b=BODY[i], r=RECT[int(b.w)]; float w=abs(b.z), hgt=w*r.w/r.z; vec2 o=vec2(turn(a-b.x)*cos(b.y),b.y-el); if(abs(o.x)>w*.5||abs(o.y)>hgt*.5) continue;
          vec2 k=r.zw/vec2(b.z,hgt), t=r.xy+r.zw*.5+o*k; k*=vec2(cos(b.y),-1.); c=max(c,line(heaven,t,vec2(2048.,1536.),Ax*k,Ay*k,0.)); if(length(o/vec2(w,hgt))<.54) free=0.; }
        if(free>.5) for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){
          vec2 q=vec2(a*60./6.2831853,el/.1), i=floor(q)+vec2(x,y), j=vec2(mod(i.x,60.),i.y); float h=h21(j+4.), k=h21(j.yx*1.7+13.); vec2 o=(q-i-.5-.8*(vec2(h21(j+31.),h21(j+57.))-.5))*vec2(.1047*ce,.1);
          if(h<.42){ float th=atan(o.y,o.x), r=(.0013+.0036*k*k)*(1.+.16*sin(2.*th+h*40.)+.09*sin(3.*th+k*30.)); c=max(c,clamp((r-length(o))/px_+.5,0.,1.)); }
          q=vec2(a*300./6.2831853,el/.021); q.y+=.36*q.x; i=floor(q)+vec2(x,y); j=vec2(mod(i.x,300.),i.y); h=h21(j+9.); k=vn(vec2(cos(a),sin(a))*2.6+vec2(el*3.,7.)); o=(q-i-.5-.92*(vec2(h21(j+71.),h21(j.yx+3.))-.5)); o.y-=.36*o.x; o*=vec2(.0209*ce,.021);
          if(h<smoothstep(.3,.62,k)*.85){ float r=max(.55*px_,.00055+.0005*h); c=max(c,clamp((r-length(o))/px_+.5,0.,1.)); } }
        if(fly_>.5) for(int i=0;i<10;i++){ float n=float(i), h=h21(vec2(n,3.)), T=8.+5.*h, tm=time/T+h*7., k=floor(tm), p=fract(tm)*T/4.6; if(p>=1.) continue; float r1=h21(vec2(k,n)), r2=h21(vec2(n+20.,k)), r3=h21(vec2(k+9.,n*3.));
          float s=r1>.5?1.:-1., R=.62+.5*r2, len=(.42+.4*r3)*smoothstep(0.,.25,p), th=1.75-2.9*p; vec2 o=vec2(turn(a-(n+r3)*.62831853)*.94*s+.35,el-(.5+.32*r1)+R); float rho=length(o), at=atan(o.y,o.x);
          float back=turn(at-th)*R, off=rho-R; if(len<.02||abs(off)>.075*len||back<-.05*len||back>len) continue;       // how far behind the star along its path, and how far beside it
          vec2 hd=vec2(back,off)-vec2(.012*len,0.); float g_=atan(hd.y,hd.x), rad=.027*len*(1.+.1*sin(2.*g_+h*40.)+.07*sin(3.*g_+r1*30.)); c=max(c,clamp((rad-length(hd))/px_+.5,0.,1.));
          if(back<.012*len) continue; vec2 kk=vec2(984.,860.)/len, t=vec2(20.+984.*back/len,64.+860.*off/len*s)+vec2(0.,128.*floor(r2*7.99)); if(abs(t.y-128.*floor(r2*7.99)-64.)>60.) continue;
          vec2 e1=vec2(-o.y,o.x)/rho, e2=o/rho, bx=vec2(Ax.x*.94*s,Ax.y*ce), by=vec2(Ay.x*.94*s,Ay.y*ce); vec2 X=vec2(dot(bx,e1),dot(bx,e2)*s)*kk, Y=vec2(dot(by,e1),dot(by,e2)*s)*kk; c=max(c,line(heaven,t,vec2(2048.,1536.),X,Y,0.)); }
        if(c<.01) discard; gl_FragColor=vec4(c); }` });
  m.visible = false; return m;
}
/* Water plants on the banks and in the shallows. They stand, so they pass by as one walks and give the lake its depth; under each one
   lies its reflection, cut by the ripples, which is what makes the surface water. */
function reeds() {
  const N = 92, E = .56, pos = [], idx = [], cells = [];
  for (let i = 0; i <= 14; i++) { pos.push(-.5, i / 14, 0, .5, i / 14, 0); if (i < 14) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) cells.push([x - N / 2, y - N / 2]);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  field(g, cells, () => [E, E], () => 25);
  const vert = (mirror) => `${GLSL_LAND}${GLSL_BEND}${GLSL_STROKE.slice(0, GLSL_STROKE.indexOf('float lane('))}${GLSL_WIND} uniform float calm; attribute vec2 cell; varying vec2 t; varying vec2 g; varying float up; void main(){ t=vec2(0.); g=vec2(0.); up=0.; gl_Position=vec4(2.,2.,2.,1.);
      vec2 j=floor(eye.xz/${E})+cell, h=vec2(h21(j+7.),h21(j.yx*1.3+19.)), p=(j+h)*${E}, to=p-eye.xz; float d=length(to); if(d>25.||d<.45) return; if((viewMatrix*vec4(p.x,eye.y-1.,p.y,1.)).z>.6) return;
      float s=pool(p)*38.; if(s<-1.5||s>9.) return; float patch_=vn(p*vec2(.19,.27)+80.)*.7+vn(p*vec2(.6,.8)+5.)*.3, bank=smoothstep(-1.5,-.3,s)*smoothstep(2.6,.6,s);
      float full=max(bank*(.035+.8*smoothstep(.47,.6,patch_)),.6*smoothstep(.67,.74,patch_)*smoothstep(1.,2.5,s)); float r=h21(j*1.7+41.); if(r>full) return;
      float H=(.5+1.05*h21(j+63.)*(.45+.55*smoothstep(0.,.4,full-r)))*smoothstep(25.,17.,d)*smoothstep(.4,1.5,d); if(H<.04) return;
      float pick=floor(h21(j.yx+27.)*16.), v=position.y, W=H*.5, flip=h.x>.5?1.:-1.; up=v; t=(vec2(mod(pick,8.),floor(pick/8.))+vec2(position.x*.97+.5,.988-.98*v))*vec2(256.,512.);
      vec2 right=vec2(-to.y,to.x)/d; float turn_=5.2*v-1.25*time+6.28*h21(j+15.)*.35+p.x*.7+p.y*.4, sway=(.05*(h.y-.5)+calm*.05*gust(p))*H*v*v+calm*.055*H*v*sin(turn_), lift=calm*.03*H*v*cos(turn_), y0=height(p);/* a wave runs up the stem, and the tip goes round */ vec2 q=p+right*(position.x*W*flip+sway);
      ${mirror ? `float e=eye.y-y0, y=v*H+lift; g=q+(eye.xz-q)*y/(y+max(.3,e)); gl_Position=projectionMatrix*viewMatrix*vec4(bend(vec3(g.x,height(g)+.01,g.y)),1.); gl_Position.z-=.0022*gl_Position.w;`
    : 'g=q; gl_Position=projectionMatrix*viewMatrix*vec4(bend(vec3(q.x,y0-.02+v*H+lift,q.y)),1.); gl_Position.z-=.0025*gl_Position.w;'} }`;
  const u = { ...shared, weeds, calm: { value: calm ? 0 : 1 } };
  dayOnly.push(put(0, g, .7, { ...most, depthTest: true, uniforms: u, vertexShader: vert(true), fragmentShader: `${GLSL_LAND}${GLSL_STROKE}${GLSL_LINE} uniform sampler2D weeds; varying vec2 t,g; varying float up; void main(){ float s=pool(g)*38.; if(s<.05) discard;
      vec2 X=dFdx(t), Y=dFdy(t); float cut=vn(vec2(g.x*1.1+g.y*.3,g.y*7.5)); vec2 q=t+vec2(13.*(vn(vec2(g.x*.8,g.y*9.)+7.)-.5)*(.3+up),0.); float c=line(weeds,q,vec2(2048.,1024.),X,Y,2.5-15.*smoothstep(.5,.66,cut)-9.*smoothstep(.55,1.,up)); if(c<.01) discard; gl_FragColor=vec4(c); }` }), put(0, g, 6, { ...most, depthTest: true, uniforms: u, vertexShader: vert(false), fragmentShader: `${GLSL_LINE} uniform sampler2D weeds; varying vec2 t,g; varying float up; void main(){ vec2 X=dFdx(t), Y=dFdy(t);
      float c=line(weeds,t,vec2(2048.,1024.),X,Y,.6); if(c<.01) discard; gl_FragColor=vec4(c); }` }));
}
let skyAtNight = null;
const lands = [], G = { up: [], flat: [], air: [], cast: [] };
if (BW) { inkLand(); current(); blades(); reeds(); rain(); skyAtNight = nightSky(); } else for (let i = 0; i < screens.length; i++) lands.push(put(i, land, 0, {    // only hides what is behind a rise
  ...(BRUSH ? { transparent: true, blending: THREE.NoBlending, depthWrite: true } : {}),      // ink version: hides the hills behind it
  uniforms: { ...shared, at: { value: new THREE.Vector2() } },
  vertexShader: `${GLSL_LAND}${GLSL_BEND} uniform vec2 at; void main(){ vec3 w=position; w.xz+=at; w.y=height(w.xz); gl_Position=projectionMatrix*viewMatrix*vec4(bend(w),1.); }`,
  fragmentShader: 'void main(){ gl_FragColor=vec4(0.); }' }));
function ground(map) {      // broad dry strokes that follow the lie of the land and close up towards the horizon
  map.wrapS = map.wrapT = THREE.RepeatWrapping; const m = lands[4].material;
  Object.assign(m.uniforms, { map: { value: map }, size: { value: new THREE.Vector2(map.image.width, map.image.height) } });
  m.vertexShader = `${GLSL_LAND}${GLSL_BEND} uniform vec2 at; varying vec3 g; void main(){ vec3 w=position; w.xz+=at; w.y=height(w.xz); g=w; gl_Position=projectionMatrix*viewMatrix*vec4(bend(w),1.); }`;
  m.fragmentShader = `${GLSL_LAND}${GLSL_INK.slice(0, GLSL_INK.indexOf('float ink('))} uniform vec3 eye; varying vec3 g;
    float laid(vec2 uv){ float t=texture(map,uv).r; vec2 q=uv*size; float r=.5*(length(dFdx(q))+length(dFdy(q))), far=smoothstep(.9,2.6,r), w=clamp(r*.35,.03,.13);
      float hair=mix(.14,.86,smoothstep(.2,.8,vn(vec2(q.x/70.,q.y/1.6))*.6+vn(vec2(q.x/150.,q.y/4.1))*.4)); return mix(smoothstep(hair-w,hair+w,t),t,far); }
    void main(){ float d=distance(g.xz,eye.xz); if(d>44.) discard; vec2 p=vec2(g.x,g.z+1.6*g.y+.9*sin(g.x*.21));
      // two layers: a pale wash of strokes, and a second pass over part of it; paper shows where neither went
      float one=laid(p/12.), two=laid(vec2(p.x*.9+p.y*.12,p.y)/19.+vec2(.37,.61))*smoothstep(.0,.03,vn(p*vec2(.16,.5))-.47+.5*(vn(p*vec2(.9,14.))-.5)), c=one*.62+two*.38;
      c=mix(c,.86,smoothstep(14.,38.,d)*.8);
      float s=shore(g.xz,d), w=max(fwidth(s),1e-4); gl_FragColor=vec4(c*(1.-smoothstep(-w,w,s))); }`;
  m.needsUpdate = true;
}
function build(n, map) {
  const u = { ...shared, map: { value: map }, size: { value: new THREE.Vector2(map.image.width, map.image.height) }, sun: { value: SUN } }, s = n % 3;
  if (air[n].length) put(s, G.air[n] = inst(far, air[n].length), -1, { ...over, depthTest: false, uniforms: u, fragmentShader: FRAG,
    vertexShader: `${ATTR} uniform vec3 eye; void main(){ ${UV} float th=iA.w+(uv.x-.5)*iF.z/iA.x; float y=iA.y+uv.y*iF.w;
      gl_Position=projectionMatrix*viewMatrix*vec4(eye.x+sin(th)*iA.x,eye.y+y,eye.z+cos(th)*iA.x,1.); }` });
  if (flat[n].length) put(s, G.flat[n] = inst(carpet, flat[n].length), 1, { ...over, uniforms: u, fragmentShader: BRUSH ? SHORED : FRAG,
    vertexShader: `${GLSL_LAND}${GLSL_BEND}${ATTR} varying vec2 g; varying float wet; void main(){ ${UV} float c=cos(iA.w),k=sin(iA.w); vec2 l=(uv-.5)*iF.zw, p=iA.xz+vec2(c*l.x-k*l.y,k*l.x+c*l.y); g=p; wet=iA.y;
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

// ------------------------------------------------------------------ walking: it never stops; the cursor only sets the way
const PACE = calm ? .9 : 1.7, me = { x: 0, z: 0, yaw: 0, y: 0, v: PACE, w: 0 };      // metres a second
const mouse = { x: 0, y: 0, out: false, down: false }, look = { x: 0, y: 0 }, keys = new Set();
const aim = (e) => { mouse.out = false; mouse.x = Math.max(-1, Math.min(1, e.clientX / innerWidth * 2 - 1)); mouse.y = Math.max(-1, Math.min(1, 1 - e.clientY / innerHeight * 2)); };
addEventListener('pointermove', aim);
canvas.addEventListener('pointerdown', (e) => { if (!e.button) { aim(e); mouse.down = true; } });
for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, () => { mouse.down = false; if (n === 'blur') keys.clear(); });
document.addEventListener('pointerleave', () => { if (!mouse.down) mouse.out = true; });
let push = 0;
addEventListener('wheel', (e) => { e.preventDefault(); if (!e.ctrlKey) push = Math.max(-3, Math.min(3, push - e.deltaY * (e.deltaMode ? .1 : .006))); }, { passive: false });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey && /^(Arrow|Key[WASD])/.test(e.code)) { keys.add(e.code); e.preventDefault(); } });
addEventListener('keyup', (e) => keys.delete(e.code));
const key = (...c) => (c.some((k) => keys.has(k)) ? 1 : 0);

/* The white dot is the cursor, white everywhere: one round touch of the brush, not quite even (20 across, its middle at 0,0). It
   glides after the hand, and the view follows it. */
const DOT = 'M-1 -10Q5 -10.4 8.2 -6Q11 -2 9.6 3Q8 8.6 2.6 9.8Q-3.4 10.8 -7.4 6.8Q-11 2.6 -9.6 -3Q-7.6 -9.4 -1 -10Z';
const dot = { x: 0, y: -.12, path: null };
if (BW) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.id = 'dot'; svg.setAttribute('aria-hidden', 'true');
  dot.path = svg.appendChild(document.createElementNS(NS, 'path')); dot.path.setAttribute('d', DOT); document.body.append(svg); mouse.y = -.12;
}
function glide(dt) {
  const to = (r) => 1 - Math.exp(-dt * r), rim = mouse.out ? .9 : 1, tx = Math.max(-rim, Math.min(rim, mouse.x)), ty = Math.max(-rim, Math.min(rim, mouse.y));
  dot.x += (tx - dot.x) * to(11); dot.y += (ty - dot.y) * to(11);
  dot.path.setAttribute('transform', `translate(${((dot.x + 1) / 2 * innerWidth).toFixed(2)} ${((1 - dot.y) / 2 * innerHeight).toFixed(2)}) scale(${(Math.max(14, Math.min(20, innerWidth * .012)) / 20).toFixed(3)})`);
}

me.y = height(0, 0) + EYE;
function step(dt) {
  if (BW) glide(dt);
  const lead = BW ? dot : mouse;
  const to = (r) => 1 - Math.exp(-dt * r);
  // button, wheel and keys make it faster or slower, never still
  const go = Math.max(.5 * PACE, PACE * (mouse.down ? 1.9 : 1) + 1.6 * (key('ArrowUp', 'KeyW') - key('ArrowDown', 'KeyS')) + push); push *= Math.exp(-dt * 2);
  // the cursor gives the heading: at rest one goes on in a line; at the very edge one keeps turning, and with the cursor gone the way stays as it was
  look.x += (lead.x - look.x) * to(1.5); look.y += (lead.y - look.y) * to(BW ? 1.8 : 2.5);
  const steer = -Math.sign(mouse.x) * (mouse.out ? 0 : .55) * smooth(.82, 1, Math.abs(mouse.x)) + .8 * (key('ArrowLeft', 'KeyA') - key('ArrowRight', 'KeyD'));
  me.v += (go - me.v) * to(2); me.w += (steer - me.w) * to(3); me.yaw += me.w * dt;
  const yaw = me.yaw - look.x * 1.05;
  me.x -= Math.sin(yaw) * me.v * dt; me.z -= Math.cos(yaw) * me.v * dt;
  me.y += (height(me.x, me.z) + EYE - me.y) * to(5);
  camera.position.set(me.x, me.y, me.z); camera.rotation.set(.03 + look.y * (BW ? .2 : .13), yaw, (look.x - lead.x) * (BW ? .045 : .02));
}

// ------------------------------------------------------------------ order, place and wear of every piece
const THROWS = (o) => !['grass', 'tuft', 'leaf', 'crown'].includes(o.kind) || (o.kind === 'leaf' && o.r < .22) || (o.kind === 'crown' && o.r < .1);
const seenAt = new Map();
const chance = (kind, x, z) => { const f = phase(x, z), w = WHERE[kind]; return w[0] * zone(f, 0) + w[1] * zone(f, 1) + w[2] * zone(f, 2) + (BW ? (NIGHT[kind] || 0) * zone(f, 3) : 0); };
// the planting tile repeats, but in every tile other things come up
const place = (o, cx, cz) => {
  const tx = Math.floor((cx - o.x + L / 2) / L), tz = Math.floor((cz - o.z + L / 2) / L), x = o.x + tx * L, z = o.z + tz * L;
  const h = Math.sin(tx * 127.1 + tz * 311.7 + o.r * 74.7) * 43758.5453;
  if (BRUSH && o.kind !== 'water' && pool(x, z) > -.02) return null;
  // black version: bark is only the light side of a trunk, alone it is no body; and fewer loose dark patches, so that the shadows read
  if (BW && (o.kind === 'water' || o.kind === 'field' || (o.kind === 'soil' && zone(phase(x, z), 2) < .5)) ) return null;
  if (BW && (o.kind === 'bark' || (o.kind === 'shade' && o.r < .8) || (o.kind === 'soil' && o.r < .5) || (o.kind === 'slope' && o.r < .5))) return null;
  return (h - Math.floor(h)) < .8 * chance(o.kind, x, z) ? [x, z] : null;
};
const flush = (g, n) => { g.instanceCount = n; for (const k of NAMES) g.attributes[k].needsUpdate = true; };
function arrange() {
  const cx = me.x, cz = me.z, fx = -Math.sin(camera.rotation.y), fz = -Math.cos(camera.rotation.y);
  const f = phase(cx + fx * 7, cz + fz * 7); let airy = Math.min(1, zone(f, 1) + .28 * zone(f, 2)); depth.value = zone(f, 2);
  if (BW) { night.value = Math.abs(mod(f - 3.5 + 2, 4) - 2) < (night.value ? .52 : .48) ? 1 : 0; skyAtNight.visible = !!night.value; dayOnly.forEach((m) => { m.visible = !night.value; }); }
  if (night.value) { airy = 0; depth.value = 0; }
  for (let i = 0; i < 6; i++) {
    const seen = [], shade = [];
    for (const o of upright[i]) {
      const at = place(o, cx, cz); if (!at) continue;
      const [x, z] = at, dx = cx - x, dz = cz - z, d = Math.hypot(dx, dz), wear = smooth(FAR0, FAR1, d);
      if (wear > .99) continue;
      const ahead = -(dx * fx + dz * fz);
      if (!night.value && !(BW && zone(phase(x, z), 3) > .5) && (o.cast || BW && THROWS(o)) && ahead > (BW ? -22 : -11)) shade.push([o, x, z, wear]);
      if (ahead < -o.w) continue;
      const big = BW && o.near > 4, w = 1 - (1 - wear) * (big ? smooth(5, 8, d) : smooth(o.near * .35, o.near, d));       // black version: foliage opens before it is too close if (w > .99) continue;
      seen.push([d, o, x, z, Math.atan2(dx, dz) + o.tilt, w]);
    }
    if (G.up[i]) {
      seen.sort((a, b) => b[0] - a[0]);
      const write = (g, n, o, x, y, z, yaw, wear) => { const A = g.attributes, j = n * 4;
        A.iA.array.set([x, y, z, yaw], j); A.iF.array.set([o.left, o.low, o.w, o.h], j); A.iUV.array.set(o.uv, j); A.iC.array.set([wear, o.flip, ...hand(o, i)], j);
        A.iD.array.set(calm ? [0, 0, 0, o.h] : [o.lean, o.shiver, o.ph, o.h], j); };
      seen.forEach(([, o, x, z, yaw, wear], n) => write(G.up[i], n, o, x, height(x, z) + o.y, z, yaw, wear)); flush(G.up[i], seen.length);
      shade.forEach(([o, x, z, wear], n) => write(G.cast[i], n, o, x, Math.max(0, o.y), z, 0, wear)); flush(G.cast[i], shade.length);
    }
    if (G.flat[i]) { let n = 0; const A = G.flat[i].attributes;
      for (const o of night.value ? [] : flat[i]) { const at = place(o, cx, cz); if (!at) continue;
        const d = Math.max(0, Math.hypot(at[0] - cx, at[1] - cz) - o.w * .3), wear = smooth(FAR0 + 1, FAR1 - 1, d); if (wear > .99) continue;
        const j = n++ * 4; A.iA.array.set([at[0], o.kind === 'water' ? 1 : -1, at[1], o.yaw], j); A.iF.array.set([0, 0, o.w, o.h], j); A.iUV.array.set(o.uv, j); A.iC.array.set([wear, o.flip, ...hand(o, i)], j); }
      flush(G.flat[i], n); }
    if (G.air[i]) { let n = 0; const A = G.air[i].attributes;
      for (const o of air[i]) { const wear = 1 - smooth(o.r * .7, o.r * .7 + .45, airy); if (wear > .99) continue;
        const j = n++ * 4; A.iA.array.set([o.R, o.y, 0, o.a + (calm ? 0 : shared.time.value * o.drift)], j); A.iF.array.set([0, 0, o.w, o.h], j); A.iUV.array.set(o.uv, j); A.iC.array.set([wear, o.flip, ...hand(o, i)], j); }
      flush(G.air[i], n); }
  }
  const snap = BW ? 2 : .5, ax = Math.round(cx / snap) * snap, az = Math.round(cz / snap) * snap;
  if (BW) renewRelief(ax, az); else for (const m of lands) m.material.uniforms.at.value.set(ax, az);
}

// ------------------------------------------------------------------ frame
const LEAST = Math.min(devicePixelRatio, 1.4);            // black version: never coarser than this, or the thin strokes are lost
let ratio = BW ? Math.min(1.5, devicePixelRatio) : Math.min(1.6, devicePixelRatio), pace = 1 / 60, since = 0, last = 0, even = 1 / 60;
function resize() {
  renderer.setPixelRatio(BW ? Math.min(2, devicePixelRatio) : ratio); renderer.setSize(innerWidth, innerHeight, false); crisp.value = ratio < Math.min(2, devicePixelRatio) ? 1.28 : 1;
  screens.forEach((s) => s.setSize(Math.round(innerWidth * ratio), Math.round(innerHeight * ratio)));
  shared.px.value = ratio;
  camera.aspect = innerWidth / Math.max(1, innerHeight); camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
function draw() {
  shared.eye.value.copy(camera.position); arrange(); inFront(); renderer.setClearColor(0, 0);
  screens.forEach((s, i) => { renderer.setRenderTarget(s); renderer.clear(); renderer.render(sheets[i], camera); });
  renderer.setRenderTarget(null); renderer.render(press, pressCam);
}
function frame(t) {
  const raw = (t - last) / 1000; last = t; even += (Math.min(.12, raw) - even) * (BW ? .15 : 1); shared.time.value += even; // steps of an even length, though the frames are not
  // a slower machine gets a coarser screen rather than a jerky walk
  if (raw < .1) { pace += (raw - pace) * .05; since += raw; }
  if (since > 1.5 && pace > (BW ? .034 : .024) && ratio > (BW ? LEAST : .9)) { ratio = Math.max(BW ? LEAST : .9, ratio * .85); since = 0; resize(); }
  step(even); draw(); requestAnimationFrame(frame);
}
const maps = BW ? VECTORS.map(plate) : await Promise.all([texA, texB, texC, texA2, texB2, texC2, texGround].map(texture));
if (BRUSH && !BW) ground(maps[6]);
if (BW) { lake.value = maps[6]; brush.value = maps[7]; weeds.value = maps[8]; heaven.value = maps[9]; }
maps.slice(0, 6).forEach((m, i) => (BW ? inkBuild : build)(i, m)); resize(); step(0); if (BW) { // the night is drawn once before the page opens, so that the cut into it does not stop the walk
  shared.eye.value.copy(camera.position); arrange(); inFront(); night.value = 1; skyAtNight.visible = true; renderer.setRenderTarget(screens[0]); renderer.render(sheets[0], camera);
  renderer.setRenderTarget(null); renderer.render(press, pressCam); night.value = 0; draw(); renderer.getContext().finish(); }
document.body.classList.add('ready');
window.forest = { get strip() { return strip; }, night, me, mouse, dot, step, draw, renderer, shared, phase, height, sheets };
requestAnimationFrame((t) => { last = t; frame(t); });
