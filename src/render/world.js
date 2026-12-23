// 描画の土台: 廊下・床の映り込み・人物用の照明・画面全体の仕上げ
import * as THREE from 'three';
import { asset } from '../config.js';
import { pull } from '../core/net.js';
import { Marks } from './marks.js';
import { GLTFLoader } from '../../vendor/GLTFLoader.js';

export const L = 8,
  W = 2.6,
  H = 2.75; // 廊下1区画の長さ・幅・高さ
export const U = {
  // 複数の材質で共有する値
  time: { value: 0 },
  lit: { value: new Float32Array(16).fill(1) },
  base: { value: 0 },
  tint: { value: new THREE.Color(1, 1, 1) },
  refl: { value: null },
  reflM: { value: new THREE.Matrix4() },
  wave: { value: 0 },
  err: { value: 0 }, // 1000回目から、壁や床の表示が壊れる強さ
  errT: { value: 0 },
};
const HASH = `float h31(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}`;

// 蛍光灯(4mごと)の光を、位置から計算して人物・手・銃へ当てる
const LAMP = `
{ float zz=-vWp.z; float k0=floor(zz/4.);
  vec3 wn=inverseTransformDirection(normal,viewMatrix);
  float amb=0.;
  for(int i=-1;i<=1;i++){ float k=k0+float(i); vec3 lp=vec3(0.,2.66,-(k*4.+2.)); float mi=floor(k*.5)-uBase; int ii=int(clamp(mi,0.,15.));
    float on=uLit[ii]; lp.z+=clamp(vWp.z-lp.z,-.55,.55); vec3 d=lp-vWp; float r2=dot(d,d); vec3 l=d/sqrt(r2);
    IncidentLight q; q.direction=normalize((viewMatrix*vec4(l,0.)).xyz); q.visible=true; q.color=mix(uTint,vec3(1.),uOwn)*vec3(1.,.985,.93)*on*2.6*clamp(l.y,0.,1.)/(r2+.35);
    RE_Direct(q,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
    amb+=on/(r2+1.6); }
  irradiance+=uTint*amb*mix(vec3(.80,.86,.78),vec3(1.15,1.2,1.1),wn.y*.5+.5)*1.5;
}`;
const ROT = `
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0.,1.); return mix(mix(mix(h31(i),h31(i+e.yxx),f.x),mix(h31(i+e.xyx),h31(i+e.yyx),f.x),f.y),mix(mix(h31(i+e.xxy),h31(i+e.yxy),f.x),mix(h31(i+e.xyy),h31(i+e.yyy),f.x),f.y),f.z); }`;
/** 材質に「蛍光灯の光」「消えていく演出」「ゲーム風の粗さ」を足す */
export function patch(m, o = {}) {
  m.userData.u = {
    uDis: { value: 0 },
    uGame: { value: 0 },
    uFlash: { value: 0 },
    uEdge: { value: new THREE.Color(o.edge ?? 0x36e6ff) },
    uScan: { value: -9 },
    uRim: { value: new THREE.Color(o.rim ?? 0x000000) },
    uOwn: { value: o.own ?? 0 },
    uAmp: { value: o.amp ?? 0.35 },
    uErr: { value: 0 },
  };
  if (o.gore) {
    // 皮膚や服の傷み: 裂けて濡れた肉、浮いた血管、染みた血
    Object.assign(m.userData.u, {
      uRot: { value: o.rot ?? 0.8 },
      uSeed: { value: o.gore },
      uTone: { value: new THREE.Color(o.tone ?? 0xffffff) },
      uWet: { value: o.wet ?? 0 }, // 体を流れ落ちる血の量
    });
    m.defines = { ...m.defines, GORE: 1 };
  }
  if (o.lamps) {
    m.userData.u.uLamp = o.lamps; // 体に付いた明かり（ボスの弱点）が、自分の体を照らす
    m.defines = { ...m.defines, LAMPS: 1 };
  }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.userData.u, { uTime: U.time, uLit: U.lit, uBase: U.base, uTint: U.tint });
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
      varying vec3 vWp; varying vec3 vRest; uniform float uGame,uTime,uDis,uAmp,uErr; ${HASH}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vRest=position; `,
      )
      .replace(
        '#include <project_vertex>',
        `if(uDis>.02){ float k=h31(floor(vRest*34.)+floor(uTime*9.)); if(k>1.-uDis*.22) transformed+=(vec3(h31(vRest*3.),h31(vRest*5.+1.),h31(vRest*7.+2.))-.5)*uDis*uAmp; }
      if(uErr>0.){ float bn=floor(vRest.y*9.+vRest.z*2.),tk=floor(uTime*7.); if(h31(vec3(bn,tk,3.))>1.-.17*uErr) transformed.x+=(h31(vec3(bn,tk,5.))-.5)*.5*uErr; }
      #include <project_vertex>
      vWp=(modelMatrix*vec4(transformed,1.)).xyz;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      varying vec3 vWp; varying vec3 vRest; uniform float uGame,uTime,uDis,uFlash,uScan,uOwn,uErr; uniform vec3 uEdge,uTint,uRim; uniform float uLit[16]; uniform float uBase; ${HASH}
      #ifdef LAMPS
      uniform vec4 uLamp[4];
      #endif
      #ifdef GORE
      uniform float uRot,uSeed,uWet; uniform vec3 uTone; float gW,gN,gB;
      ${ROT}
      #endif`,
      )
      .replace(
        '#include <map_fragment>',
        `
      #ifdef USE_MAP
        vec2 muv=vMapUv; if(uGame>.01){ float r=mix(1024.,150.,uGame); muv=(floor(muv*r)+.5)/r; }
        vec4 sampledDiffuseColor=texture2D(map,muv); diffuseColor*=sampledDiffuseColor;
      #endif
      if(uGame>.01){ vec3 c=pow(diffuseColor.rgb,vec3(.4545)); float q=mix(40.,12.,uGame),l=max(max(c.r,c.g),c.b)+1e-4; c*=(floor(l*q+.5)/q)/l; diffuseColor.rgb=pow(c,vec3(2.2)); }`,
      )
      .replace(
        '#include <color_fragment>',
        `
      #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
        diffuseColor.rgb*=mix(vec3(.28),vec3(1.),vColor.rgb);
      #endif
      #ifdef GORE
        vec3 gp=vRest+uSeed*3.7; gN=vn(gp*30.); float gb=vn(gp*7.5)*.62+vn(gp*17.)*.38;
        float gt=.72-.17*uRot; gW=smoothstep(gt,gt+.045,gb+.05*(gN-.5));
        float gv=1.-abs(2.*vn(gp*vec3(15.,8.,15.))-1.); gv=smoothstep(.90,1.,gv);
        diffuseColor.rgb*=uTone; diffuseColor.rgb*=1.-.55*smoothstep(gt-.13,gt+.01,gb);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.030,.012,.022),gv*.62*uRot);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.018,.004,.004),vec3(.105,.015,.011),gN*gN*1.4),gW);
        gB=0.; if(uWet>0.){ float bw=vn(vec3(gp.x*34.,vRest.y*3.2+uTime*.16,gp.z*34.))*.7+vn(vec3(gp.x*13.,vRest.y*1.3+uTime*.07,gp.z*13.))*.5; gB=smoothstep(.76-.13*uWet,.82-.13*uWet,bw); gB=max(gB,smoothstep(gt-.05,gt,gb)*.8)*min(1.,uWet*1.4);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.034,.0022,.0035),gB*.94); }
      #endif`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
      #ifdef GORE
        roughnessFactor=mix(roughnessFactor,.17+.25*gN,gW); roughnessFactor=mix(roughnessFactor,.09,gB);
      #endif`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
      if(uGame>.01){ float fk=smoothstep(.4,.9,uGame); vec3 fn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); if(dot(fn,normal)<0.) fn=-fn; fn=normalize(floor(mix(normal,fn,.5)*3.2+.5)+normal*.35); normal=normalize(mix(normal,fn,fk)); }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
      #ifdef GORE
        { vec3 px=dFdx(vViewPosition),py=dFdy(vViewPosition),r1=cross(py,normal),r2=cross(normal,px); float dt=dot(px,r1),gh=(gN*.0035-.006)*gW; normal=normalize(abs(dt)*normal+sign(dt)*(dFdx(gh)*r1+dFdy(gh)*r2)); }
      #endif`,
      )
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>\n${LAMP}`)
      .replace(
        '#include <opaque_fragment>',
        `
      vec3 cell=floor(vRest*46.); float hv=h31(cell)*.75+h31(floor(vRest*17.))*.25;
      if(uDis>0.){ float d=hv-uDis; if(d<0.) discard; outgoingLight+=uEdge*smoothstep(.07,0.,d)*2.2; }
      if(uGame>0.){ float sc=smoothstep(.022,0.,abs(vRest.y-uScan)); vec3 gg=abs(fract(vRest*46.)-.5); float ln=smoothstep(.44,.5,max(gg.x,max(gg.y,gg.z))); outgoingLight+=uEdge*(sc*1.6+ln*smoothstep(.10,0.,abs(vRest.y-uScan))*.9); }
      outgoingLight+=uRim*pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.)*(.55+.45*normal.y);
      if(uErr>0.){ vec3 eb=floor(vRest*vec3(9.,15.,9.)); float et=floor(uTime*5.+h31(eb)*4.),eh=h31(eb+et*.31);
        if(eh>1.-.13*uErr){ float gl=step(.55,h31(floor(vRest*120.)+et)); outgoingLight=h31(eb+7.)<.55?vec3(.002):mix(outgoingLight*.2,uEdge*.75,gl); } }
      #ifdef LAMPS
      vec3 wN=inverseTransformDirection(normal,viewMatrix);
      for(int i=0;i<4;i++){ vec3 l=uLamp[i].xyz-vWp; float r2=dot(l,l); outgoingLight+=(diffuseColor.rgb*.5+.012)*vec3(1.,.27,.07)*uLamp[i].w*clamp(dot(wN,l)/sqrt(r2)*.75+.25,0.,1.)*min(.035/(r2*r2+.004),4.); }
      #endif
      outgoingLight+=uFlash>0.?uFlash*vec3(1.,.25,.15):-uFlash*uEdge;
      #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'actor' + (m.map ? 1 : 0);
  return m;
}
export const setU = (root, k, v) =>
  root.traverse(o => {
    if (o.material?.userData.u) o.material.userData.u[k].value = v;
  });

