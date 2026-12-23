// Teropong: a valley rolled into a tube. A cat looks in at one end, a kaleidoscope lights the other.
// One module, no build step. Lengths are in "metres": the tube is 120 across its radius and 900 long.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const R = 120, L = 900, HL = L / 2, STEP = 2.4, ZT = 110, RT = R - 13, LANTERNS = 48;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const small = coarse || innerWidth < 760;
const Q = new URLSearchParams(location.search);

// ---------------------------------------------------------------- small maths
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rand = rng(20261223);
const PERM = new Uint8Array(512);
{ const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]; }
const G3 = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]];
function simplex(x, y, z) {
  const s = (x + y + z) / 3, i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s), t = (i + j + k) / 6;
  const x0 = x - (i - t), y0 = y - (j - t), z0 = z - (k - t);
  let i1, j1, k1, i2, j2, k2;
  if (x0 >= y0) { if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; } else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; } else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; } }
  else { if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; } else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; } else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; } }
  const c = [[x0, y0, z0, 0, 0, 0], [x0 - i1 + 1 / 6, y0 - j1 + 1 / 6, z0 - k1 + 1 / 6, i1, j1, k1], [x0 - i2 + 1 / 3, y0 - j2 + 1 / 3, z0 - k2 + 1 / 3, i2, j2, k2], [x0 - .5, y0 - .5, z0 - .5, 1, 1, 1]];
  const ii = i & 255, jj = j & 255, kk = k & 255; let n = 0;
  for (const [a, b, d, oi, oj, ok] of c) { let tt = .6 - a * a - b * b - d * d; if (tt > 0) { const g = G3[PERM[ii + oi + PERM[jj + oj + PERM[kk + ok]]] % 12]; tt *= tt; n += tt * tt * (g[0] * a + g[1] * b + g[2] * d); } }
  return 32 * n;
}
function fbm(x, y, z, oct) { let a = .5, f = 1, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += a * simplex(x * f, y * f, z * f); n += a; a *= .5; f *= 2.03; } return s / n; }

// ---------------------------------------------------------------- the land, as a grid of heights around the tube
const NU = small ? 336 : 512, NZ = small ? 400 : 608, DU = 2 * Math.PI * R / NU, DZ = L / NZ;
const H0 = new Float32Array(NU * (NZ + 1)), MK = new Float32Array(NU * (NZ + 1));
const wrapU = u => { const w = 2 * Math.PI * R; return ((u + w / 2) % w + w) % w - w / 2; };
const riverU = z => 52 * Math.sin(z * .0105 + .4) + 20 * Math.sin(z * .027 + 1.3);
const MTN = [{ u: 2.35 * R, z: -140, h: 44, r: 52 }, { u: -2.1 * R, z: 230, h: 38, r: 46 }, { u: 1.0 * R, z: 330, h: 26, r: 38 }, { u: -.9 * R, z: -330, h: 24, r: 36 }];
for (let iz = 0; iz <= NZ; iz++) for (let iu = 0; iu < NU; iu++) {
  const th = (iu / NU * 2 - 1) * Math.PI, z = -HL + iz * DZ, u = th * R, cx = Math.cos(th) * R, cy = Math.sin(th) * R;
  const n1 = fbm(cx * .0052, cy * .0052, z * .0052, 4), n2 = fbm(cx * .017 + 9.1, cy * .017, z * .017, 3);
  let h = 13 + n1 * 30 + n2 * 6;
  for (const m of MTN) { const du = wrapU(u - m.u), dz = z - m.z; h += m.h * Math.exp(-(du * du + dz * dz) / (m.r * m.r)) * (.85 + .3 * n2); }
  h = lerp(-3, h, smooth(4, 44, Math.abs(wrapU(u - riverU(z)))));              // the river
  h = lerp(h, Math.min(h, 7.5), 1 - smooth(5, 15, Math.abs(z - ZT)));          // room for the ring railway
  H0[iz * NU + iu] = h;
  MK[iz * NU + iu] = smooth(2.5, 5.5, h) * (1 - smooth(28, 34, h)) * smooth(-.2, .05, simplex(cx * .004 + 40, cy * .004, z * .004) + .25);
}
function gridSample(A, u, z) {
  let fu = (u / (Math.PI * R) * .5 + .5) * NU; fu = (fu % NU + NU) % NU; const fz = clamp((z + HL) / L * NZ, 0, NZ - 1e-4);
  const iu = fu | 0, iz = fz | 0, tu = fu - iu, tz = fz - iz, iu1 = (iu + 1) % NU, a = iz * NU, b = a + NU;
  return lerp(lerp(A[a + iu], A[a + iu1], tu), lerp(A[b + iu], A[b + iu1], tu), tz);
}
const groundAt = (u, z) => Math.max(gridSample(H0, u, z), 0);   // the terraces are drawn, not modelled: steps in the mesh came out jagged

// ---------------------------------------------------------------- renderer
const canvas = document.getElementById('view');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
catch (e) { document.body.classList.add('failed'); throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .5, 2600);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: Q.has('msaa') ? +Q.get('msaa') : 0 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .5, .72, 1.2); if (!Q.has('nobloom')) composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------------------------------------------------------------- shared shader text
// uCurl: 0 = the valley lies flat, 1 = it is a tube. Everything is built as a tube and unrolled in the vertex shader.
const col = h => new THREE.Color(h);
const U = {
  uCurl: { value: 1 }, uTime: { value: 0 }, uDay: { value: 1 }, uFogD: { value: .0021 },
  uSun: { value: col(0) }, uSkyAmb: { value: col(0) }, uGndAmb: { value: col(0) }, uFogCol: { value: col(0) }, uFogGlow: { value: col(0) },
  uCamW: { value: new THREE.Vector3() },
};
const G_HEAD = `
uniform float uCurl,uTime,uDay,uFogD; uniform vec3 uSun,uSkyAmb,uGndAmb,uFogCol,uFogGlow,uCamW;
const float TR=${R.toFixed(1)};
#define C(r,g,b) pow(vec3(r,g,b),vec3(2.2))
`;
const G_BEND = `
vec3 bendUH(float u,float h,float z){ float r=TR/max(uCurl,.002),a=u/r,sh=sin(a*.5); return vec3((r-h)*sin(a),-TR+h*cos(a)+2.*r*sh*sh,z); }
vec3 tubeBend(vec3 p){ if(uCurl>.9995) return p; return bendUH(atan(p.x,-p.y)*TR,TR-length(p.xy),p.z); }
vec3 tubeBendRigid(vec3 p,vec3 o){ if(uCurl>.9995) return p; float th=atan(o.x,-o.y),d=th*max(uCurl,.002)-th,c=cos(d),s=sin(d); vec3 r=p-o;
  return bendUH(th*TR,TR-length(o.xy),o.z)+vec3(c*r.x-s*r.y,s*r.x+c*r.y,r.z); }
`;
const G_LIGHT = `
vec3 upAt(vec3 wp){ vec2 r=-wp.xy; float l=length(r); return l>1e-3?vec3(r/l,0.):vec3(0.,1.,0.); }
vec3 skyCol(vec3 d){ return mix(uFogCol,uFogGlow,pow(max(d.z,0.),9.)*.8); }
vec3 sunDir(vec3 up){ return normalize(up*.62+vec3(0.,0.,.78)); }
vec3 tubeShade(vec3 alb,vec3 N,vec3 wp){ vec3 up=upAt(wp); float dif=smoothstep(-.15,1.,dot(N,sunDir(up)));
  return alb*(mix(uGndAmb,uSkyAmb,dot(N,up)*.5+.5)+uSun*dif); }
float fogAmt(vec3 bp){ float d=distance(bp,cameraPosition); return 1.-exp(-uFogD*uFogD*d*d); }
vec3 tubeFog(vec3 c,vec3 wp,vec3 bp){ return mix(c,skyCol(normalize(wp-uCamW)),fogAmt(bp)); }
`;
const G_NOISE = `
float hash(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+17.1; a*=.5; } return s/.9375; }
`;
const G_OUT = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;

