// 赤黒い血。床にゆっくり広がるたまりと、壁を垂れ落ちる筋。液体のように、照明と廊下が映り込む（1000回目から）
import * as THREE from 'three';
import { L, W, H, U } from './world.js';

const N = 150, // 同時に見せる数
  FIXED = 96, // そのうち、廊下にはじめから付けておく分（8区画 × 12）
  PER = 12,
  h = n => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
const VERT = `
attribute vec4 aK; varying vec4 vK; varying vec2 vU; varying vec3 vW,vN,vT,vB; varying vec4 vR; uniform mat4 mR;
void main(){ vK=aK; vU=uv; mat4 m=modelMatrix*instanceMatrix; vec4 w=m*vec4(position,1.); vW=w.xyz;
  vN=normalize(mat3(m)*vec3(0.,0.,1.)); vT=normalize(mat3(m)*vec3(1.,0.,0.)); vB=normalize(mat3(m)*vec3(0.,1.,0.));
  vR=mR*w; gl_Position=projectionMatrix*viewMatrix*w; }`;
// vK: x 種類(0 床のたまり / 1 壁の筋) y 形の種 z 始まった時刻 w 広がりきるまでの秒数
const FRAG = `
varying vec4 vK; varying vec2 vU; varying vec3 vW,vN,vT,vB; varying vec4 vR;
uniform float uTime,uBase; uniform float uLit[16]; uniform vec3 uTint,uFog; uniform sampler2D tR;
float h1(float n){ return fract(sin(n*91.7)*4375.85); }
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y); }
float shape(vec2 u,float g){
  if(vK.x<.5){ vec2 p=(u-.5)*2.; float r=length(p); float e=ns(p*1.7+vK.y*37.)*.5+ns(p*4.1+vK.y*11.)*.2; return (g*(.42+e*.72)-r)*2.2; }
  float y=1.-u.y, s=-1.;
  vec2 q=vec2((u.x-.5)*2.,(y-.12)*5.5); s=max(s,(.62*min(1.,g*3.)*(.55+ns(q*2.6+vK.y*19.)*.75)-length(q))*1.1);
  for(int i=0;i<8;i++){ float f=float(i),a=h1(f+vK.y*53.),b=h1(f*3.1+vK.y*17.),x=.5+(f-3.5)*.098+(a-.5)*.06;
    float l=.12+g*(.22+.64*b*b+.12*a), w=.012+.018*b; x+=(ns(vec2(y*5.,f+vK.y*9.))-.5)*.022;
    float t=clamp((y-.1)/max(l-.1,.01),0.,1.); float ww=mix(w*1.5,w*.62,t); float d=length(vec2((u.x-x),max(0.,max(.08-y,y-l))*.6));
    s=max(s,(ww-d)*22.); d=length(vec2(u.x-x,(y-l)*1.15)); s=max(s,(w*1.12-d)*22.); }
  return s; }
void main(){
  float g=1.-exp(-max(0.,uTime-vK.z)/max(.05,vK.w)*2.6); if(uTime<vK.z) discard;
  float s=shape(vU,g); if(s<=0.) discard;
  float e=.004; vec2 gr=vec2(shape(vU+vec2(e,0.),g)-s,shape(vU+vec2(0.,e),g)-s)/e;
  float rim=1.-smoothstep(0.,.30,s); vec3 n=normalize(vN-(vT*gr.x+vB*gr.y)*rim*.16+(vT*(ns(vU*23.+uTime*.12)-.5)+vB*(ns(vU*21.-uTime*.1)-.5))*.10);
  vec3 V=normalize(cameraPosition-vW), col=vec3(0.); vec3 body=mix(vec3(.0135,.0011,.0016),vec3(.0045,.0006,.0010),smoothstep(.02,.5,s));
  float k0=floor(-vW.z/4.);
  for(int i=-1;i<=2;i++){ float k=k0+float(i); vec3 lp=vec3(0.,2.66,-(k*4.+2.)); int ii=int(clamp(floor(k*.5)-uBase,0.,15.)); float on=uLit[ii];
    lp.z+=clamp(vW.z-lp.z,-.55,.55); vec3 d=lp-vW; float r2=dot(d,d); vec3 l=d/sqrt(r2);
    col+=body*on*(2.4*max(dot(n,l),0.)+.9)/(r2*.35+.6); vec3 H=normalize(l+V); col+=vec3(.62,.30,.28)*on*pow(max(dot(n,H),0.),320.)*.7/(r2*.2+.6); }
  float fr=.05+.95*pow(1.-clamp(dot(n,V),0.,1.),4.);
  if(vK.x<.5){ vec2 q=vR.xy/vR.w+n.xz*.045; col+=texture2D(tR,clamp(q,.001,.999)).rgb*vec3(.62,.40,.38)*min(.22,fr*.8+.02); }
  col*=uTint; float D=length(cameraPosition-vW); col=mix(uFog,col,exp(-pow(D*.052,2.)));
  gl_FragColor=vec4(col,smoothstep(0.,.05,s)*.97); }`;
