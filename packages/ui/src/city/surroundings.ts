import {
  BackSide, type BufferGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, IcosahedronGeometry, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, type Texture, TorusGeometry, Vector2, Vector3, type WebGLRenderer,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Look } from "./looks.ts";

export const RADIUS = 10.5;
/** How high the track stands above the street. */
export const DECK = 1.7;
/** Your home stands at the front. The others follow clockwise, the way people move. */
export const turn = (i: number, n: number) => Math.PI / 2 + (i / n) * Math.PI * 2;
export const onRing = (angle: number, y = DECK, r = RADIUS) => new Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
/** Where each landlord's homes stand before they join a ring: across the back of the city. */
export const district = (d: number, of: number) => new Vector3((d - (of - 1) / 2) * Math.min(12.5, 50 / of), 0, -21);

/** The same "random" number every time, so it is always the same city. */
const chance = (a: number, b: number) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const HASH = "float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}";

/** Far things fade into the sky behind them, so the city has a skyline even when we look down on it. */
const SKY = `uniform vec3 zenith,upper,low,haze; uniform float horizon,tall;
  vec3 skyAt(float y){ float h=max(0.,y/tall-horizon); vec3 c=mix(haze,low,smoothstep(-.04,.05,h)); c=mix(c,upper,smoothstep(.02,.3,h)); return mix(c,zenith,smoothstep(.2,.5,h)); }`;