// ---------------------------------------------------------------- land
function buildTerrain() {
  const cols = NU + 1, rows = NZ + 1, n = cols * rows;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), aH = new Float32Array(n * 3);
  const wet = (iz, iu) => Math.max(H0[clamp(iz, 0, NZ) * NU + (iu + NU) % NU], 0);
  for (let iz = 0; iz < rows; iz++) for (let iu = 0; iu < cols; iu++) {
    const iw = iu % NU, k = iz * cols + iu, h0 = H0[iz * NU + iw], m = MK[iz * NU + iw], hf = Math.max(h0, 0);
    const th = (iu / NU * 2 - 1) * Math.PI, s = Math.sin(th), c = Math.cos(th), z = -HL + iz * DZ;
    pos[k * 3] = (R - hf) * s; pos[k * 3 + 1] = -(R - hf) * c; pos[k * 3 + 2] = z;
    const dhu = (wet(iz, iw + 1) - wet(iz, iw - 1)) / (2 * DU), dhz = (wet(iz + 1, iw) - wet(iz - 1, iw)) / (2 * DZ), il = 1 / Math.hypot(dhu, 1, dhz);
    nor[k * 3] = (c * -dhu + -s) * il; nor[k * 3 + 1] = (s * -dhu + c) * il; nor[k * 3 + 2] = -dhz * il;
    aH[k * 3] = h0; aH[k * 3 + 1] = m; aH[k * 3 + 2] = th * R;
  }
  const idx = new Uint32Array(NU * NZ * 6); let o = 0;
  for (let iz = 0; iz < NZ; iz++) for (let iu = 0; iu < NU; iu++) { const a = iz * cols + iu, b = a + 1, c = a + cols, d = c + 1; idx[o++] = a; idx[o++] = c; idx[o++] = b; idx[o++] = b; idx[o++] = c; idx[o++] = d; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('aH', new THREE.BufferAttribute(aH, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U },
    vertexShader: `${G_HEAD}${G_BEND}
      attribute vec3 aH; varying vec3 vWp,vBp,vN; varying vec3 vH;
      void main(){ vWp=position; vN=normal; vH=aH; vBp=bendUH(aH.z,TR-length(position.xy),position.z); gl_Position=projectionMatrix*viewMatrix*vec4(vBp,1.); }`,
    fragmentShader: `${G_HEAD}${G_LIGHT}${G_NOISE}
      varying vec3 vWp,vBp,vN; varying vec3 vH;
      const float STEP=${STEP.toFixed(2)};
      void main(){
        float h0=vH.x,m=vH.y; vec2 uv=vec2(vH.z,vWp.z);
        vec3 up=upAt(vWp),N=normalize(vN);
        float n=vn(uv*.07),n2=vn(uv*.6),n3=vn(uv*2.3),slope=1.-dot(N,up);
        vec3 grass=mix(C(.42,.62,.27),C(.64,.75,.33),n);
        grass=mix(grass,C(.27,.50,.27),smoothstep(12.,24.,h0+n*10.));
        vec3 rock=mix(C(.47,.43,.40),C(.64,.58,.50),n2);
        vec3 alb=mix(grass,rock,smoothstep(.16,.34,slope+max(h0-34.,0.)*.012));
        alb*=(.88+.24*n3)*.9;
        alb=mix(C(.84,.77,.57),alb,smoothstep(.15,1.5,h0));
        float pw=0.;
        if(m>.01){
          float q=h0/STEP,idx=floor(q),f=q-idx;
          vec2 cell=floor(uv/30.+vec2(vn(uv*.02)*2.,idx*.37));
          float id=hash(cell+idx*17.31);
          float lip=smoothstep(.70,.74,f)*(1.-smoothstep(.81,.84,f)),ris=smoothstep(.83,.87,f);
          vec3 pad; float w=0.;
          if(id<.30){ pad=C(.30,.42,.38); w=1.; }
          else if(id<.60) pad=mix(C(.52,.74,.25),C(.63,.82,.30),n2);
          else if(id<.84) pad=mix(C(.25,.54,.24),C(.35,.63,.26),n2);
          else pad=mix(C(.88,.71,.26),C(.95,.82,.38),n2);
          pad*=.9+.1*sin((uv.x+uv.y*.6)*4.);
          vec3 tc=mix(pad,C(.66,.56,.36),lip);
          tc=mix(tc,C(.30,.36,.19)*(.8+.4*n3),ris);
          vec3 side=N-up*dot(N,up); float sl=length(side);
          vec3 tn=sl>1e-4?normalize(mix(up,side/sl+up*.3,ris)):up;
          alb=mix(alb,tc,m); N=normalize(mix(N,tn,m)); pw=w*(1.-lip)*(1.-ris)*m;
        }
        float water=max(1.-smoothstep(-.05,.2,h0),pw);
        vec3 c=tubeShade(alb,N,vWp);
        if(water>.001){
          vec3 V=normalize(uCamW-vWp),tang=vec3(up.y,-up.x,0.);
          vec2 wv=uv*.35+vec2(uTime*.25,uTime*.12);
          vec3 Nw=normalize(up+(tang*(vn(wv)-.5)+vec3(0.,0.,1.)*(vn(wv+7.7)-.5))*mix(.22,.05,pw));
          vec3 Rf=reflect(-V,Nw); float fr=pow(1.-max(dot(V,Nw),0.),3.);
          vec3 deep=mix(C(.10,.38,.46),C(.27,.63,.60),smoothstep(-2.5,0.,h0));
          vec3 wc=tubeShade(mix(deep,alb,pw*.45),Nw,vWp)*.78;
          wc=mix(wc,skyCol(Rf),.2+.5*fr);
          wc+=uSun*pow(max(dot(Rf,sunDir(up)),0.),260.)*1.1;
          wc=mix(wc,tubeShade(C(.46,.72,.25),up,vWp),pw*smoothstep(.55,.9,sin((uv.x+uv.y*.6)*3.2))*.32);
          wc=mix(wc,vec3(1.)*(uSkyAmb+uSun*.6),(1.-pw)*smoothstep(-.45,-.05,h0)*(.35+.3*sin(uTime*1.4+uv.x*.6)));
          c=mix(c,wc,water);
        }
        gl_FragColor=vec4(tubeFog(c,vWp,vBp),1.);
        ${G_OUT}
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; scene.add(mesh);
}

// ---------------------------------------------------------------- lit things: one shader, vertex colours, optional instances
// aCol = colour + how much of the instance tint it takes. aFx = (window glow, place along a swimming body).
const LIT_VS = `${G_HEAD}${G_BEND}
  attribute vec4 aCol; attribute vec2 aFx;
  #ifdef INST
  attribute vec4 iCol;
  #endif
  uniform vec4 uSwim; uniform vec3 uSwimAxis;
  varying vec3 vWp,vBp,vN,vCol; varying float vGlow;
  void main(){
    vec3 p=position,c=aCol.rgb; float ph=0.;
    #ifdef INST
    ph=iCol.w*6.2832; c*=mix(vec3(1.),iCol.rgb,aCol.a);
    #endif
    p+=uSwimAxis*sin(aFx.y*uSwim.y-uTime*uSwim.z+ph)*uSwim.x*(uSwim.w+aFx.y*aFx.y);
    mat4 m=modelMatrix;
    #ifdef USE_INSTANCING
    m=m*instanceMatrix;
    #endif
    vec4 wp=m*vec4(p,1.);
    vN=normalize(mat3(m)*normal); vCol=c; vGlow=aFx.x; vWp=wp.xyz;
    #ifdef PERVERT
    vBp=tubeBend(wp.xyz);
    #else
    vBp=tubeBendRigid(wp.xyz,m[3].xyz);
    #endif
    gl_Position=projectionMatrix*viewMatrix*vec4(vBp,1.);
  }`;
const LIT_FS = `${G_HEAD}${G_LIGHT}
  uniform vec2 uGlow; uniform float uSoft; varying vec3 vWp,vBp,vN,vCol; varying float vGlow;
  void main(){
    vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
    vec3 c=mix(tubeShade(vCol,N,vWp),vCol*(uSkyAmb*.8+uGndAmb*.4+uSun*.5),uSoft)*(1.-vGlow)+vCol*vGlow*mix(uGlow.y,uGlow.x,uDay);
    gl_FragColor=vec4(tubeFog(c,vWp,vBp),1.);
    ${G_OUT}
  }`;
function litMat({ inst = false, both = false, perVertex = false, soft = 0, swim = [0, 0, 0, 0], axis = [1, 0, 0], glow = [.55, 3.4] } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uSwim: { value: new THREE.Vector4(...swim) }, uSwimAxis: { value: new THREE.Vector3(...axis) }, uGlow: { value: new THREE.Vector2(...glow) }, uSoft: { value: soft } },
    vertexShader: LIT_VS, fragmentShader: LIT_FS, defines: { ...(inst ? { INST: 1 } : {}), ...(perVertex ? { PERVERT: 1 } : {}) }, side: both ? THREE.DoubleSide : THREE.FrontSide,
  });
}
const TM = (px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const MM = (...m) => m.reduce((a, b) => a.clone().multiply(b));
const tris = pts => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts.flat()), 3)); g.computeVertexNormals(); return g; };
class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.f = []; }
  // shade(x,y,z) may return { k: brightness, t: tint weight, s: place along the body }
  add(geo, m, color, tint = 0, glow = 0, shade = null) {
    const g = geo.index ? geo.toNonIndexed() : geo; if (!g.attributes.normal) g.computeVertexNormals(); if (m) g.applyMatrix4(m);
    const P = g.attributes.position, N = g.attributes.normal, c = col(color);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), o = shade ? shade(x, y, z) || {} : {}, k = o.k ?? 1;
      this.p.push(x, y, z); this.n.push(N.getX(i), N.getY(i), N.getZ(i)); this.c.push(c.r * k, c.g * k, c.b * k, o.t ?? tint); this.f.push(glow, o.s ?? 0);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry(), A = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', A(this.p, 3)); g.setAttribute('normal', A(this.n, 3)); g.setAttribute('aCol', A(this.c, 4)); g.setAttribute('aFx', A(this.f, 2));
    return g;
  }
}
function instanced(geo, mat, n) {
  const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false;
  const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(1), 4); geo.setAttribute('iCol', a); m.userData.ic = a;
  scene.add(m); return m;
}
const setTint = (mesh, i, hex, w = rand()) => { const c = col(hex), a = mesh.userData.ic.array; a[i * 4] = c.r; a[i * 4 + 1] = c.g; a[i * 4 + 2] = c.b; a[i * 4 + 3] = w; };

// Where a thing stands: th = angle round the tube, h = height above the tube wall. Its Y points at the axis.
const _M = new THREE.Matrix4();
function place(out, th, z, h, yaw = 0, sx = 1, sy = sx, sz = sx) {
  const s = Math.sin(th), c = Math.cos(th), cy = Math.cos(yaw), sy_ = Math.sin(yaw), r = R - h;
  return out.set(c * cy * sx, -s * sy, c * sy_ * sz, r * s, s * cy * sx, c * sy, s * sy_ * sz, -r * c, -sy_ * sx, 0, cy * sz, z, 0, 0, 0, 1);
}
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
function basisM(m, pos, fwd, up, s = 1) {            // local Z = fwd, local Y = as near up as it can be
  _z.copy(fwd).normalize(); _x.crossVectors(up, _z); if (_x.lengthSq() < 1e-8) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(_z, _x);
  const e = m.elements; e[0] = _x.x * s; e[1] = _x.y * s; e[2] = _x.z * s; e[3] = 0; e[4] = _y.x * s; e[5] = _y.y * s; e[6] = _y.z * s; e[7] = 0;
  e[8] = _z.x * s; e[9] = _z.y * s; e[10] = _z.z * s; e[11] = 0; e[12] = pos.x; e[13] = pos.y; e[14] = pos.z; e[15] = 1; return m;
}
const inward = (p, out) => { const l = Math.hypot(p.x, p.y) || 1; return out.set(-p.x / l, -p.y / l, 0); };
const tubeP = (th, z, h, out) => out.set((R - h) * Math.sin(th), -(R - h) * Math.cos(th), z);

// ---------------------------------------------------------------- plants and houses
function treeGeo() {
  const b = new Builder(); b.add(new THREE.CylinderGeometry(.22, .42, 3, 6), TM(0, 1.5, 0), 0x6e4b33);
  for (const [x, y, z, r] of [[0, 4.3, 0, 2.1], [1.25, 3.5, .5, 1.55], [-1.05, 3.4, -.5, 1.7]])
    b.add(new THREE.IcosahedronGeometry(r, small || Q.has('lowtree') || r < 2 ? 1 : 2), TM(x, y, z), 0xffffff, 1, 0, (px, py) => ({ k: .55 + .45 * smooth(2.2, 5.6, py) }));
  return b.build();
}
function palmGeo() {
  const b = new Builder(); b.add(new THREE.CylinderGeometry(.13, .26, 6.6, 6), TM(.3, 3.3, 0, 0, 0, -.09), 0x8a6a48);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, droop = .25 + (i % 3) * .22;
    b.add(new THREE.ConeGeometry(.5, 3.9, 4), MM(TM(.6, 6.5, 0), TM(0, 0, 0, 0, a, 0), TM(0, 0, 0, 0, 0, -(Math.PI / 2 + droop)), TM(0, 1.95, 0, 0, 0, 0, 1, 1, .16)), 0xffffff, 1, 0, (px, py) => ({ k: .6 + .4 * smooth(4.5, 7, py) }));
  }
  for (let i = 0; i < 3; i++) b.add(new THREE.IcosahedronGeometry(.24, 1), TM(.6 + Math.cos(i * 2.1) * .3, 6.2, Math.sin(i * 2.1) * .3), 0x5b4026);
  return b.build();
}
function pineGeo() {
  const b = new Builder(); b.add(new THREE.CylinderGeometry(.16, .26, 1.6, 5), TM(0, .8, 0), 0x5c4130);
  [[1.7, 3, 2.4], [1.3, 2.6, 4], [.9, 2.3, 5.4]].forEach(([r, h, y], i) => b.add(new THREE.ConeGeometry(r, h, 7), TM(0, y, 0), 0xffffff, 1, 0, () => ({ k: .7 + i * .15 })));
  return b.build();
}
function houseGeo() {
  const b = new Builder(), roof = 0xffffff, amber = 0xffb85a;
  b.add(new THREE.BoxGeometry(4.8, 2.4, 4), TM(0, -.9, 0), 0x8d8478);
  b.add(new THREE.BoxGeometry(4.2, 2.3, 3.4), TM(0, 1.35, 0), 0xe6d8bd);
  b.add(new THREE.CylinderGeometry(1.5, 3.9, 1.25, 4, 1), TM(0, 3.1, 0, 0, Math.PI / 4, 0, 1.12, 1, .94), roof, 1);
  b.add(new THREE.CylinderGeometry(.06, 1.5, 1.5, 4, 1), TM(0, 4.45, 0, 0, Math.PI / 4, 0, 1.12, 1, .94), roof, 1, 0, () => ({ k: .86 }));
  b.add(new THREE.BoxGeometry(.8, 1.5, .1), TM(0, .95, 1.72), 0x5a3a26);
  for (const x of [-1.35, 1.35]) { b.add(new THREE.BoxGeometry(.72, .8, .1), TM(x, 1.55, 1.72), amber, 0, 1); b.add(new THREE.BoxGeometry(.72, .8, .1), TM(x, 1.55, -1.72), amber, 0, 1); }
  for (const x of [-2.12, 2.12]) b.add(new THREE.BoxGeometry(.1, .8, .9), TM(x, 1.55, 0), amber, 0, 1);
  return b.build();
}
function cloudGeo() {
  const b = new Builder();
  for (const [x, y, z, r] of [[0, 0, 0, 5], [5, -.6, 1, 3.8], [-5, -.8, -1, 4.2], [1.5, 1.6, -2.5, 3.4], [-2, .8, 3, 3.2], [8.6, -1.4, -.5, 2.4]])
    b.add(new THREE.IcosahedronGeometry(r, 2), TM(x, y, z, 0, 0, 0, 1, .62, 1), 0xffffff, 0, 0, (px, py) => ({ k: .78 + .22 * smooth(-3, 2.5, py) }));
  return b.build();
}
const villages = [], houses = [];
function plant() {
  const scatter = (n, ok) => { const out = []; for (let t = 0; out.length < n && t < n * 50; t++) { const th = (rand() * 2 - 1) * Math.PI, z = (rand() * 2 - 1) * (HL - 6), u = th * R, r = ok(gridSample(H0, u, z), gridSample(MK, u, z), th, z, u); if (r) out.push({ th, z, h: groundAt(u, z) }); } return out; };
  const underRail = z => Math.abs(z - ZT) < 6;
  const wood = (th, z) => simplex(Math.cos(th) * R * .011, Math.sin(th) * R * .011 + 5, z * .011);

  // villages: by the river, and three on the far side of the tube so the land overhead has lights at night
  for (const [u, z] of [[riverU(-330) + 58, -330], [riverU(-175) - 60, -175], [riverU(-20) + 56, -20], [riverU(190) - 58, 190], [riverU(335) + 55, 335], [2.7 * R, -260], [-2.55 * R, 40], [3.0 * R, 300], [1.75 * R, 50], [-1.6 * R, -200]]) {
    const v = { u, z, n: 0 }; villages.push(v);
    for (let t = 0; t < 400 && v.n < 15; t++) {
      const a = rand() * 6.283, d = 4 + rand() * 30, hu = u + Math.cos(a) * d, hz = z + Math.sin(a) * d * .9, h = groundAt(hu, hz);
      if (h < .9 || underRail(hz) || Math.abs(groundAt(hu + 2.4, hz) - groundAt(hu - 2.4, hz)) > 1.5 || Math.abs(groundAt(hu, hz + 2) - groundAt(hu, hz - 2)) > 1.5) continue;
      if (houses.some(o => Math.hypot(wrapU(o.u - hu), o.z - hz) < 6.2)) continue;
      houses.push({ u: hu, z: hz, h: Math.min(h, groundAt(hu + 2, hz), groundAt(hu - 2, hz)) + .25, yaw: Math.round(rand() * 4) * Math.PI / 2 + (rand() - .5) * .5 }); v.n++;
    }
  }
  const hm = instanced(houseGeo(), litMat({ inst: true }), houses.length), roofs = [0xb5533c, 0xa8492f, 0xc46a3f, 0x8f3f34, 0x4f6f8f];
  houses.forEach((o, i) => { hm.setMatrixAt(i, place(_M, o.u / R, o.z, o.h, o.yaw, 1 + rand() * .25)); setTint(hm, i, roofs[(rand() * roofs.length) | 0]); });

  const nearHouse = (u, z, d) => houses.some(o => Math.abs(o.z - z) < d && Math.hypot(wrapU(o.u - u), o.z - z) < d);
  const greens = [0x3f8a45, 0x4f9a4a, 0x2f7a48, 0x6aa84f, 0x58a05a], bloom_ = [0xf29ac0, 0xf7b4d0, 0xe87fae, 0xf2c94c, 0xe8563a];
  const leaf = scatter(small ? 900 : 1900, (h, m, th, z, u) => h > 1.3 && h < 40 && m < .35 && !underRail(z) && wood(th, z) > -.25 && !nearHouse(u, z, 4));
  const tm = instanced(treeGeo(), litMat({ inst: true }), leaf.length);
  leaf.forEach((o, i) => { const s = .8 + rand() * .9; tm.setMatrixAt(i, place(_M, o.th, o.z, o.h - .2, rand() * 6.283, s, s * (.85 + rand() * .4), s)); const near = villages.some(v => Math.hypot(wrapU(v.u - o.th * R), v.z - o.z) < 52); setTint(tm, i, rand() < (near ? .5 : .08) ? bloom_[(rand() * bloom_.length) | 0] : greens[(rand() * greens.length) | 0]); });

  const palms = scatter(small ? 220 : 520, (h, m, th, z) => h > .5 && h < 7 && m < .6 && !underRail(z));
  const pm = instanced(palmGeo(), litMat({ inst: true, both: true }), palms.length);
  palms.forEach((o, i) => { const s = .8 + rand() * .6; pm.setMatrixAt(i, place(_M, o.th, o.z, o.h - .2, rand() * 6.283, s)); setTint(pm, i, [0x4a9a3e, 0x5aa846, 0x3f8f4a][(rand() * 3) | 0]); });

  const pines = scatter(small ? 300 : 800, (h, m) => h > 27 && m < .2);
  const nm = instanced(pineGeo(), litMat({ inst: true }), pines.length);
  pines.forEach((o, i) => { const s = .8 + rand() * .8; nm.setMatrixAt(i, place(_M, o.th, o.z, o.h - .2, rand() * 6.283, s, s * (1 + rand() * .5), s)); setTint(nm, i, [0x2f6b4f, 0x3a7a55, 0x285e4a][(rand() * 3) | 0]); });
}

// ---------------------------------------------------------------- the ring railway: it runs up the wall and over your head
let trainLoco, trainCars;
function buildRailway() {
  const b = new Builder();
  b.add(new THREE.TorusGeometry(RT + .45, .45, 4, 220), TM(0, 0, ZT, 0, 0, 0, 1, 1, 3.4), 0x8a7f72);
  for (const dz of [-.75, .75]) b.add(new THREE.TorusGeometry(RT - .08, .1, 5, 220), TM(0, 0, ZT + dz), 0x3c3c44);
  for (let i = 0; i < 72; i++) {
    const th = i / 72 * Math.PI * 2 - Math.PI, g = groundAt(th * R, ZT), len = 13 - g + 1.5;
    b.add(new THREE.CylinderGeometry(.5, .75, len, 7), place(new THREE.Matrix4(), th, ZT, g - 1 + len / 2), 0xa3988a);
  }
  const m = new THREE.Mesh(b.build(), litMat({ perVertex: true })); m.frustumCulled = false; scene.add(m);

  const car = (loco) => {
    const c = new Builder(), glass = 0xffc46b;
    c.add(new THREE.BoxGeometry(2.1, .5, 5.8), TM(0, .55, 0), 0x2c2c34);
    for (const z of [-2, 2]) for (const x of [-1.05, 1.05]) c.add(new THREE.CylinderGeometry(.42, .42, .22, 10), TM(x, .42, z, 0, 0, Math.PI / 2), 0x1e1e24);
    if (loco) {
      c.add(new THREE.BoxGeometry(2.3, 2.3, 2.4), TM(0, 1.95, -1.7), 0xffffff, 1);
      c.add(new THREE.BoxGeometry(2.5, .22, 2.7), TM(0, 3.2, -1.7), 0x2c2c34);
      c.add(new THREE.CylinderGeometry(.95, .95, 3.6, 14), TM(0, 1.75, 1.2, Math.PI / 2, 0, 0), 0xffffff, 1);
      c.add(new THREE.CylinderGeometry(.34, .26, 1.1, 10), TM(0, 3.05, 2.2), 0x2c2c34);
      c.add(new THREE.SphereGeometry(.36, 10, 8), TM(0, 1.9, 3.05), 0xfff0c0, 0, 1);
      for (const x of [-1.17, 1.17]) c.add(new THREE.BoxGeometry(.06, .8, 1.2), TM(x, 2.3, -1.7), glass, 0, 1);
    } else {
      c.add(new THREE.BoxGeometry(2.3, 2.1, 6), TM(0, 1.85, 0), 0xffffff, 1);
      c.add(new THREE.BoxGeometry(2.5, .2, 6.2), TM(0, 3, 0), 0xf3e7cf); c.add(new THREE.BoxGeometry(1.5, .22, 6.2), TM(0, 3.2, 0), 0xf3e7cf);
      for (const x of [-1.17, 1.17]) for (let i = 0; i < 4; i++) c.add(new THREE.BoxGeometry(.06, .8, .95), TM(x, 2.15, -2.1 + i * 1.4), glass, 0, 1);
    }
    return c.build();
  };
  trainLoco = instanced(car(true), litMat({ inst: true }), 1); setTint(trainLoco, 0, 0xc8382e);
  trainCars = instanced(car(false), litMat({ inst: true }), 6); [0x2a7f7a, 0xe9b44c, 0x2a7f7a, 0xc8382e, 0xe9b44c, 0x2a7f7a].forEach((c, i) => setTint(trainCars, i, c));
}
function moveTrain(t) {
  const a0 = t * .1;
  for (let i = 0; i < 7; i++) {
    const a = a0 - i * .0655, s = Math.sin(a), c = Math.cos(a), e = _M.elements;       // X = -axis, Y = inward, Z = along the track
    e[0] = 0; e[1] = 0; e[2] = -1; e[3] = 0; e[4] = -s; e[5] = c; e[6] = 0; e[7] = 0; e[8] = c; e[9] = s; e[10] = 0; e[11] = 0; e[12] = RT * s; e[13] = -RT * c; e[14] = ZT; e[15] = 1;
    (i ? trainCars : trainLoco).setMatrixAt(i ? i - 1 : 0, _M);
  }
  trainLoco.instanceMatrix.needsUpdate = trainCars.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------- the whale, with a garden on its back
let whale; const whaleP = new THREE.Vector3();
function buildWhale() {
  const NS = 44, NA = 22, P = [], rAt = s => .112 * (s < .3 ? Math.sqrt(1 - Math.pow(1 - s / .3, 2.6)) : 1 - .93 * Math.pow((s - .3) / .7, 1.35)) + .004;
  const b = new Builder(), back = col(0x3a6590), belly = col(0xe3e7df), tmp = new THREE.Color();
  for (let i = 0; i <= NS; i++) { const row = []; for (let j = 0; j <= NA; j++) { const s = i / NS, a = j / NA * Math.PI * 2, r = rAt(s); row.push([Math.cos(a) * r * 1.12, Math.sin(a) * r * (Math.sin(a) > 0 ? .86 : 1), .5 - s]); } P.push(row); }
  const quads = []; for (let i = 0; i < NS; i++) for (let j = 0; j < NA; j++) quads.push(P[i][j], P[i + 1][j], P[i][j + 1], P[i][j + 1], P[i + 1][j], P[i + 1][j + 1]);
  const body = tris(quads);
  { // smooth normals round the body
    const pa = body.attributes.position, na = body.attributes.normal;
    for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), l = Math.hypot(x / 1.12, y) || 1; na.setXYZ(i, x / 1.12 / l, y / l, .12); }
  }
  const skin = (x, y, z) => { const s = .5 - z, up = smooth(-.035, .02, y), groove = y < -.01 && s < .58 ? .82 + .18 * Math.sign(Math.sin(Math.atan2(y, x) * 26)) : 1; tmp.copy(belly).lerp(back, up); return { s, k: 1, c: tmp, g: groove }; };
  // body: colour by height, written straight into the builder
  { const g = body, Pp = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < Pp.count; i++) { const x = Pp.getX(i), y = Pp.getY(i), z = Pp.getZ(i), o = skin(x, y, z); b.p.push(x, y, z); b.n.push(N.getX(i), N.getY(i), N.getZ(i)); b.c.push(o.c.r * o.g, o.c.g * o.g, o.c.b * o.g, 0); b.f.push(0, o.s); } }
  const sAt = (x, y, z) => ({ s: clamp(.5 - z, 0, 1) });
  for (const sx of [-1, 1]) {
    b.add(new THREE.SphereGeometry(1, 12, 8), MM(TM(sx * .09, .004, -.535, 0, sx * .5, 0), TM(0, 0, 0, 0, 0, 0, .095, .008, .045)), 0x2a4464, 0, 0, sAt);
    b.add(new THREE.SphereGeometry(1, 12, 8), MM(TM(sx * .135, -.05, .16, 0, sx * .55, sx * -.35), TM(0, 0, 0, 0, 0, 0, .03, .007, .1)), 0x2a4464, 0, 0, sAt);
    b.add(new THREE.SphereGeometry(.007, 8, 6), TM(sx * .107, -.012, .33), 0x0b0f18, 0, 0, sAt);
  }
  // the garden: a lawn, trees, a small house with its lamps lit
  b.add(new THREE.SphereGeometry(1, 14, 8), TM(0, .088, .1, 0, 0, 0, .075, .012, .17), 0x6aa84f, 0, 0, sAt);
  for (const [x, z, s, c] of [[-.03, .2, 1, 0x3f8a45], [.035, .16, .8, 0xf29ac0], [-.02, .06, 1.1, 0x4f9a4a], [.04, .0, .9, 0xf2c94c], [0, -.05, 1.2, 0x2f7a48], [-.045, .12, .7, 0xe8563a]]) {
    b.add(new THREE.CylinderGeometry(.003, .004, .03 * s, 5), TM(x, .1 + .015 * s, z), 0x6e4b33, 0, 0, sAt);
    b.add(new THREE.IcosahedronGeometry(.02 * s, 1), TM(x, .1 + .04 * s, z), c, 0, 0, sAt);
  }
  b.add(new THREE.BoxGeometry(.035, .022, .03), TM(.005, .108, .115), 0xf3e7cf, 0, 0, sAt);
  b.add(new THREE.ConeGeometry(.032, .02, 4), TM(.005, .129, .115, 0, Math.PI / 4, 0), 0xb5533c, 0, 0, sAt);
  for (const z of [.1, .13]) b.add(new THREE.BoxGeometry(.037, .008, .007), TM(.005, .108, z), 0xffb85a, 0, 1, sAt);
  whale = new THREE.Mesh(b.build(), litMat({ both: true, swim: [.03, 4.2, 1.3, .02], axis: [0, 1, 0] }));
  whale.matrixAutoUpdate = false; whale.frustumCulled = false; scene.add(whale);
}
const whalePath = (t, out) => { const a = 1.9 + t * .03, rho = 38 + 9 * Math.sin(t * .047); return out.set(Math.sin(a) * rho, -Math.cos(a) * rho, 300 * Math.sin(t * .019 + 1.2)); };

// ---------------------------------------------------------------- koi that swim through the air
let koi; const schools = [], fish = [];
function buildKoi() {
  const b = new Builder(), fin = (pts, t = .85) => b.add(tris(pts), null, 0xffffff, t, 0, (x, y, z) => ({ s: smooth(1.8, -3, z), k: .95 }));
  b.add(new THREE.SphereGeometry(1, 16, 12), TM(0, 0, 0, 0, 0, 0, .5, .62, 2), 0xffffff, 0, 0,
    (x, y, z) => ({ s: smooth(1.8, -3.3, z), t: Math.min(1, smooth(.42, .58, .5 + .5 * simplex(x * 1.9 + 3, y * 1.4, z * .9)) * smooth(-.5, -.1, y) + (y > .3 ? .35 : 0)), k: .82 + .18 * smooth(-.5, .3, y) }));
  fin([[0, 0, -1.6], [0, .12, -2.4], [0, .78, -3], [0, 0, -1.6], [0, -.78, -3], [0, -.12, -2.4]]);
  fin([[0, .52, .6], [0, .5, -.9], [0, .86, -.35]]);
  for (const s of [-1, 1]) fin([[s * .38, -.25, .95], [s * .42, -.25, .45], [s * .95, -.42, .4]], .6);
  for (const s of [-1, 1]) b.add(new THREE.SphereGeometry(.09, 8, 6), TM(s * .33, .12, 1.45), 0x101018);
  const defs = [{ a0: .2, w: .11, r0: 56, r1: 20, wr: .21, z0: -170, z1: 190, wz: .043, p: 0, n: 38, c: [0xf26b21, 0xf26b21, 0xe8361f, 0xf2b632, 0xffffff] },
    { a0: 2.6, w: -.09, r0: 48, r1: 24, wr: .17, z0: 120, z1: 230, wz: .037, p: 2, n: 34, c: [0xe8361f, 0xf26b21, 0x23232b, 0xffffff] },
    { a0: -1.9, w: .13, r0: 70, r1: 16, wr: .25, z0: 0, z1: 330, wz: .029, p: 4, n: 30, c: [0xf2b632, 0xf26b21, 0xffffff, 0x2a5fa8] }];
  defs.forEach(d => { schools.push(d); for (let i = 0; i < d.n; i++) fish.push({ s: d, lag: i * .13 + rand() * .2, off: new THREE.Vector3(rand() - .5, rand() - .5, rand() - .5).multiplyScalar(15), size: i === 0 ? 3.2 : .8 + rand() * rand() * 1.9 }); });
  koi = instanced(b.build(), litMat({ inst: true, both: true, soft: .4, swim: [.5, 3.2, 5, .22] }), fish.length);
  fish.forEach((f, i) => setTint(koi, i, f.s.c[(rand() * f.s.c.length) | 0]));
}
const koiPath = (s, t, out) => { const a = s.a0 + t * s.w, rho = s.r0 + s.r1 * Math.sin(t * s.wr + s.p); return out.set(Math.sin(a) * rho, -Math.cos(a) * rho, s.z0 + s.z1 * Math.sin(t * s.wz + s.p * 2)); };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
function moveCreatures(t) {
  fish.forEach((f, i) => { koiPath(f.s, t - f.lag, _a).add(f.off); koiPath(f.s, t - f.lag + .08, _b).add(f.off).sub(_a); basisM(_M, _a, _b, inward(_a, _c), f.size); koi.setMatrixAt(i, _M); });
  koi.instanceMatrix.needsUpdate = true;
  whalePath(t, whaleP); whalePath(t + .2, _b).sub(whaleP); basisM(whale.matrix, whaleP, _b, inward(whaleP, _c), 70);
  clouds.forEach((c, i) => { const a = c.a + t * c.w; _a.set(Math.sin(a) * c.rho, -Math.cos(a) * c.rho, c.z + 20 * Math.sin(t * .02 + c.a)); basisM(_M, _a, _b.set(Math.cos(a), Math.sin(a), 0), inward(_a, _c), c.s); cloudMesh.setMatrixAt(i, _M); });
  cloudMesh.instanceMatrix.needsUpdate = true;
}
let cloudMesh; const clouds = [];
function buildClouds() {
  for (let i = 0; i < (small ? 16 : 28); i++) clouds.push({ a: rand() * 6.283, w: (.008 + rand() * .012) * (rand() < .5 ? -1 : 1), rho: 50 + rand() * 30, z: (rand() * 2 - 1) * (HL - 50), s: .7 + rand() * 1.1 });
  cloudMesh = instanced(cloudGeo(), litMat({ inst: true, soft: .8 }), clouds.length);
}

// ---------------------------------------------------------------- kites
function kiteGeo(tintable) {
  const b = new Builder(), N = [0, 0, 1.7], Lf = [-1.45, 0, .15], Rg = [1.45, 0, .15], T = [0, 0, -1.5], Cn = [0, .28, .2];
  const panel = (pts, c, t) => b.add(tris(pts), null, c, tintable ? t : 0);
  panel([N, Cn, Lf], tintable ? 0xffffff : 0xe2432b, 1); panel([N, Rg, Cn], tintable ? 0xffffff : 0xf6e9cf, .15);
  panel([Lf, Cn, T], tintable ? 0xffffff : 0xf6e9cf, .15); panel([Cn, Rg, T], tintable ? 0xffffff : 0x25407a, 1);
  b.add(new THREE.BoxGeometry(.06, .06, 3.2), TM(0, .17, .1, -.09, 0, 0), 0x2a2018); b.add(new THREE.BoxGeometry(2.9, .06, .06), TM(0, .14, .17), 0x2a2018);
  if (!tintable) for (const s of [-1, 1]) { b.add(new THREE.CylinderGeometry(.21, .21, .03, 16), TM(s * .42, .15, .78, -.12, 0, s * .2), 0xffffff); b.add(new THREE.CylinderGeometry(.1, .1, .04, 12), TM(s * .42, .17, .83, -.12, 0, s * .2), 0x15151c); }
  return b.build();
}
let strings, stringPos, tethered; const flyers = [];
function buildTethered() {
  villages.forEach((v, i) => { for (let k = 0; k < 2; k++) flyers.push({ u: v.u + (rand() - .5) * 30, z: v.z + (rand() - .5) * 30, hk: 30 + rand() * 26, ph: rand() * 6.283, i }); });
  flyers.forEach(f => { f.h = groundAt(f.u, f.z) + 1.5; });
  tethered = instanced(kiteGeo(true), litMat({ inst: true, both: true, soft: .65 }), flyers.length);
  flyers.forEach((f, i) => setTint(tethered, i, [0xe2432b, 0xf2b632, 0x2a7f7a, 0xe87fae, 0x25407a, 0xf26b21][i % 6]));
  stringPos = new Float32Array(flyers.length * 10 * 2 * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(stringPos, 3));
  strings = new THREE.LineSegments(g, lineMat(0xfff6e4, .5)); strings.frustumCulled = false; scene.add(strings);
}
function lineMat(hex, a) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, uCol: { value: col(hex) }, uA: { value: a } }, transparent: true, depthWrite: false,
    vertexShader: `${G_HEAD}${G_BEND} varying vec3 vBp; void main(){ vBp=tubeBend(position); gl_Position=projectionMatrix*viewMatrix*vec4(vBp,1.); }`,
    fragmentShader: `${G_HEAD}${G_LIGHT} uniform vec3 uCol; uniform float uA; varying vec3 vBp; void main(){ gl_FragColor=vec4(uCol*(uSkyAmb+uSun*.6),uA*(1.-fogAmt(vBp))); ${G_OUT} }` });
}
function moveTethered(t) {
  let o = 0;
  flyers.forEach((f, i) => {
    const th = (f.u + 5 * Math.sin(t * .31 + f.ph)) / R, hk = f.hk + 3 * Math.sin(t * .7 + f.ph * 2), zk = f.z - 16 + 4 * Math.sin(t * .23 + f.ph);
    tubeP(f.u / R, f.z, f.h, _a); tubeP(th, zk, hk, _b); inward(_b, _c);
    basisM(_M, _b, _d.copy(_c).multiplyScalar(.85).add(_x.set(0, 0, -.5)), _y.set(0, 0, 1), 1.7); tethered.setMatrixAt(i, _M);
    let px = _a.x, py = _a.y, pz = _a.z;
    for (let k = 1; k <= 10; k++) { const s = k / 10, sag = Math.sin(s * Math.PI) * 5, x = lerp(_a.x, _b.x, s) - _c.x * sag, y = lerp(_a.y, _b.y, s) - _c.y * sag, z = lerp(_a.z, _b.z, s) + sag * .8; stringPos.set([px, py, pz, x, y, z], o); o += 6; px = x; py = y; pz = z; }
  });
  tethered.instanceMatrix.needsUpdate = true; strings.geometry.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------- glowing dots: lantern halos, fireflies, fireworks
function dots(n, { glow = 1, nightOnly = false } = {}) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), c = new Float32Array(n * 4), size = new Float32Array(n);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(c, 4)); g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({ uniforms: { ...U, uPx: { value: 500 }, uGlow: { value: glow }, uNightOnly: { value: nightOnly ? 1 : 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `${G_HEAD}${G_BEND} attribute vec4 aCol; attribute float aSize; uniform float uPx; varying vec4 vC;
      void main(){ vec3 bp=tubeBend(position); vec4 mv=viewMatrix*vec4(bp,1.); gl_Position=projectionMatrix*mv; float d=length(mv.xyz);
        float tw=aCol.a>0.?.5+.5*sin(uTime*2.3+aCol.a*50.):1.; gl_PointSize=aSize*uPx*(.6+.4*tw)/max(-mv.z,1.); vC=vec4(aCol.rgb,tw*exp(-uFogD*uFogD*d*d*.6)); }`,
    fragmentShader: `${G_HEAD} uniform float uGlow,uNightOnly; varying vec4 vC;
      void main(){ float a=smoothstep(.5,0.,length(gl_PointCoord-.5)); a*=a; gl_FragColor=vec4(vC.rgb*a*vC.a*uGlow*mix(1.,1.-uDay*.9,uNightOnly),1.); ${G_OUT} }` });
  const p = new THREE.Points(g, mat); p.frustumCulled = false; scene.add(p);
  return { p, pos, c, size, mat, dirty() { g.attributes.position.needsUpdate = g.attributes.aCol.needsUpdate = g.attributes.aSize.needsUpdate = true; } };
}
let flies, sparks, windows; const sparkV = [], SPARKS = 2600; let sparkI = 0;
function buildDots() {
  const n = small ? 700 : 1600; flies = dots(n, { glow: 1.5, nightOnly: true });
  for (let i = 0, t = 0; i < n && t < n * 20; t++) { const th = (rand() * 2 - 1) * Math.PI, z = (rand() * 2 - 1) * (HL - 8), g = groundAt(th * R, z); if (g < .2) continue; tubeP(th, z, g + .6 + rand() * 5, _a); flies.pos.set([_a.x, _a.y, _a.z], i * 3); flies.c.set([.75, 1, .45, .02 + rand()], i * 4); flies.size[i] = .5 + rand() * .7; i++; }
  flies.dirty();
  windows = dots(houses.length, { glow: 1.1, nightOnly: true });
  houses.forEach((o, i) => { tubeP(o.u / R, o.z, o.h + 1.6, _a); windows.pos.set([_a.x, _a.y, _a.z], i * 3); windows.c.set([1, .66, .3, 0], i * 4); windows.size[i] = 11; }); windows.dirty();
  sparks = dots(SPARKS, { glow: 2.2 }); for (let i = 0; i < SPARKS; i++) sparkV.push({ v: new THREE.Vector3(), life: 0, max: 1, s: 1 });
}
function burst(p, hex, n = 60, speed = 16) {
  const c = col(hex);
  for (let i = 0; i < n; i++) {
    const k = sparkI = (sparkI + 1) % SPARKS, s = sparkV[k], a = rand() * 6.283, y = rand() * 2 - 1, q = Math.sqrt(1 - y * y);
    s.v.set(Math.cos(a) * q, y, Math.sin(a) * q).multiplyScalar(speed * (.55 + rand() * .45)); s.life = s.max = 1.1 + rand() * 1.1; s.s = .8 + rand() * 1.2;
    sparks.pos.set([p.x, p.y, p.z], k * 3); sparks.c.set([c.r, c.g, c.b, 0], k * 4);
  }
}
function moveSparks(dt) {
  for (let k = 0; k < SPARKS; k++) { const s = sparkV[k]; if (s.life <= 0) { sparks.size[k] = 0; continue; } s.life -= dt; s.v.multiplyScalar(1 - dt * 1.6);
    const o = k * 3; sparks.pos[o] += s.v.x * dt; sparks.pos[o + 1] += s.v.y * dt; sparks.pos[o + 2] += s.v.z * dt; sparks.size[k] = s.s * 1.8 * clamp(s.life / s.max * 1.6, 0, 1); }
  sparks.dirty();
}

// ---------------------------------------------------------------- lanterns to gather
const FESTIVE = [0xffb14a, 0xff7a6b, 0x8fe3c0, 0x8fc7ff, 0xffd86b, 0xf7a1d0];
function lanternGeo() {
  const b = new Builder();
  b.add(new THREE.SphereGeometry(1, 14, 10), TM(0, 0, 0, 0, 0, 0, .8, 1, .8), 0xffffff, 1, 1, (x, y, z) => ({ k: .72 + .28 * Math.abs(Math.sin(Math.atan2(z, x) * 5)) }));
  for (const y of [-.95, .95]) b.add(new THREE.CylinderGeometry(.42, .42, .22, 10), TM(0, y, 0), 0x3a2418);
  b.add(new THREE.CylinderGeometry(.05, .02, .9, 5), TM(0, -1.5, 0), 0xe2432b);
  return b.build();
}
const lanterns = []; let lanternMesh, halos, got = 0;
function buildLanterns() {
  const add = (th, z, h, set) => lanterns.push({ p: tubeP(th, z, Math.max(h, groundAt(th * R, z) + 8), new THREE.Vector3()), set, taken: false, ph: rand() * 6.283 });
  for (let i = 0; i < 6; i++) { const z = -262 + i * 24; add(riverU(z) / R, z, 13 + i * 1.5, 0); }                         // up the river from where you start
  for (let i = 0; i < 6; i++) add(-.9 + i * .45, -110 + i * 30, R - 46, 1);                                                // a slow turn through the middle of the sky
  for (let i = 0; i < 6; i++) add(.35 + i * .17, ZT - 60 + i * 24, 22, 2);                                                 // across the railway, climbing the wall
  for (let i = 0; i < 6; i++) add(Math.PI - .25 + i * .1, 150 + i * 28, 24, 3);                                             // along the land overhead
  for (let i = 0; i < 6; i++) add(Math.PI + i * .3, 280 + i * 19, R - 62 + i * 4, 4);                                      // a slow turn into the light
  for (let i = 0; i < 6; i++) add(-1.2 + i * .3, -290 - i * 17, R - 50 + i * 4, 5);                                        // rising towards the eye
  for (let i = 0; i < 6; i++) add((MTN[0].u + Math.sin(i * 1.2) * 10) / R, MTN[0].z - 50 + i * 20, 62, 0);              // weaving over the tall mountain
  for (let i = 0; i < 6; i++) add(-1.3, 20 + i * 22, 26 + i * 9, 1);                                                       // a long climb off the far bank
  lanternMesh = instanced(lanternGeo(), litMat({ inst: true, glow: [1.15, 1.5] }), LANTERNS * 2);
  for (let i = 0; i < LANTERNS * 2; i++) lanternMesh.setMatrixAt(i, _M.makeScale(0, 0, 0));
  halos = dots(LANTERNS, { glow: .55 });
  lanterns.forEach((l, i) => { const c = FESTIVE[l.set % FESTIVE.length]; l.c = c; setTint(lanternMesh, i, c); setTint(lanternMesh, LANTERNS + i, c); const k = col(c); halos.pos.set([l.p.x, l.p.y, l.p.z], i * 3); halos.c.set([k.r, k.g, k.b, 0], i * 4); halos.size[i] = 9; });
  halos.dirty();
}

// ---------------------------------------------------------------- the two ends of the tube
let eyeMat, lensMat, skyDome;
function buildEnds() {
  const vs = `${G_HEAD} varying vec2 vP; varying vec3 vW; void main(){ vP=position.xy/TR; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
  const fogTail = `float fg=1.-exp(-uFogD*uFogD*dot(vW-cameraPosition,vW-cameraPosition)*.3);`;
  eyeMat = new THREE.ShaderMaterial({ uniforms: { ...U, uBlink: { value: 1 }, uPupil: { value: .1 }, uLook: { value: new THREE.Vector2() }, uCap: { value: 0 } }, transparent: true, vertexShader: vs,
    fragmentShader: `${G_HEAD}${G_NOISE} uniform float uBlink,uPupil,uCap; uniform vec2 uLook; varying vec2 vP; varying vec3 vW;
      void main(){
        vec2 p=vP; float night=1.-uDay,rr=length(p);
        vec3 fur=mix(C(.86,.52,.18),C(.98,.76,.42),fbm(vec2(p.x*2.2+fbm(p*3.)*1.2,p.y*9.)));
        fur=mix(fur,C(.55,.27,.08),smoothstep(.52,.72,fbm(vec2(p.x*1.5+3.,p.y*7.+fbm(p*2.)*2.))));
        fur*=.72+.5*vn(vec2(atan(p.y,p.x)*46.,rr*34.));
        float open=1.-uBlink,xx=p.x/.9,k=max(1.-xx*xx,0.);
        float top=.6*open*pow(k,.7),bot=-.47*open*pow(k,.82);
        float inEye=smoothstep(0.,.012,top-p.y)*smoothstep(0.,.012,p.y-bot)*step(abs(xx),1.);
        float rim=1.-smoothstep(0.,.075,max(p.y-top,bot-p.y));
        fur=mix(fur,C(.10,.05,.03),rim*.92);
        vec2 q=p-uLook*.13; float ir=length(q),a=atan(q.y,q.x),fib=fbm(vec2(a*9.,ir*3.5));
        vec3 iris=mix(C(.74,.82,.26),C(.95,.62,.10),smoothstep(.10,.58,ir+fib*.18));
        iris=mix(iris,C(.30,.16,.04),smoothstep(.62,.80,ir)); iris*=.62+.75*fib;
        iris=mix(iris,C(.82,.76,.66),smoothstep(.80,.84,ir));
        float pm=1.-smoothstep(.82,1.06,pow(abs(q.x)/uPupil,2.)+pow(abs(q.y)/.47,2.));
        vec3 pupil=mix(C(.02,.02,.05),vec3(.45,1.,.45)*1.6,night*.75*smoothstep(.55,0.,ir));
        vec3 eye=mix(iris,pupil,pm)*mix(.38,1.,smoothstep(0.,.24,top-p.y));
        vec3 lit=uSun*.62+uSkyAmb*.95;
        eye=eye*lit+iris*(1.-pm)*night*.45;
        eye+=(smoothstep(.085,.03,length(q-vec2(-.21,.24)))*.95+smoothstep(.035,.01,length(q-vec2(.17,-.13)))*.6)*(.25+.75*uDay)*vec3(1.,.97,.9);
        vec3 c=mix(fur*lit,eye,inEye);
        ${fogTail}
        gl_FragColor=vec4(mix(c,uFogCol,fg),uCap);
        ${G_OUT}
      }` });
  const eye = new THREE.Mesh(new THREE.CircleGeometry(R + 1, 96), eyeMat); eye.position.z = -HL; eye.frustumCulled = false; scene.add(eye);
  lensMat = new THREE.ShaderMaterial({ uniforms: { ...U, uCap: { value: 0 } }, transparent: true, vertexShader: vs,
    fragmentShader: `${G_HEAD}${G_NOISE} uniform float uCap; varying vec2 vP; varying vec3 vW;
      vec3 pal(float t){ return .56+.44*cos(6.2832*(vec3(1.,.8,.6)*t+vec3(0.,.18,.42))); }
      void main(){
        vec2 p=vP; float r=length(p),seg=6.2832/12.,a=abs(mod(atan(p.y,p.x)+uTime*.03,seg)-seg*.5);
        vec2 k=vec2(cos(a),sin(a))*r*4.4+vec2(uTime*.045,-uTime*.03),i=floor(k),f=fract(k),id=i; float d1=9.,d2=9.;
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)),o=vec2(hash(i+g),hash(i+g+31.7)); float d=length(g+o-f); if(d<d1){ d2=d1; d1=d; id=i+g; } else if(d<d2) d2=d; }
        vec3 glass=pal(hash(id)*.9+uTime*.012);
        vec3 dayc=glass*glass*1.25+vec3(1.5,1.2,.8)*smoothstep(.42,0.,r)*1.3;
        vec3 nightc=mix(glass,vec3(.35,.5,1.),.72)*.5+vec3(.5,.65,1.)*smoothstep(.5,0.,r)*.6;
        vec3 c=mix(nightc,dayc,uDay)*mix(.22,1.,smoothstep(.03,.11,d2-d1));
        c=mix(c,C(.30,.21,.11)*(uSkyAmb+uSun*.3),smoothstep(.93,.95,r));
        ${fogTail}
        gl_FragColor=vec4(mix(c,uFogGlow,fg*.4),uCap);
        ${G_OUT}
      }` });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(R + 1, 96), lensMat); lens.position.z = HL; lens.rotation.y = Math.PI; lens.frustumCulled = false; scene.add(lens);
  // a sky for the few seconds while the valley still lies flat
  skyDome = new THREE.Mesh(new THREE.SphereGeometry(2200, 24, 16), new THREE.ShaderMaterial({ uniforms: { ...U }, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`,
    fragmentShader: `${G_HEAD}${G_LIGHT} varying vec3 vD; void main(){ vec3 d=normalize(vD); gl_FragColor=vec4(mix(skyCol(d),uSkyAmb*1.6,smoothstep(0.,.7,d.y)*.6),1.); ${G_OUT} }` }));
  skyDome.renderOrder = -1; skyDome.frustumCulled = false; scene.add(skyDome);
}

// ---------------------------------------------------------------- your kite
const player = { pos: new THREE.Vector3(), fwd: new THREE.Vector3(0, 0, 1), up: new THREE.Vector3(0, 1, 0), speed: 26, bank: 0, auto: true, yaw: 0, pitch: 0, base: 0, dir: 1, pin: false };
let kite, ribbons = [], chain = [], chainLine, chainPos;
function ribbon(c0, c1, n) {
  const pos = new Float32Array(n * 2 * 3), cc = [], fx = new Float32Array(n * 4), idx = [], a = col(c0), b = col(c1), t = new THREE.Color();
  for (let i = 0; i < n; i++) { t.copy(a).lerp(b, i / (n - 1)); cc.push(t.r, t.g, t.b, 0, t.r, t.g, t.b, 0); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
  g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(cc), 4)); g.setAttribute('aFx', new THREE.BufferAttribute(fx, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, litMat({ both: true, perVertex: true, soft: .5 })); m.frustumCulled = false; scene.add(m);
  return { g, pos, n, nodes: Array.from({ length: n }, () => new THREE.Vector3()) };
}
function buildPlayer() {
  kite = new THREE.Mesh(kiteGeo(false), litMat({ both: true, soft: .6 })); kite.matrixAutoUpdate = false; kite.frustumCulled = false; scene.add(kite);
  ribbons = [ribbon(0xe2432b, 0xf2b632, 40), ribbon(0x25407a, 0x6fc3e8, 40)];
  chain = Array.from({ length: LANTERNS + 1 }, () => new THREE.Vector3());
  chainPos = new Float32Array((LANTERNS + 1) * 3); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(chainPos, 3));
  chainLine = new THREE.Line(g, lineMat(0xfff6e4, .7)); chainLine.frustumCulled = false; scene.add(chainLine);
  resetPlayer();
}
const trail = () => { for (const r of ribbons) r.nodes.forEach((n, i) => n.copy(player.pos).addScaledVector(player.fwd, -2.3 - i * .5)); chain.forEach((n, i) => n.copy(player.pos).addScaledVector(player.fwd, -2.4 - i * 1.9)); };
function resetPlayer() {
  const z = -312; tubeP(riverU(z) / R, z, 15, player.pos); player.fwd.set(0, 0, 1); player.yaw = player.pitch = player.base = 0; player.dir = 1; inward(player.pos, player.up);
  trail();
  camPos.copy(player.pos).addScaledVector(player.fwd, -12).addScaledVector(player.up, 4); camUp.copy(player.up);
}
const input = { mx: 0, my: 0, kx: 0, ky: 0, boost: false, touch: null, last: -99, over: false, keys: new Set() };
const camPos = new THREE.Vector3(), camUp = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3(), upV = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
const turnAround = () => { player.dir = -player.dir; player.base += Math.PI; };
const wrapPi = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
function movePlayer(dt, t) {
  // The pointer says where to head, not how fast to turn: in the middle the kite flies straight along the valley,
  // and a pointer left lying anywhere gives a steady course, never a spin.
  const p = player, curve = v => { const a = Math.abs(v); return a < .1 ? 0 : Math.sign(v) * Math.pow((a - .1) / .9, 1.4); };
  const sx = clamp(curve(input.mx) + input.kx, -1, 1), sy = clamp(-curve(input.my) + input.ky, -1, 1);
  p.auto = !input.over && t - input.last > 9;
  inward(p.pos, tmp); const rho = Math.hypot(p.pos.x, p.pos.y), th = Math.atan2(p.pos.x, -p.pos.y);
  if (rho > 12) p.up.lerp(tmp, 1 - Math.exp(-dt * 2.6)).normalize();
  const edge = HL - 64; if ((p.pos.z > edge && p.dir > 0) || (p.pos.z < -edge && p.dir < 0)) turnAround();
  let yawWant, pitchWant;
  if (p.auto) {                  // left alone, it follows the river up and down the valley
    const zA = clamp(p.pos.z + 45 * p.dir, -HL, HL), e = wrapPi(riverU(zA) / R - th), over = R - rho - groundAt(th * R, p.pos.z);
    yawWant = p.base - p.dir * clamp(e * rho / 45, -.6, .6); pitchWant = clamp((18 + 5 * Math.sin(t * .23) - over) / 40, -.35, .35);
  } else { yawWant = p.base + sx * .95 * clamp(rho / 45, .45, 1); pitchWant = sy * .6; }
  if (pitchWant > 0) pitchWant *= smooth(14, 26, rho);   // no climbing through the axis: up would swap sides
  // look ahead for a hillside
  tmp2.copy(p.pos).addScaledVector(p.fwd, 26); const hA = R - Math.hypot(tmp2.x, tmp2.y), gA = groundAt(Math.atan2(tmp2.x, -tmp2.y) * R, clamp(tmp2.z, -HL, HL));
  pitchWant = Math.max(pitchWant, clamp((gA + 7 - hA) / 14, 0, .55), clamp((6 - (R - rho - groundAt(th * R, p.pos.z))) / 10, -.6, .5));   // and never lower than a little above the ground
  if (!p.pin) { p.yaw += clamp((yawWant - p.yaw) * 2.2, -1, 1) * dt; p.pitch += clamp((pitchWant - p.pitch) * 2.6, -.8, .8) * dt; }
  const cy = Math.cos(p.yaw), sn = Math.sin(p.yaw), cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
  p.fwd.set(-p.up.y * sn * cp + p.up.x * sp, p.up.x * sn * cp + p.up.y * sp, cy * cp).normalize();
  const want = input.boost && !p.auto ? 44 : p.auto ? 20 : 26; p.speed = lerp(p.speed, want, 1 - Math.exp(-dt * 2));
  p.pos.addScaledVector(p.fwd, p.speed * dt); p.pos.z = clamp(p.pos.z, -HL + 9, HL - 9);
  const r2 = Math.hypot(p.pos.x, p.pos.y), g = groundAt(Math.atan2(p.pos.x, -p.pos.y) * R, p.pos.z), maxR = R - g - 2.6;
  if (r2 > maxR) { p.pos.x *= maxR / r2; p.pos.y *= maxR / r2; }
  p.bank = lerp(p.bank, p.pin ? 0 : clamp((yawWant - p.yaw) * .9, -.6, .6), 1 - Math.exp(-dt * 5));

  // the kite itself
  right.crossVectors(p.fwd, p.up).normalize(); upV.crossVectors(right, p.fwd).normalize();
  tmp.copy(upV).applyAxisAngle(p.fwd, p.bank); basisM(kite.matrix, p.pos, tmp2.copy(p.fwd).addScaledVector(tmp, .62), tmp, 1.6);
  _x.setFromMatrixColumn(kite.matrix, 0).normalize(); _y.setFromMatrixColumn(kite.matrix, 1).normalize(); _d.setFromMatrixColumn(kite.matrix, 2).normalize();
  ribbons.forEach((r, k) => {
    const side = k ? 1 : -1; r.nodes[0].copy(p.pos).addScaledVector(_d, -2.3).addScaledVector(_x, side * .3);
    for (let i = 1; i < r.n; i++) { const n = r.nodes[i], q = r.nodes[i - 1]; n.addScaledVector(_x, Math.sin(t * 7 - i * .7 + k * 2) * .012 * i).addScaledVector(_y, Math.cos(t * 5.3 - i * .6 + k) * .01 * i); tmp.subVectors(n, q); const l = tmp.length() || 1; n.copy(q).addScaledVector(tmp, .5 / l); }
    for (let i = 0; i < r.n; i++) { const a = i * .3 + t * 2.4 + k * 1.7, w = .2 * (1 - i / r.n * .7); tmp.copy(_x).multiplyScalar(Math.cos(a) * w).addScaledVector(_y, Math.sin(a) * w); const n = r.nodes[i], o = i * 6;
      r.pos[o] = n.x - tmp.x; r.pos[o + 1] = n.y - tmp.y; r.pos[o + 2] = n.z - tmp.z; r.pos[o + 3] = n.x + tmp.x; r.pos[o + 4] = n.y + tmp.y; r.pos[o + 5] = n.z + tmp.z; }
    r.g.attributes.position.needsUpdate = true; r.g.computeVertexNormals();
  });
  // the string of lanterns you have gathered
  chain[0].copy(p.pos).addScaledVector(_d, -2.45); inward(p.pos, tmp2);
  chainPos.set([chain[0].x, chain[0].y, chain[0].z], 0);
  for (let i = 1; i <= got; i++) { const n = chain[i], q = chain[i - 1]; tmp.subVectors(n, q); const l = tmp.length() || 1; n.copy(q).addScaledVector(tmp, 1.9 / l);
    inward(n, _c); _a.copy(n).addScaledVector(_c, -5 * (1 - Math.exp(-i / 2.5)) + .25 * Math.sin(t * 2.2 + i * .9));
    basisM(_M, _a, _d.set(0, 0, 1), _c, .5); lanternMesh.setMatrixAt(LANTERNS + i - 1, _M); chainPos.set([_a.x, _a.y, _a.z], i * 3); }
  chainLine.geometry.setDrawRange(0, got + 1); chainLine.geometry.attributes.position.needsUpdate = true;

  // lanterns still in the air
  lanterns.forEach((l, i) => {
    if (l.taken) return;
    if (!p.auto && l.p.distanceToSquared(p.pos) < 40) { take(i); return; }
    inward(l.p, _c); _a.copy(l.p).addScaledVector(_c, Math.sin(t * 1.3 + l.ph) * .7); basisM(_M, _a, _d.set(Math.sin(t * .4 + l.ph), 0, Math.cos(t * .4 + l.ph)), _c, 1.5); lanternMesh.setMatrixAt(i, _M);
  });
  lanternMesh.instanceMatrix.needsUpdate = true;

  // camera, a little behind and above
  const boosted = smooth(26, 44, p.speed);
  const back = camera.aspect < 1 ? 1.75 : 1;
  tmp.copy(p.pos).addScaledVector(p.fwd, -(11.5 + boosted * 2) * back).addScaledVector(upV, 3.8 * back); camPos.lerp(tmp, 1 - Math.exp(-dt * 4.2));
  const cr = Math.hypot(camPos.x, camPos.y), cg = groundAt(Math.atan2(camPos.x, -camPos.y) * R, clamp(camPos.z, -HL, HL)), cm = R - cg - 1.6; if (cr > cm) { camPos.x *= cm / cr; camPos.y *= cm / cr; }
  camPos.z = clamp(camPos.z, -HL + 3, HL - 3);
  camUp.lerp(upV, 1 - Math.exp(-dt * 3)).normalize();
  camera.fov = lerp(camera.fov, 60 + boosted * 6, 1 - Math.exp(-dt * 3)); camera.updateProjectionMatrix();
  tmp.copy(p.pos).addScaledVector(p.fwd, 9).addScaledVector(upV, 2.4);
  U.uCamW.value.copy(camPos);
  if (U.uCurl.value < .9995) { bendCPU(camPos, _a); bendCPU(tmp, _b); bendCPU(_c.copy(camPos).add(camUp), _d).sub(_a).normalize(); camera.position.copy(_a); camera.up.copy(_d); camera.lookAt(_b); }
  else { camera.position.copy(camPos); camera.up.copy(camUp); camera.lookAt(tmp); }
  skyDome.position.copy(camera.position);
}
function bendCPU(v, out) { const r = R / Math.max(U.uCurl.value, .002), h = R - Math.hypot(v.x, v.y), a = Math.atan2(v.x, -v.y) * R / r, sh = Math.sin(a / 2); return out.set((r - h) * Math.sin(a), -R + h * Math.cos(a) + 2 * r * sh * sh, v.z); }

function take(i, quiet = false) {
  const l = lanterns[i]; if (l.taken) return; l.taken = true; got++;
  lanternMesh.setMatrixAt(i, _M.makeScale(0, 0, 0)); halos.size[i] = 0; halos.dirty(); chain[got].copy(l.p);
  $('count').textContent = `${got} of ${LANTERNS} lanterns`;
  if (quiet) return;
  burst(l.p, l.c, 70, 15); chime(got);
  if (got === 1) say('It follows you now. There are 47 more.');
  else if (got === LANTERNS) { say('Every lantern is lit. The valley is throwing a party.'); party = 40; slowBlink(); }
  else if (got % 12 === 0) { say(got === 12 ? 'Twelve. The cat blinked, slowly. That is a good sign.' : got === 24 ? 'Half of them. The whale is singing about it.' : 'Twelve to go. The koi are following the light.'); slowBlink(); volley(); }
}
let party = 0, nextRocket = 0;
function volley() { for (let i = 0; i < 7; i++) setTimeout(() => rocket(), i * 260); }
function rocket() { const a = rand() * 6.283, rho = 20 + rand() * 55; _a.set(Math.sin(a) * rho, -Math.cos(a) * rho, clamp(player.pos.z + player.fwd.z * 60 + (rand() - .5) * 150, -HL + 30, HL - 30)); burst(_a, FESTIVE[(rand() * FESTIVE.length) | 0], 130, 26); if (rand() < .5) boom(); }

// ---------------------------------------------------------------- the eye's manners
const eye = { blink: 1, t: -1, len: .3, next: 3, look: new THREE.Vector2(), seen: false };
function slowBlink() { eye.t = 0; eye.len = 1.7; }
function moveEye(dt, t, cap) {
  if (eye.t >= 0) { eye.t += dt; const x = eye.t / eye.len; eye.blink = x >= 1 ? 0 : Math.pow(Math.sin(x * Math.PI), eye.len > 1 ? .6 : 1); if (x >= 1) { eye.t = -1; eye.next = t + 3 + rand() * 9; } }
  else if (cap >= 1 && t > eye.next) { eye.t = 0; eye.len = .3; }
  const opening = 1 - smooth(0, 1, cap);                                                   // it opens as the tube closes
  eyeMat.uniforms.uBlink.value = Math.max(eye.blink * (cap >= 1 ? 1 : 0), opening);
  eye.look.lerp(_y.set(clamp(player.pos.x / R, -1, 1), clamp(player.pos.y / R, -1, 1), 0), 1 - Math.exp(-dt * 2)); eyeMat.uniforms.uLook.value.copy(eye.look);
  const near = 1 - smooth(60, 330, player.pos.z + HL);
  eyeMat.uniforms.uPupil.value = lerp(eyeMat.uniforms.uPupil.value, lerp(.34, .075, U.uDay.value) + near * .16, 1 - Math.exp(-dt * 2.5));
  if (!eye.seen && cap >= 1 && !player.auto && player.fwd.z < -.5 && player.pos.z < 80) { eye.seen = true; say('It has been watching the whole time.'); }
  return near;
}

// ---------------------------------------------------------------- light through the day
const STOPS = {                // night, dawn, day
  uSun: [[0x6f8fe0, .6], [0xff9a5c, 1.05], [0xfff0d4, 1.3]], uSkyAmb: [[0x2a3c86, .85], [0x9a86b8, .5], [0x8fb6e0, .44]], uGndAmb: [[0x101a3a, 1], [0x5a4038, .4], [0x6a6448, .42]],
  uFogCol: [[0x0e1a48, 1], [0xd99c8c, .85], [0xa6cde6, 1]], uFogGlow: [[0x26367a, 1], [0xffb070, 1.25], [0xffe9c0, 1.0]],
};
for (const k in STOPS) STOPS[k] = STOPS[k].map(([h, m]) => col(h).multiplyScalar(m));
let day = 0, dayWant = 0, dayTimer = 0, dayHeld = false;
function light(dt) {
  day = lerp(day, dayWant, 1 - Math.exp(-dt * .5)); if (Math.abs(day - dayWant) < .002) day = dayWant;
  U.uDay.value = day;
  for (const k in STOPS) { const [n, d, f] = STOPS[k]; day < .5 ? U[k].value.copy(n).lerp(d, day * 2) : U[k].value.copy(d).lerp(f, day * 2 - 2 + 1); }
  bloom.strength = lerp(.95, .42, day);
  flies.mat.uniforms.uGlow.value = 1.6;
}

// ---------------------------------------------------------------- sound: off until asked for
let AC = null, master, windGain, purrGain;
function soundOn() {
  if (AC) { AC.resume(); master.gain.setTargetAtTime(.55, AC.currentTime, .2); return; }
  AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = .55; master.connect(AC.destination);
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.connect(master);
  for (const [f, g] of [[98, .05], [146.8, .035], [196.5, .028], [293.2, .014]]) { const o = AC.createOscillator(), gn = AC.createGain(), l = AC.createOscillator(), lg = AC.createGain(); o.type = 'triangle'; o.frequency.value = f; gn.gain.value = g; l.frequency.value = .05 + Math.random() * .1; lg.gain.value = g * .6; l.connect(lg).connect(gn.gain); o.connect(gn).connect(lp); o.start(); l.start(); }
  const buf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const ns = AC.createBufferSource(); ns.buffer = buf; ns.loop = true; const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = .6; windGain = AC.createGain(); windGain.gain.value = 0; ns.connect(bp).connect(windGain).connect(master); ns.start();
  const po = AC.createOscillator(), pl = AC.createBiquadFilter(), pm = AC.createOscillator(), pmg = AC.createGain(); purrGain = AC.createGain(); purrGain.gain.value = 0;
  po.type = 'sawtooth'; po.frequency.value = 46; pl.type = 'lowpass'; pl.frequency.value = 170; pm.frequency.value = 23; pmg.gain.value = 0; const am = AC.createGain(); am.gain.value = .5; pm.connect(pmg).connect(am.gain); pmg.gain.value = .5; po.connect(pl).connect(am).connect(purrGain).connect(master); po.start(); pm.start();
}
const SLENDRO = [1, 1.149, 1.32, 1.516, 1.741, 2, 2.298, 2.64];
function chime(n) {
  if (!AC || AC.state !== 'running') return; const t = AC.currentTime, f = 392 * SLENDRO[[0, 2, 4, 3, 5, 4, 2, 7, 6, 4, 1, 5][n % 12]];
  const c = AC.createOscillator(), m = AC.createOscillator(), mg = AC.createGain(), g = AC.createGain(); c.frequency.value = f; m.frequency.value = f * 3.51; mg.gain.setValueAtTime(f * 1.6, t); mg.gain.exponentialRampToValueAtTime(1, t + .7);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.22, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + 2.8); m.connect(mg).connect(c.frequency); c.connect(g).connect(master); c.start(t); m.start(t); c.stop(t + 3); m.stop(t + 3);
}
function boom() {
  if (!AC || AC.state !== 'running') return; const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(38, t + .5);
  g.gain.setValueAtTime(.16, t); g.gain.exponentialRampToValueAtTime(.0001, t + .8); o.connect(g).connect(master); o.start(t); o.stop(t + .9);
}

// ---------------------------------------------------------------- page
const $ = id => document.getElementById(id);
let sayTimer = 0;
function say(text) { const el = $('say'); el.textContent = text; el.classList.add('on'); clearTimeout(sayTimer); sayTimer = setTimeout(() => el.classList.remove('on'), 5200); }
function touched(t) { input.last = t; player.pin = false; if (!document.body.classList.contains('knows')) setTimeout(() => document.body.classList.add('knows'), 7000); }
let now = 0, paused = false, soundWanted = false;
function wire() {
  const drag = 'Drag to steer the kite. Let go and it flies straight.'; if (coarse) $('hint').textContent = drag;
  canvas.addEventListener('touchstart', () => { $('hint').textContent = drag; }, { once: true, passive: true });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') { if (input.touch && input.touch.id === e.pointerId) { input.mx = clamp((e.clientX - input.touch.x) / 70, -1, 1); input.my = clamp((e.clientY - input.touch.y) / 70, -1, 1); touched(now); } return; }
    input.mx = e.clientX / innerWidth * 2 - 1; input.my = e.clientY / innerHeight * 2 - 1; input.over = true; touched(now);
  });
  canvas.addEventListener('pointerdown', e => { canvas.focus({ preventScroll: true }); if (e.pointerType === 'touch') { input.touch = { id: e.pointerId, x: e.clientX, y: e.clientY }; input.mx = input.my = 0; input.over = true; } else input.boost = true; touched(now); });
  const up = e => { if (e.pointerType === 'touch') { if (input.touch && input.touch.id === e.pointerId) { input.touch = null; input.mx = input.my = 0; input.over = false; } } else input.boost = false; };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') { input.mx = input.my = 0; input.boost = false; input.over = false; } });
  const keys = () => { const k = input.keys, on = (...n) => n.some(x => k.has(x)) ? 1 : 0; input.kx = on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA'); input.ky = on('ArrowUp', 'KeyW') - on('ArrowDown', 'KeyS'); };
  addEventListener('keydown', e => { if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return; if (/^Arrow|^Key[WASD]$|^Space$/.test(e.code)) { input.keys.add(e.code); if (e.code === 'Space') input.boost = true; keys(); touched(now); e.preventDefault(); } });
  addEventListener('keyup', e => { input.keys.delete(e.code); if (e.code === 'Space') input.boost = false; keys(); });
  addEventListener('blur', () => { input.keys.clear(); keys(); input.boost = false; });
  $('b-sound').addEventListener('click', () => { soundWanted = !soundWanted; try { if (soundWanted) soundOn(); else if (AC) master.gain.setTargetAtTime(0, AC.currentTime, .1); } catch { soundWanted = false; } $('b-sound').textContent = soundWanted ? 'Turn sound off' : 'Turn sound on'; });
  $('b-day').addEventListener('click', () => { dayWant = dayWant > .5 ? 0 : 1; dayHeld = true; dayTimer = 0; labelDay(); });
  $('b-turn').addEventListener('click', () => { turnAround(); touched(now); });
  $('b-pause').addEventListener('click', () => setPaused(!paused));
  addEventListener('resize', resize); resize();
}
const labelDay = () => { $('b-day').textContent = dayWant > .5 ? 'Make it night' : 'Make it day'; };
function setPaused(v) { paused = v; $('b-pause').textContent = paused ? 'Resume' : 'Pause'; if (!paused) document.body.classList.add('flying'); }
function resize() {
  const w = innerWidth, h = innerHeight, pr = renderer.getPixelRatio(); renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const px = h * pr / (2 * Math.tan(camera.fov * Math.PI / 360)); for (const d of [flies, sparks, halos, windows]) d.mat.uniforms.uPx.value = px;
}

// ---------------------------------------------------------------- run
let curlT = 0, last = performance.now(), frames = 0, slow = 0, acc = 0, accN = 0;
const PR_MAX = renderer.getPixelRatio();
function pace(raw) {             // every half second: too slow, render fewer pixels; comfortably fast, give some back
  acc += raw; if (++accN < 30) return; const avg = acc / accN, pr = renderer.getPixelRatio(); acc = accN = 0; let next = pr;
  if (avg > 1 / 48) next = Math.max(.6, pr * .86); else if (avg < 1 / 57 && pr < PR_MAX) next = Math.min(PR_MAX, pr * 1.06);
  if (Math.abs(next - pr) > .01) { renderer.setPixelRatio(next); resize(); }
}
function frame(ms) {
  requestAnimationFrame(frame);
  const raw = (ms - last) / 1000, dt = Math.min(raw, .05); last = ms; if (!paused && frames > 20 && raw < .5 && !Q.has('fixed')) pace(raw);
  if (paused && frames > 2) return;
  now += dt; frames++; U.uTime.value = now;
  // the valley rolls up
  curlT += dt; const curl = reduce ? 1 : smooth(1.2, 8.2, curlT), cap = reduce ? 1 : smooth(7.4, 10.5, curlT);
  U.uCurl.value = curl >= 1 ? 1 : Math.max(curl, .002); eyeMat.uniforms.uCap.value = lensMat.uniforms.uCap.value = cap;
  if (curlT > 2.6) document.body.classList.add('flying');
  if (!dayHeld) { if (curlT < 5.5) dayWant = 0; else { dayTimer += dt; const cyc = dayTimer % 190; const w = cyc < 130 ? 1 : 0; if (w !== dayWant) { dayWant = w; labelDay(); } } }
  if (curlT < 5.5 && !dayHeld) day = Math.max(day, .2);
  light(dt);
  movePlayer(dt, now); moveCreatures(now); moveTrain(now); moveTethered(now); moveSparks(dt);
  const near = moveEye(dt, now, cap);
  if (party > 0) { party -= dt; if (now > nextRocket) { nextRocket = now + .35 + rand() * .5; rocket(); } }
  else if (got === LANTERNS && day < .3 && now > nextRocket) { nextRocket = now + 2 + rand() * 3; rocket(); }
  if (AC && windGain) { windGain.gain.setTargetAtTime(.012 + smooth(20, 44, player.speed) * .07, AC.currentTime, .3); purrGain.gain.setTargetAtTime(near * .13, AC.currentTime, .4); }
  composer.render();
}
function start(saved = {}) {
  buildTerrain(); plant(); buildRailway(); buildWhale(); buildKoi(); buildClouds(); buildTethered(); buildDots(); buildLanterns(); buildEnds(); buildPlayer(); wire();
  if (Array.isArray(saved.got)) { saved.got.forEach(i => lanterns[i] && take(i, true)); if (got) { curlT = 20; dayWant = saved.night ? 0 : 1; day = dayWant; dayHeld = !!saved.night; labelDay(); } }
  if (reduce) { curlT = 20; dayWant = day = 1; setPaused(true); $('b-pause').textContent = 'Start flying'; document.body.classList.remove('flying'); }
  window.claude?.hot?.snapshot?.(() => ({ got: lanterns.map((l, i) => l.taken ? i : -1).filter(i => i >= 0), night: dayWant < .5 }));
  // for looking at the world from a script: __w.at({ th, z, h, f: [x, y, z] })
  window.__w = { U, player, input, lanterns, take, say, volley, slowBlink, whaleP, fish, koiPath, time: () => now,
    skip() { curlT = 20; }, night(v) { dayWant = v ? 0 : 1; day = dayWant; dayHeld = true; labelDay(); }, hold(v) { input.last = v ? 1e9 : -99; },
    at({ th = 0, z = 0, h = 20, f = [0, 0, 1] }) { tubeP(th, z, h, player.pos); const v = player.fwd.set(...f).normalize(), u = inward(player.pos, player.up); player.yaw = Math.atan2(u.x * v.y - u.y * v.x, v.z); player.pitch = clamp(Math.asin(clamp(v.dot(u), -1, 1)), -1.03, 1.03);
      player.dir = v.z < 0 ? -1 : 1; player.base = v.z < 0 ? Math.PI : 0; player.pin = true; trail(); camPos.copy(player.pos).addScaledVector(player.fwd, -12).addScaledVector(player.up, 4); camUp.copy(player.up); } };
  requestAnimationFrame(t => { last = t; frame(t); });
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