export class Blood {
  constructor(w) {
    this.w = w;
    this.time = { value: 0 }; // U.time は1000秒ごとに0へ戻るので、使わない
    const g = new THREE.PlaneGeometry(1, 1);
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
    g.setAttribute('aK', this.k);
    const m = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.time,
        uBase: U.base,
        uLit: U.lit,
        uTint: U.tint,
        uFog: { value: w.fog.color },
        tR: U.refl,
        mR: U.reflM,
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    this.m = new THREE.InstancedMesh(g, m, N);
    this.m.frustumCulled = false;
    this.m.renderOrder = 2;
    this.m.visible = false;
    this.o = new THREE.Object3D();
    this.i = 0;
    w.scene.add(this.m);
    (w.noRefl ||= []).push(this.m); // 映り込みの元の絵には入れない（自分の絵を読みながら描けないため）
    this.clear();
  }
  clear() {
    this.at = new Map();
    this.o.scale.setScalar(0);
    this.o.updateMatrix();
    for (let i = 0; i < N; i++) this.m.setMatrixAt(i, this.o.matrix);
    this.m.instanceMatrix.needsUpdate = true;
  }
  put(i, kind, pos, nx, sx, sy, seed, t0, d) {
    const o = this.o;
    o.position.copy(pos);
    if (kind === 0) o.rotation.set(-Math.PI / 2, 0, 0);
    else o.rotation.set(0, nx > 0 ? Math.PI / 2 : nx < 0 ? -Math.PI / 2 : 0, 0);
    o.scale.set(sx, sy, 1);
    o.updateMatrix();
    this.m.setMatrixAt(i, o.matrix);
    this.k.setXYZW(i, kind, seed, t0, d);
    this.m.instanceMatrix.needsUpdate = this.k.needsUpdate = true;
  }
  next() {
    this.i = (this.i + 1) % (N - FIXED);
    return FIXED + this.i;
  }
  /** 床のたまり。r 広さ / d 広がりきるまでの秒数 */
  pool(x, z, r, d = 3, t = this.time.value) {
    const lim = W / 2 - 0.1,
      p = new THREE.Vector3(Math.max(-lim, Math.min(lim, x)), 0.009, z);
    this.put(this.next(), 0, p, 0, r * 2, r * 2, Math.random(), t, d);
  }
  /** 壁の筋。nx 壁の向き（左の壁は1、右は-1） */
  run(nx, y, z, size, d = 4, t = this.time.value) {
    const sy = Math.min(size * 1.7, (y + 0.02) * 1.1);
    this.put(
      this.next(),
      1,
      new THREE.Vector3(-nx * (W / 2 - 0.009), y - sy * 0.36, z),
      nx,
      size,
      sy,
      Math.random(),
      t,
      d,
    );
  }
  /** 廊下の血。近づいた区画から、流れ始める。同じ区画では、いつも同じ場所に出る */
  hall(s, on, t) {
    this.time.value = t;
    if (this.m.visible !== on) {
      this.m.visible = on;
      if (!on) this.clear();
    }
    if (!on) return;
    const c = Math.floor(s / L);
    for (let k = Math.max(1, c - 1); k <= c + 5; k++) {
      const slot = k % 8;
      if (this.at.get(slot) === k) continue;
      this.at.set(slot, k);
      const now = this.time.value;
      for (let j = 0; j < PER; j++) {
        const a = h(k * 31 + j),
          b = h(k * 17 + j * 7),
          e = h(k * 7 + j * 13),
          i = slot * PER + j,
          z = -(k * L + ((j + 0.2 + a * 0.7) / PER) * L);
        // 遠い区画は、着いた頃に広がりきるように、始まりを遅らせる
        const t0 = now + Math.max(0, k - c - 1) * 1.6 + e * 3;
        if (j % 3 === 0) {
          const r = 0.28 + b * 0.62;
          this.put(i, 0, new THREE.Vector3((a - 0.5) * (W - 0.5), 0.008, z), 0, r * 2, r * 2, a, t0, 9 + e * 10);
        } else {
          const nx = b < 0.5 ? 1 : -1,
            size = 0.5 + e * 0.75,
            y = 1.25 + a * (H - 1.4),
            sy = Math.min(size * 2, y);
          // 扉の前には付けない
          const m = ((-z % L) + L) % L,
            door = (nx > 0 && m > 4.7 && m < 6.9) || (nx < 0 && m > 1.1 && m < 3.3);
          this.put(
            i,
            1,
            new THREE.Vector3(-nx * (W / 2 - 0.009), y - sy * 0.36, z),
            nx,
            door ? 0 : size,
            sy,
            b,
            t0,
            10 + a * 14,
          );
        }
      }
    }
  }
}