export type Sky = ReturnType<typeof sky>["uniforms"];
function fade(s: { uniforms: object; fragmentShader: string }, to: Sky) {
  Object.assign(s.uniforms, to);
  s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${SKY}`)
    .replace("#include <fog_fragment>", "gl_FragColor.rgb=mix(gl_FragColor.rgb,skyAt(gl_FragCoord.y),smoothstep(fogNear,fogFar,vFogDepth));");
}
export function streets(to: Sky) {
  const material = new MeshStandardMaterial();
  material.onBeforeCompile = (s) => fade(s, to);
  return material;
}

export function sky() {
  const uniforms = { zenith: { value: new Color() }, upper: { value: new Color() }, low: { value: new Color() }, haze: { value: new Color() }, horizon: { value: 0.8 }, tall: { value: 1 }, stars: { value: 0 }, grain: { value: 2 } };
  const mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms,
    vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,1.,1.); }",
    fragmentShader: `varying vec2 u; uniform float stars,grain; ${SKY} float scatter(vec2 p){ vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){
        vec3 c=skyAt(gl_FragCoord.y);
        vec2 cell=floor(gl_FragCoord.xy/grain);
        c+=stars*smoothstep(.08,.3,u.y-horizon)*step(.9994,scatter(cell))*(.2+.6*scatter(cell+7.));
        gl_FragColor=vec4(c,1.);
      }`,
  }));
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** What shiny things reflect: the sky, the ground and one bright cloud. */
export function reflections(renderer: WebGLRenderer, look: Look): Texture {
  const s = new Scene();
  s.add(new Mesh(new SphereGeometry(50, 32, 24), new ShaderMaterial({
    side: BackSide, uniforms: { a: { value: look.color.zenith }, b: { value: look.color.low }, c: { value: look.color.ground } },
    vertexShader: "varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "varying vec3 p; uniform vec3 a,b,c; void main(){ gl_FragColor=vec4(mix(c,mix(b,a,smoothstep(0.,.8,p.y)),smoothstep(-.04,.04,p.y)),1.); }",
  })));
  const cloud = new Mesh(new PlaneGeometry(28, 9), new MeshBasicMaterial({ color: look.color.sun!.clone().multiplyScalar(5), side: DoubleSide }));
  cloud.position.set(-20, 24, 22);
  cloud.lookAt(0, 0, 0);
  s.add(cloud);
  const maker = new PMREMGenerator(renderer);
  const { texture } = maker.fromScene(s, 0.02);
  maker.dispose();
  return texture;
}

/** The rest of the city. Its windows are drawn in the shader at one scale, so far towers and near blocks agree. */
export function blocks(ring: boolean, districts: number, to: Sky) {
  const uniforms = { uWindow: { value: new Color() }, uLit: { value: new Color() }, uAmount: { value: 0 }, uShare: { value: 0 }, uShade: { value: 1 }, uAside: { value: ring ? 0.25 : 1 } };
  const material = new MeshStandardMaterial({ roughness: 0.72 });
  material.onBeforeCompile = (s) => {
    fade(s, to);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt; varying vec3 vFace;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvec4 at4=instanceMatrix*vec4(transformed,1.); vAt=(modelMatrix*at4).xyz; vFace=objectNormal;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vAt; varying vec3 vFace; uniform vec3 uWindow,uLit; uniform float uAmount,uShare,uShade,uAside; float pane,lamp,glow; ${HASH}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float wall=step(abs(vFace.y),.4); vec2 q=(abs(vFace.x)>.5?vAt.zy:vAt.xy)/vec2(.5,.62); vec2 cell=floor(q), f=fract(q);
        float near=1.-smoothstep(.25,.7,max(fwidth(q.x),fwidth(q.y)));
        pane=wall*smoothstep(.14,.2,f.x)*smoothstep(.86,.8,f.x)*smoothstep(.24,.3,f.y)*smoothstep(.86,.8,f.y)*near*step(.3,vAt.y);
        vec2 home=floor(vAt.xz*.23+.5)*7.;
        lamp=pane*step(1.-uShare*mix(uAside,1.,smoothstep(-20.,-11.,vAt.x)),hash(cell+home)); glow=.35+.9*hash(cell*3.1+home);
        diffuseColor.rgb*=mix(1.,mix(uShade,1.,smoothstep(0.,3.2,vAt.y)),wall);
        diffuseColor.rgb=mix(diffuseColor.rgb,uWindow,pane*uAmount);`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.14,pane);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=mix(uLit,vec3(1.,.62,.28),step(.45,hash(cell*1.7+home)))*lamp*glow;");
  };
  const GAP = 4.3;
  const centers = Array.from({ length: districts }, (_, d) => district(d, districts));
  const placed: [number, number, number, number, number][] = [];
  for (let gx = -28; gx <= 28; gx++) for (let gz = -24; gz <= 5; gz++) {
    const seed = chance(gx, gz);
    const [x, z] = [gx * GAP, gz * GAP];
    const away = Math.hypot(x, z);
    if (ring ? away < RADIUS + 5.6 : z > -9 && Math.abs(x) < 40) continue;
    if (centers.some((c) => Math.abs(c.x - x) < 5.6 && Math.abs(c.z - z) < 3.4)) continue;
    const aside = ring && x < -13;
    if (seed < (aside ? 0.34 : 0.16)) continue;
    const far = Math.max(0, away - 17) / 60;
    const height = z > 2 ? 0.5 + seed * 1.1 : 1 + seed * (1.8 + far * 7) * (seed > 0.8 ? 1.9 : 1) * (aside && z > -22 ? 0.5 : 1);
    placed.push([x, z, height, 2.3 + chance(gz, gx) * 1.1, 2.3 + chance(gx + 9, gz) * 1.1]);
  }
  const mesh = new InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 2, 0.035), material, placed.length);
  const m = new Matrix4();
  placed.forEach(([x, z, h, w, d], i) => mesh.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, h / 2, z)));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return { mesh, material, uniforms };
}