export class World {
  constructor(canvas) {
    try {
      this.r = new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch (cause) {
      throw new DOMException(String(cause), 'WebGLUnavailable');
    }
    const r = this.r;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.setPixelRatio(1);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050706);
    this.fog = this.scene.fog = new THREE.FogExp2(0x070a09, 0.052);
    this.cam = new THREE.PerspectiveCamera(66, 1, 0.03, 90);
    this.cam.rotation.order = 'YXZ';
    this.scene.add(this.cam);
    this.muzzle = new THREE.PointLight(0xffc27a, 0, 9, 1.6);
    this.scene.add(this.muzzle);
    this.red = new THREE.PointLight(0xff2a14, 0, 14, 1.4);
    this.scene.add(this.red);
    this.scale = 1;
    this.mods = [];
    this.modLight = [];
    this.behind = true;
    this.fx = { lid: 0, fade: 0, white: 0, glitch: 0, warp: 0, hurt: 0, blur: 0, off: 0, mono: 0, gamey: 0 };
    this.post();
  }
  async load() {
    const gl = new GLTFLoader(),
      tl = new THREE.TextureLoader();
    // 模型。.glb を配れない置き場所では、同じ中身を文字にした .glb.txt を読む
    const model = async f => {
      let b = await pull(asset(`assets/models/${f}.glb`)).catch(() => null);
      if (!b || new DataView(b).getUint32(0, true) !== 0x46546c67) {
        const r = await pull(asset(`assets/models/${f}.glb.txt`));
        if (!r) throw new Error(f + ' を読み込めません');
        const t = atob(new TextDecoder().decode(r).trim()),
          u = new Uint8Array(t.length);
        for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i);
        b = u.buffer;
      }
      return gl.parseAsync(b, '');
    };
    const g = f => model(f),
      t = (f, srgb, rep = true) =>
        tl.loadAsync(asset(`assets/textures/${f}.jpg`)).then(x => {
          if (srgb) x.colorSpace = THREE.SRGBColorSpace;
          if (rep) x.wrapS = x.wrapT = THREE.RepeatWrapping;
          x.anisotropy = 8;
          return x;
        });
    const [hall, arms, worker, crawler, riser, boss, lm, fc, fn, fr, wc, wn, wr, cc, cn, mr] = await Promise.all([
      g('hall'),
      g('arms'),
      g('worker'),
      g('crawler'),
      g('riser'),
      g('boss'),
      t('hall_light', true, false),
      t('floor_c', true),
      t('floor_n'),
      t('floor_r'),
      t('wall_c', true),
      t('wall_n'),
      t('wall_r'),
      t('ceil_c', true),
      t('ceil_n'),
      t('metal_r'),
    ]);
    lm.flipY = false;
    lm.channel = 1;
    this.gltf = { arms, worker, crawler, riser, boss };
    this.buildHall(hall, { lm, fc, fn, fr, wc, wn, wr, cc, cn, mr });
  }
  buildHall(g, t) {
    const def = {
      floor: { map: t.fc, normalMap: t.fn, roughnessMap: t.fr, roughness: 1, ns: 0.5 },
      wallu: { map: t.wc, normalMap: t.wn, roughnessMap: t.wr, color: 0xe6e8e0, roughness: 1, ns: 0.35 },
      walll: { map: t.wc, normalMap: t.wn, roughnessMap: t.wr, color: 0x90a69c, roughness: 0.8, ns: 0.35 },
      ceil: { map: t.cc, normalMap: t.cn, roughness: 0.95, ns: 0.8 },
      metal: { color: 0xa9aca8, roughnessMap: t.mr, roughness: 0.9, metalness: 0.25 },
      dark: { color: 0x050505, roughness: 0.9 },
      trim: { color: 0x3c4140, roughness: 0.55 },
      rail: { color: 0x7b8582, roughness: 0.45 },
      sign: { color: 0xdfe0da, roughness: 0.5 },
      red: { color: 0x9a3830, roughness: 0.4 },
    };
    this.marks = new Marks(W);
    const src = [];
    g.scene.traverse(o => o.isMesh && src.push(o));
    for (let i = 0; i < 9; i++) {
      const grp = new THREE.Group(),
        mats = [];
      for (const m of src) {
        const n = m.material.name;
        let q;
        if (n === 'tube') q = new THREE.MeshBasicMaterial({ color: 0xffffff });
        else {
          const d = def[n];
          q = new THREE.MeshStandardMaterial({
            color: d.color ?? 0xffffff,
            map: d.map || null,
            normalMap: d.normalMap || null,
            roughnessMap: d.roughnessMap || null,
            roughness: d.roughness,
            metalness: d.metalness || 0,
            lightMap: t.lm,
            envMapIntensity: 0.22,
          });
          if (d.ns) q.normalScale.set(d.ns, d.ns);
          if (n === 'floor') this.floorMat(q);
          this.errMat(q);
        }
        q.name = n;
        mats.push(q);
        const o = new THREE.Mesh(m.geometry, q);
        if (n === 'floor') o.userData.floor = true;
        o.matrixAutoUpdate = false;
        grp.add(o);
      }
      grp.userData.mats = mats;
      grp.userData.marks = this.marks.mesh();
      grp.add(grp.userData.marks);
      this.scene.add(grp);
      this.mods.push(grp);
    }
    // 金属の映り込み用に、廊下の中から周囲を写しておく
    this.place(4);
    this.setLights(() => 1);
    this.scene.fog = null;
    const p = new THREE.PMREMGenerator(this.r);
    this.scene.environment = p.fromScene(this.scene, 0.01, 0.05, 60, {
      size: 128,
      position: new THREE.Vector3(0, 1.45, -5),
    }).texture;
    this.scene.environmentIntensity = 0.8;
    this.scene.fog = this.fog;
    p.dispose();
  }
  /** 壁・床・天井の表示の壊れ: 四角く抜け落ちた穴、引きのばされた模様、文字のかけら */
  errMat(m) {
    const base = m.onBeforeCompile,
      key = m.name === 'floor' || m.customProgramCacheKey() === 'floor' ? 'floor-e' : 'hall-e';
    m.onBeforeCompile = (s, r) => {
      if (key === 'floor-e') base.call(m, s, r);
      s.uniforms.uErr = U.err;
      s.uniforms.uErrT = U.errT;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWe;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWe=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vWe; uniform float uErr,uErrT; float eA=0.,eG=0.; ${HASH}`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
        if(uErr>0.){ vec2 sp=vec2(-vWe.z,(vWe.y<.03||vWe.y>${(H - 0.06).toFixed(2)})?vWe.x+9.:vWe.y);
          float cl=h31(vec3(floor(sp*vec2(.42,.8)),floor(uErrT*.45)));
          vec2 b=floor(sp*vec2(2.4,6.)); float tk=floor(uErrT*2.2+h31(vec3(b,1.))*5.), q=h31(vec3(b,tk));
          float on=step(1.-.62*uErr,cl)*step(1.-.5*uErr,q);
          if(on>0.){ float kd=h31(vec3(b,9.)); float g=step(.56,h31(vec3(floor(sp*vec2(34.,30.)),tk)))*step(.3,fract(sp.y*7.5));
            if(kd<.42) eA=1.; else if(kd<.72){ eA=.75; eG=g; }
            #ifdef USE_MAP
            else diffuseColor.rgb=texture2D(map,vec2(vMapUv.x,floor(vMapUv.y*5.)/5.)).rgb*vec3(1.5,.45,.4);
            #endif
          } }`,
        )
        .replace(
          '#include <opaque_fragment>',
          'outgoingLight=mix(outgoingLight,vec3(0.),eA)+vec3(.62,.035,.03)*eG;\n#include <opaque_fragment>',
        );
    };
    m.customProgramCacheKey = () => key;
  }
  floorMat(m) {
    m.onBeforeCompile = s => {
      s.uniforms.tR = U.refl;
      s.uniforms.mR = U.reflM;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 mR; varying vec4 vR; varying vec3 vWf;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvec4 wq=modelMatrix*vec4(transformed,1.); vWf=wq.xyz; vR=mR*wq;',
        );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D tR; varying vec4 vR; varying vec3 vWf;')
        .replace(
          '#include <opaque_fragment>',
          `
        { vec2 q=vR.xy/vR.w; vec2 nn=(normal.xy)*.018; float rg=roughnessFactor; vec3 c=vec3(0.); float w=0.;
          for(int i=-3;i<=3;i++){ float f=float(i); float g=exp(-f*f*.18); vec2 o=vec2(f*.0016*sin(f*7.),f*(.004+.020*rg)); c+=texture2D(tR,clamp(q+o+nn,.001,.999)).rgb*g; w+=g; } c/=w;
          float fr=.055+.95*pow(1.-clamp(dot(normalize(cameraPosition-vWf),vec3(0.,1.,0.)),0.,1.),4.2); outgoingLight+=c*fr*mix(1.05,.18,smoothstep(.15,.75,rg)); }
        #include <opaque_fragment>`,
        );
    };
    m.customProgramCacheKey = () => 'floor';
  }
  place(s) {
    // s: 進んだ距離
    const c = Math.floor(s / L);
    U.base.value = c - 2;
    this.mods.forEach((g, i) => {
      const k = c - 2 + i;
      g.userData.k = k;
      g.position.z = -k * L;
      g.updateMatrixWorld();
      g.children.forEach(o => {
        o.matrixWorld.copy(g.matrixWorld);
      });
      this.marks.set(g.userData.marks, k);
      g.visible = this.behind || k >= c;
    });
  }
  setLights(fn) {
    // fn(区画番号) -> 明るさ
    let near = 0;
    this.mods.forEach((g, i) => {
      const v = fn(g.userData.k);
      if (i > 1 && i < 5) near = Math.max(near, v);
      U.lit.value[i] = v;
      for (const m of g.userData.mats)
        if (m.lightMap) m.lightMapIntensity = v * 11.5;
        else m.color.setScalar(0.012 + v * 5.2);
    });
    // 近くの明かりが全部消えたら、まわりの照り返しと遠くのかすみも消して、本当の暗闇にする
    const a = 0.03 + 0.97 * Math.min(1, near * 1.7);
    this.scene.environmentIntensity = 0.8 * a;
    this.fog.color.setHex(0x070a09).multiplyScalar(a);
    this.scene.background.copy(this.fog.color);
  }
  post() {
    const o = { type: THREE.HalfFloatType, depthBuffer: false },
      RT = THREE.WebGLRenderTarget;
    this.rt = new RT(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.b1 = new RT(4, 4, o);
    this.b2 = new RT(4, 4, o);
    this.rr = new RT(4, 4, { type: THREE.HalfFloatType });
    U.refl.value = this.rr.texture;
    this.vc = new THREE.PerspectiveCamera();
    this.qs = new THREE.Scene();
    this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.qs.add(this.quad);
    const V = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
      M = (u, f) =>
        new THREE.ShaderMaterial({
          uniforms: u,
          vertexShader: V,
          fragmentShader: 'varying vec2 v;\n' + f,
          depthTest: false,
          depthWrite: false,
        });
    this.mB = M(
      { t: { value: null }, d: { value: new THREE.Vector2() }, k: { value: 0 } },
      `uniform sampler2D t; uniform vec2 d; uniform float k; void main(){ vec3 c=vec3(0.); float w=0.; for(int i=-6;i<=6;i++){ float f=float(i); float g=exp(-f*f*.07); vec3 q=min(texture2D(t,v+d*f).rgb,vec3(9.)); if(k>.5) q*=smoothstep(.9,2.4,max(q.r,max(q.g,q.b))); c+=q*g; w+=g; } gl_FragColor=vec4(c/w,1.); }`,
    );
    const u = (this.pu = {
      t: { value: this.rt.texture },
      b: { value: this.b2.texture },
      time: U.time,
      asp: { value: 1 },
      res: { value: new THREE.Vector2() },
    });
    for (const k in this.fx) u[k] = { value: 0 };
    this.mP = M(
      u,
      `uniform sampler2D t,b; uniform vec2 res; uniform float time,asp,${Object.keys(this.fx).join(',')};
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec2 p=v; float off1=off;
        if(off>0.){ float y=mix(1.,.004,smoothstep(0.,.45,off)), x=mix(1.,.0,smoothstep(.5,.95,off)); p=(p-.5)/vec2(max(x,.0001),y)+.5; }
        vec2 c=p-.5; float r2=dot(c*vec2(asp,1.)/max(asp,1.),c*vec2(asp,1.)/max(asp,1.));
        if(warp>0.){ float a=warp*(.9*sin(time*1.7+r2*9.)+.6*sin(time*3.1))*r2*4.; mat2 m=mat2(cos(a),-sin(a),sin(a),cos(a)); c=m*c; c*=1.+warp*.35*sin(r2*18.-time*7.); c+=warp*.05*vec2(sin(p.y*21.+time*5.),cos(p.x*17.-time*4.)); p=c+.5; }
        float gl=glitch; if(gl>0.){ float row=floor(p.y*(14.+20.*h(vec2(floor(time*14.),1.)))); float g=h(vec2(row,floor(time*18.))); if(g>1.-gl*.55) p.x+=(h(vec2(row,floor(time*22.)+3.))-.5)*gl*.28; vec2 bl=floor(p*vec2(18.*asp,18.)); if(h(bl+floor(time*12.))>1.-gl*.13) p+=(vec2(h(bl+1.),h(bl+2.))-.5)*.16*gl; }
        if(gamey>0.){ vec2 n=mix(res,vec2(150.*asp,150.),gamey); p=(floor(p*n)+.5)/n; }
        vec3 col; float ca=(.0010+.004*hurt+.022*gl+.03*warp)*(.3+r2*3.); vec2 dr=c*ca*2.;
        if(blur>.01){ col=vec3(0.); for(int i=0;i<12;i++){ float a=float(i)*2.4, q=sqrt(float(i)+.5)*.0095*blur; col+=texture2D(t,p+vec2(cos(a)/asp,sin(a))*q).rgb; } col/=12.; }
        else col=vec3(texture2D(t,p+dr).r,texture2D(t,p).g,texture2D(t,p-dr).b);
        col+=texture2D(b,p).rgb*(.42+blur*.5);
        col*=1.62; col=aces(col); col=pow(col,vec3(1./2.2));
        col=mix(col,col*col*(3.-2.*col),.42); float lum=dot(col,vec3(.3,.59,.11)); col=mix(col,vec3(lum)*vec3(.90,1.03,.98),.24*(1.-smoothstep(.02,.2,col.r-max(col.g,col.b)))+mono*.76);
        col*=1.-smoothstep(.05,.52,r2)*.80; col=mix(col,vec3(.42,.01,.01)*(.4+lum),hurt*smoothstep(.05,.42,r2)*.95);
        if(gl>0.) col+=(h(floor(p*vec2(90.*asp,90.))+floor(time*20.))-.5)*gl*.25*vec3(.4,1.,1.1);
        col+=(h(gl_FragCoord.xy+fract(time)*911.)-.5)*.060;
        if(p.x<0.||p.x>1.||p.y<0.||p.y>1.) col*=off>0.?0.:.25;
        col=mix(col,vec3(1.),white); if(off>0.) col=mix(col,vec3(.62,.68,.72),smoothstep(.05,.5,off))*(1.-smoothstep(.93,1.,off));
        if(lid>0.){ float e=abs(v.y-.5)*2.+.28*(v.x-.5)*(v.x-.5)*4.; float o=1.-lid; col*=1.-smoothstep(o*1.5-.27,o*1.5,e); }
        col*=1.-fade; gl_FragColor=vec4(col,1.); }`,
    );
    this.pass = (m, tg) => {
      this.quad.material = m;
      this.r.setRenderTarget(tg);
      this.r.render(this.qs, this.qc);
    };
  }
  resize(w, h, dpr) {
    this.vw = w;
    this.vh = h;
    const s = Math.min(dpr, 1.6) * this.scale,
      x = Math.max(2, Math.round(w * s)),
      y = Math.max(2, Math.round(h * s));
    this.r.setSize(x, y, false);
    this.rt.setSize(x, y);
    this.b1.setSize(x >> 2 || 1, y >> 2 || 1);
    this.b2.setSize(x >> 2 || 1, y >> 2 || 1);
    this.rr.setSize(x >> 1 || 1, y >> 1 || 1);
    this.cam.aspect = w / h;
    this.fov = w < h ? 76 : 62;
    this.cam.fov = this.fov;
    this.cam.updateProjectionMatrix();
    this.pu.asp.value = w / h;
    this.pu.res.value.set(x, y);
  }
  reflect() {
    // 床の下から見上げたカメラで、映り込みの元を描く
    const c = this.cam,
      v = this.vc,
      n = new THREE.Vector3(0, 1, 0),
      wp = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld),
      rot = new THREE.Matrix4().extractRotation(c.matrixWorld);
    v.position.set(wp.x, -wp.y, wp.z);
    const t = new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(wp);
    t.y *= -1;
    v.up.set(0, 1, 0).applyMatrix4(rot).reflect(n);
    v.lookAt(t);
    v.near = 0.05;
    v.far = 60;
    v.projectionMatrix.copy(c.projectionMatrix);
    v.projectionMatrixInverse.copy(c.projectionMatrixInverse);
    v.updateMatrixWorld();
    U.reflM.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(v.projectionMatrix)
      .multiply(v.matrixWorldInverse);
    const hid = [];
    for (const g of this.mods)
      for (const o of g.children)
        if (o.userData.floor) {
          o.visible = false;
          hid.push(o);
        }
    for (const o of this.noRefl || [])
      if (o.visible) {
        o.visible = false;
        hid.push(o);
      }
    this.r.setRenderTarget(this.rr);
    this.r.clear();
    this.r.render(this.scene, v);
    hid.forEach(o => (o.visible = true));
  }
  render() {
    this.cam.updateMatrixWorld();
    if (this.fx.fade < 0.999) {
      this.reflect();
      this.r.setRenderTarget(this.rt);
      this.r.clear();
      this.r.render(this.scene, this.cam);
      const B = (src, dst, k, x, y) => {
          const u = this.mB.uniforms;
          u.t.value = src.texture;
          u.k.value = k;
          u.d.value.set(x, y);
          this.pass(this.mB, dst);
        },
        a = this.b1,
        b = this.b2;
      B(this.rt, a, 1, 0.5 / a.width, 0);
      B(a, b, 0, 0, 0.6 / a.height);
      B(b, a, 0, 1.9 / a.width, 0);
      B(a, b, 0, 0, 1.9 / a.height);
    }
    for (const k in this.fx) this.pu[k].value = this.fx[k];
    this.pass(this.mP, null);
    delete document.documentElement.dataset.veil;
  }
}