/** Trees round a pond inside the ring, or either side of a landlord's street. */
export function park(ring: boolean) {
  const spots: [number, number, number][] = [];
  for (let i = 0; i < 900 && spots.length < (ring ? 58 : 70); i++) {
    const size = 0.38 + chance(i, 3) * 0.55;
    const angle = chance(i, 1) * Math.PI * 2;
    const r = Math.sqrt(chance(i, 2));
    const [x, z] = ring ? [Math.cos(angle) * r * 7.7, Math.sin(angle) * r * 7.7] : [(chance(i, 1) - 0.5) * 70, -7.5 + chance(i, 2) * 3];
    if (ring && Math.hypot(x, z) < 3.4) continue;
    if (spots.every(([a, b, s]) => Math.hypot(a - x, b - z) > (s + size) * 0.92)) spots.push([x, z, size]);
  }
  const leaves = new MeshStandardMaterial({ roughness: 0.95 });
  const trunks = new MeshStandardMaterial({ color: "#8b7a6e", roughness: 1 });
  const crowns = new InstancedMesh(new IcosahedronGeometry(1, 3), leaves, spots.length);
  const stems = new InstancedMesh(new CylinderGeometry(0.07, 0.1, 1, 6), trunks, spots.length);
  const m = new Matrix4();
  spots.forEach(([x, z, s], i) => {
    crowns.setMatrixAt(i, m.makeScale(s, s * 1.25, s).setPosition(x, 0.45 + s * 1.2, z));
    stems.setMatrixAt(i, m.makeScale(1, 0.8, 1).setPosition(x, 0.4, z));
  });
  for (const t of [crowns, stems]) { t.castShadow = t.receiveShadow = true; t.frustumCulled = false; }
  const grass = new MeshStandardMaterial({ roughness: 1 });
  const water = new MeshPhysicalMaterial({ roughness: 0.05, metalness: 0.3, clearcoat: 1 });
  const flat = (r: number, y: number, material: MeshStandardMaterial) => { const d = new Mesh(new CircleGeometry(r, 72).rotateX(-Math.PI / 2), material); d.position.y = y; d.receiveShadow = true; return d; };
  return { meshes: ring ? [crowns, stems, flat(8.4, 0.02, grass), flat(2.7, 0.05, water)] : [crowns, stems], leaves, grass, water };
}

/** The raised track, with a line of light along each edge. */
export function track() {
  const [half, thick] = [1.15, 0.2];
  const profile = Array.from({ length: 25 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const round = (v: number, p: number) => Math.sign(v) * Math.abs(v) ** p;
    return new Vector2(RADIUS + round(Math.cos(a), 0.35) * half, DECK + round(Math.sin(a), 0.6) * thick);
  });
  const surface = new MeshPhysicalMaterial({ roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, side: DoubleSide });
  const light = new MeshBasicMaterial({ transparent: true });
  const deck = new Mesh(new LatheGeometry(profile, 180), surface);
  deck.castShadow = deck.receiveShadow = true;
  const edges = [-1, 1].map((side) => { const e = new Mesh(new TorusGeometry(RADIUS + side, 0.03, 8, 220).rotateX(Math.PI / 2), light); e.position.y = DECK + 0.2; return e; });
  const legs = Array.from({ length: 18 }, (_, i) => { const leg = new Mesh(new CylinderGeometry(0.12, 0.2, DECK), surface); leg.position.copy(onRing((i / 18) * Math.PI * 2 + 0.17, DECK / 2)); leg.castShadow = true; return leg; });
  return { meshes: [deck, ...edges, ...legs], surface, light };
}

export const MOVE_GAP = 0.3;
/** One household's move, as light running along the track. */
export function move(geometry: BufferGeometry, from: Color, to: Color) {
  const uniforms = { a: { value: from }, b: { value: to }, power: { value: 1 }, drawn: { value: 0 }, cut: { value: 0 }, time: { value: 0 }, flow: { value: 0 } };
  const mesh = new Mesh(geometry, new ShaderMaterial({
    uniforms, transparent: true,
    vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `varying vec2 u; uniform vec3 a,b; uniform float power,drawn,cut,time,flow;
      void main(){
        if(u.x>drawn) discard;
        vec3 c=mix(a,b,smoothstep(.15,.85,u.x))*power;
        float wave=pow(fract(u.x*1.6-time*.55),5.);
        c=mix(c,vec3(1.)*max(power,1.1),wave*flow*.75);
        float dash=step(.5,fract(u.x*13.));
        gl_FragColor=vec4(mix(c,vec3(1.,.16,.16)*max(1.,power*.8),cut),mix(1.,dash*.85,step(.5,cut)));
      }`,
  }));
  return { mesh, uniforms };
}

/** A column of light over a landlord's part of the city while its site is being asked. */
export function beam(color: Color) {
  const uniforms = { tone: { value: color }, strength: { value: 0 }, time: { value: 0 } };
  const mesh = new Mesh(new CylinderGeometry(4.2, 4.2, 11, 48, 1, true), new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `varying vec2 u; uniform vec3 tone; uniform float strength,time;
      void main(){ float line=pow(fract(u.y*1.5-time*.8),7.); gl_FragColor=vec4(tone*1.6,strength*(pow(1.-u.y,1.6)*.45+line*.5*(1.-u.y))); }`,
  }));
  mesh.position.y = 5.5;
  return { mesh, uniforms };
}
