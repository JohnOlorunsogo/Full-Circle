import type { Home } from "@full-circle/core";
import {
  CapsuleGeometry, CatmullRomCurve3, DirectionalLight, Fog, Group, HalfFloatType, HemisphereLight, Mesh, MeshPhysicalMaterial, CustomToneMapping,
  PCFShadowMap, PerspectiveCamera, CircleGeometry, Scene, ShaderChunk, type Texture, TubeGeometry, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import type { BuildingKind } from "../kinds.ts";
import { PLOT, buildHome, paint, type HomeModel } from "./home.ts";
import { LOOKS, copyLook, mixLooks, type LookName } from "./looks.ts";
import { DECK, MOVE_GAP, RADIUS, beam, blocks, district, move, onRing, park, reflections, sky, streets, track, turn } from "./surroundings.ts";

type Spot = { on: "ring"; i: number; n: number } | { on: "row"; i: number; n: number } | { on: "district"; d: number; i: number; n: number };
export type CityHome = { home: Home; kind: BuildingKind; color: string; spot: Spot; dark?: boolean; yes?: boolean };
export type CityMove = { from: string; to: string; i: number; n: number; cut: boolean };
export type CityState = {
  homes: CityHome[];
  moves?: CityMove[];
  /** Whether the moves make a whole ring. */
  closed?: boolean;
  /** Colors of the landlords being asked, by their place in the city. */
  asking?: { d: number; color: string }[];
};
/** Where a home stands on screen, in pixels from the canvas's top left corner. */
export type Place = { x: number; top: number; base: number; half: number };
type Rect = { x: number; y: number; width: number; height: number };
type Options = { ring: boolean; districts?: number; look: LookName; still: boolean; onPlaces: (places: Map<string, Place>) => void; onFail: () => void };

type Actor = { model: HomeModel; spot: string; onStage: boolean; from: Vector3; to: Vector3; scale: number; fromScale: number; toScale: number; t: number; wait: number; dark: number; darkTo: number; yes: number; yesTo: number; leaving: boolean };

// Bright lights roll off softly, and dark blues stay as they are. The built-in curves push them to black or pure blue.
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace("vec3 CustomToneMapping( vec3 color ) { return color; }", `
  vec3 CustomToneMapping(vec3 color){
    color*=toneMappingExposure;
    float peak=max(color.r,max(color.g,color.b)), start=.76;
    if(peak<start) return color;
    float k=1.-start, top=1.-k*k/(peak+k-start);
    return mix(color*top/peak,vec3(top),1.-1./(.15*(peak-top)+1.));
  }`);

const FIELD = 33;
const HALF_FIELD = Math.tan((FIELD / 2) * (Math.PI / 180));
const smooth = (t: number) => t * t * (3 - 2 * t);
const settle = (t: number) => 1 - (1 - t) ** 4;
const toward = (now: number, goal: number, step: number) => (now < goal ? Math.min(goal, now + step) : Math.max(goal, now - step));

/** The city, and the ring that runs through it. It only draws while something is moving. */
export class City {
  #o: Options;
  #renderer: WebGLRenderer;
  #scene = new Scene();
  #camera = new PerspectiveCamera(FIELD, 1, 1, 320);
  #composer: EffectComposer;
  #bloom: UnrealBloomPass;
  #sun = new DirectionalLight();
  #fill = new HemisphereLight();
  #fog = new Fog(0, 1, 100);
  #sky = sky();
  #ground = streets(this.#sky.uniforms);
  #blocks: ReturnType<typeof blocks>;
  #park: ReturnType<typeof park>;
  #track?: ReturnType<typeof track>;
  #reflections = new Map<LookName, Texture>();

  #actors = new Map<string, Actor>();
  #moves: { key: string; cut: number; i: number; n: number; wait: number; part: ReturnType<typeof move>; pod: Group; podSkin: MeshPhysicalMaterial }[] = [];
  #beams = new Map<number, ReturnType<typeof beam> & { goal: number }>();
  #closed = false;
  #movesKey = "";
  /** Seconds since everyone set off. Below zero they are waiting; past the end they have arrived. */
  #trip = Infinity;

  #look = copyLook(LOOKS.night);
  #from = copyLook(LOOKS.night);
  #lookName: LookName;
  #lookT = 1;
  #painted = false;

  #size = { width: 1, height: 1 };
  #free: Rect = { x: 0, y: 0, width: 1, height: 1 };
  #rest = { distance: 50, x: 0, y: 0 };
  #view = { distance: 50, x: 0, y: 0 };
  #arrive = 0;
  #pointer = new Vector2();
  #lean = new Vector2();

  #time = 0;
  #last = 0;
  #request = 0;
  #seen = true;
  #odd = false;
  #dirty = true;
  #frames: number[] = [];
  #quality = 2;
  #watch: IntersectionObserver;

  constructor(canvas: HTMLCanvasElement, options: Options) {
    this.#o = options;
    this.#lookName = options.look;
    this.#look = copyLook(LOOKS[options.look]);
    if (options.still) this.#arrive = 1;
    // Fails on computers that would have to draw this without a graphics chip, and the page shows a flat ring instead.
    const r = this.#renderer = new WebGLRenderer({ canvas, antialias: false, failIfMajorPerformanceCaveat: true, powerPreference: "high-performance" });
    r.toneMapping = CustomToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    canvas.addEventListener("webglcontextlost", this.#lost);

    const s = this.#scene;
    s.fog = this.#fog;
    this.#blocks = blocks(options.ring, options.districts ?? 0, this.#sky.uniforms);
    this.#park = park(options.ring);
    const ground = new Mesh(new CircleGeometry(220, 64).rotateX(-Math.PI / 2), this.#ground);
    ground.receiveShadow = true;
    s.add(this.#sky.mesh, this.#fill, this.#sun, ground, this.#blocks.mesh, ...this.#park.meshes);
    if (options.ring) { this.#track = track(); s.add(...this.#track.meshes); }
    this.#sun.castShadow = true;
    this.#sun.shadow.mapSize.set(4096, 4096);
    Object.assign(this.#sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 1, far: 130 });
    this.#sun.shadow.radius = 4;
    this.#sun.shadow.bias = -0.0004;
    this.#sun.shadow.normalBias = 0.04;

    this.#composer = new EffectComposer(r, new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }));
    this.#bloom = new UnrealBloomPass(new Vector2(1, 1), 0, 0.65, 0.95);
    this.#composer.addPass(new RenderPass(s, this.#camera));
    this.#composer.addPass(this.#bloom);
    this.#composer.addPass(new OutputPass());

    this.#watch = new IntersectionObserver(([e]) => { this.#seen = e!.isIntersecting; this.#wake(); });
    this.#watch.observe(canvas);
    document.addEventListener("visibilitychange", this.#wake);
    if (!options.still && matchMedia("(hover: hover)").matches) addEventListener("pointermove", this.#point, { passive: true });
  }

  #lost = (e: Event) => { e.preventDefault(); this.destroy(); this.#o.onFail(); };
  #point = (e: PointerEvent) => { this.#pointer.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1); this.#wake(); };
  #wake = () => {
    if (this.#request || !this.#seen || document.hidden) return;
    this.#last = 0;
    this.#request = requestAnimationFrame(this.#frame);
  };
  #change() { this.#dirty = true; this.#wake(); }

  destroy() {
    cancelAnimationFrame(this.#request);
    this.#seen = false;
    this.#watch.disconnect();
    document.removeEventListener("visibilitychange", this.#wake);
    removeEventListener("pointermove", this.#point);
    this.#renderer.domElement.removeEventListener("webglcontextlost", this.#lost);
    this.#composer.dispose();
    this.#renderer.dispose();
  }

  /** `free` is the part of the canvas that no panel covers. The ring is fitted there. */
  fit(width: number, height: number, free: Rect) {
    const grown = width !== this.#size.width || height !== this.#size.height;
    this.#size = { width, height };
    this.#free = free;
    if (grown) {
      const ratio = Math.min(devicePixelRatio, this.#quality);
      this.#renderer.setPixelRatio(ratio);
      this.#renderer.setSize(width, height, false);
      this.#composer.setPixelRatio(ratio);
      this.#composer.setSize(width, height);
      this.#sky.uniforms.grain.value = 1.6 * ratio;
      this.#sky.uniforms.tall.value = height * ratio;
    }
    this.#frameUp(grown);
  }
  #frameUp(jump: boolean) {
    const { width, height } = this.#size;
    const f = this.#free;
    const row = Math.max(1, [...this.#actors.values()].filter((a) => a.onStage).length);
    const narrow = width < 640;
    // How far the picture reaches from its middle, in street units, and the room its labels need, in pixels.
    const [wide, above, below, over, under] = this.#o.ring ? [2 * (RADIUS + PLOT) + 0.6, 7.4, 6.2, row > 3 ? 112 : narrow ? 92 : 76, narrow ? 92 : 76] : [row * ROW_GAP, 7.4, 2.2, 90, 10];
    const scale = Math.max(4, Math.min((f.width * 0.97) / wide / 1.07, (f.height - over - under) / (above + below), 44));
    const spare = f.height - over - under - (above + below) * scale;
    this.#rest = { distance: height / 2 / HALF_FIELD / scale, x: f.x + f.width / 2 - width / 2, y: f.y + over + above * scale + spare / 2 - height / 2 };
    if (jump) this.#view = { ...this.#rest };
    this.#change();
  }

  setLook(name: LookName) {
    if (name === this.#lookName) return;
    this.#from = copyLook(this.#look);
    this.#lookName = name;
    this.#lookT = this.#o.still ? 1 : 0;
    this.#painted = false;
    this.#change();
  }

  set(state: CityState) {
    const keep = new Set<string>();
    let fresh = 0;
    for (const h of state.homes) {
      keep.add(h.home.id);
      const spot = `${JSON.stringify(h.spot)}`;
      const { at, scale } = place(h.spot, this.#o.districts ?? 0);
      let a = this.#actors.get(h.home.id);
      if (!a) {
        const model = buildHome(h.home, h.kind, h.color);
        a = { model, spot, onStage: false, from: at, to: at, scale: 0, fromScale: 0, toScale: scale, t: this.#o.still ? 1 : 0, wait: fresh++ * 0.14, dark: h.dark ? 1 : 0, darkTo: 0, yes: 0, yesTo: 0, leaving: false };
        model.group.position.copy(at);
        this.#scene.add(model.group);
        this.#actors.set(h.home.id, a);
      } else if (a.spot !== spot || a.leaving) {
        Object.assign(a, { spot, from: a.model.group.position.clone(), to: at, fromScale: a.scale, toScale: scale, t: this.#o.still ? 1 : 0, wait: 0, leaving: false });
      }
      a.onStage = h.spot.on !== "district";
      a.darkTo = h.dark ? 1 : 0;
      a.yesTo = h.yes ? 1 : 0;
    }
    for (const [id, a] of this.#actors) {
      if (keep.has(id) || a.leaving) continue;
      Object.assign(a, { leaving: true, onStage: false, from: a.model.group.position.clone(), to: a.model.group.position.clone(), fromScale: a.scale, toScale: 0, t: this.#o.still ? 1 : 0, wait: 0 });
    }
    this.#setMoves(state.moves ?? [], state.closed ?? false);
    for (const b of this.#beams.values()) b.goal = 0;
    for (const { d, color } of state.asking ?? []) {
      let b = this.#beams.get(d);
      if (!b) {
        b = { ...beam(paint(color)), goal: 0 };
        const at = district(d, this.#o.districts ?? 1);
        b.mesh.position.set(at.x, 5.5, at.z);
        this.#scene.add(b.mesh);
        this.#beams.set(d, b);
      }
      b.goal = 1;
    }
    this.#painted = false;
    this.#frameUp(false);
    this.#change();
  }

  #setMoves(moves: CityMove[], closed: boolean) {
    const key = moves.map((m) => `${m.from}>${m.to}:${m.i}/${m.n}`).join();
    if (key !== this.#movesKey) {
      const before = new Set(this.#moves.map((m) => m.key));
      for (const m of this.#moves) { this.#scene.remove(m.part.mesh, m.pod); m.part.mesh.geometry.dispose(); m.part.mesh.material.dispose(); }
      let wait = 0.35;
      this.#moves = moves.map((m) => {
        const [a, b] = [turn(m.i, m.n) + MOVE_GAP, turn(m.i + 1, m.n) - MOVE_GAP];
        const points = Array.from({ length: 48 }, (_, k) => onRing(a + ((b - a) * k) / 47, DECK + 0.27));
        const part = move(new TubeGeometry(new CatmullRomCurve3(points), 96, 0.15, 10), paint(m.from), paint(m.to));
        const podSkin = new MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.2, clearcoat: 1, emissive: paint(m.from) });
        const pod = new Group();
        const shell = new Mesh(new CapsuleGeometry(0.46, 1.15, 8, 24).rotateZ(Math.PI / 2), podSkin);
        const glass = new Mesh(new CapsuleGeometry(0.4, 1.0, 6, 20).rotateZ(Math.PI / 2).translate(0, 0.17, 0), new MeshPhysicalMaterial({ color: "#1a2a55", roughness: 0.08, metalness: 0.5, clearcoat: 1 }));
        shell.castShadow = true;
        pod.add(shell, glass);
        pod.visible = false;
        this.#scene.add(part.mesh, pod);
        const id = `${m.from}>${m.to}:${m.i}/${m.n}`;
        const known = before.has(id);
        const made = { key: id, cut: m.cut ? 1 : 0, i: m.i, n: m.n, wait: known ? 0 : wait, part, pod, podSkin };
        if (known || this.#o.still) part.uniforms.drawn.value = 1; else wait += 0.42;
        return made;
      });
      this.#movesKey = key;
      this.#trip = closed && !this.#o.still ? -(wait + 0.55) : Infinity;
    }
    moves.forEach((m, i) => { this.#moves[i]!.cut = m.cut ? 1 : 0; });
    this.#closed = closed;
    if (!closed) this.#trip = Infinity;
  }

  /** Sends every household round the ring again. */
  replay() { if (this.#closed && !this.#o.still) { this.#trip = 0; this.#wake(); } }

  #frame = (now: number) => {
    this.#request = 0;
    const dt = this.#last ? Math.min(0.05, (now - this.#last) / 1000) : 1 / 60;
    if (this.#last) this.#judge(now - this.#last);
    this.#last = now;
    this.#time += dt;
    const busy = this.#step(dt);
    const idle = this.#closed && !this.#o.still;
    // Light runs round a closed ring all the time. Half the frames are enough for that.
    this.#odd = !this.#odd;
    if (busy || this.#dirty || (idle && this.#odd)) this.#draw(busy || this.#dirty);
    this.#dirty = false;
    if ((busy || idle) && this.#seen && !document.hidden) this.#request = requestAnimationFrame(this.#frame);
  };

  /** Turns the quality down on a computer that can't keep up. */
  #judge(ms: number) {
    if (this.#quality < 1 || this.#time < 1) return;
    this.#frames.push(ms);
    if (this.#frames.length < 45) return;
    const typical = this.#frames.sort((a, b) => a - b)[22]!;
    this.#frames = [];
    if (typical < 30) return;
    this.#quality = this.#quality === 2 ? 1 : 0.75;
    if (this.#quality < 1) this.#renderer.shadowMap.enabled = false;
    const { width, height } = this.#size;
    this.#size = { width: 0, height: 0 };
    this.fit(width, height, this.#free);
  }

  #step(dt: number) {
    let busy = false;
    let shadows = false;
    if (this.#lookT < 1) {
      this.#lookT = Math.min(1, this.#lookT + dt / 1.6);
      mixLooks(this.#from, LOOKS[this.#lookName], smooth(this.#lookT), this.#look);
      this.#painted = false;
      busy = shadows = true;
    } else if (!this.#painted) this.#look = copyLook(LOOKS[this.#lookName]);

    for (const [id, a] of this.#actors) {
      if (a.wait > 0) { a.wait -= dt; busy = true; continue; }
      if (a.t < 1) {
        a.t = Math.min(1, a.t + dt / 1.15);
        const far = a.from.distanceTo(a.to);
        const { group } = a.model;
        group.position.lerpVectors(a.from, a.to, smooth(a.t));
        group.position.y += Math.sin(a.t * Math.PI) * Math.min(5, far * 0.3);
        a.scale = a.fromScale + (a.toScale - a.fromScale) * settle(a.t);
        busy = shadows = true;
      } else { a.model.group.position.copy(a.to); a.scale = a.toScale; }
      if (a.leaving && a.t >= 1) { this.#scene.remove(a.model.group); a.model.dispose(); this.#actors.delete(id); shadows = true; continue; }
      a.model.group.visible = a.scale > 0.001;
      a.model.group.scale.set(a.scale, a.fromScale === 0 ? a.scale * smooth(Math.min(1, a.t * 1.1)) + 0.001 : a.scale, a.scale);
      if (a.dark !== a.darkTo || a.yes !== a.yesTo) {
        const step = this.#o.still ? 1 : dt / 0.8;
        a.dark = toward(a.dark, a.darkTo, step);
        a.yes = toward(a.yes, a.yesTo, step);
        this.#painted = false;
        busy = true;
      }
    }

    for (const m of this.#moves) {
      const u = m.part.uniforms;
      if (m.wait > 0) { m.wait -= dt; busy = true; }
      else if (u.drawn.value < 1) { u.drawn.value = Math.min(1, u.drawn.value + dt / 0.55); busy = true; }
      if (u.cut.value !== m.cut) { u.cut.value = toward(u.cut.value, m.cut, this.#o.still ? 1 : dt / 0.35); busy = true; }
      u.time.value = this.#time;
      u.flow.value = this.#closed && !this.#o.still ? 1 : 0;
    }
    const LASTS = 3.2;
    if (this.#trip < LASTS) {
      this.#trip += dt;
      const t = this.#trip / LASTS;
      for (const m of this.#moves) {
        m.pod.visible = t > 0 && t < 1;
        if (!m.pod.visible) continue;
        const angle = turn(m.i, m.n) + 0.22 + (turn(1, m.n) - turn(0, m.n) - 0.44) * smooth(t);
        m.pod.position.copy(onRing(angle, DECK + 0.78));
        m.pod.rotation.y = -angle - Math.PI / 2;
        m.pod.scale.setScalar(Math.min(1, t * 12, (1 - t) * 12));
      }
      busy = shadows = true;
    }
    for (const b of this.#beams.values()) {
      const u = b.uniforms;
      if (u.strength.value !== b.goal || b.goal) { u.strength.value = toward(u.strength.value, b.goal, dt / 0.4); u.time.value = this.#time; busy = true; }
      b.mesh.visible = u.strength.value > 0;
    }

    if (this.#arrive < 1) { this.#arrive = Math.min(1, this.#arrive + dt / 2.6); busy = true; }
    const ease = this.#o.still ? 1 : 1 - Math.exp(-dt * 5);
    for (const k of ["distance", "x", "y"] as const) {
      const gap = this.#rest[k] - this.#view[k];
      if (Math.abs(gap) > (k === "distance" ? 0.02 : 0.4)) { this.#view[k] += gap * ease; busy = true; } else this.#view[k] = this.#rest[k];
    }
    if (this.#lean.distanceTo(this.#pointer) > 0.004) { this.#lean.lerp(this.#pointer, 1 - Math.exp(-dt * 3)); busy = true; }

    if (!this.#painted) { this.#paint(); shadows = true; }
    if (shadows) this.#renderer.shadowMap.needsUpdate = true;
    return busy;
  }

  #paint() {
    const { color: c, n, sunAt } = this.#look;
    const u = this.#sky.uniforms;
    for (const k of ["zenith", "upper", "low", "haze"] as const) u[k].value.copy(c[k]!);
    u.stars.value = n.stars;
    this.#fog.color.copy(c.haze!);
    this.#sun.color.copy(c.sun!);
    this.#sun.intensity = n.sun;
    this.#sun.position.copy(sunAt);
    this.#fill.color.copy(c.above!);
    this.#fill.groundColor.copy(c.below!);
    this.#fill.intensity = n.fill;
    this.#ground.color.copy(c.ground!);
    this.#ground.roughness = 1 - n.shine;
    this.#ground.metalness = n.shine * 0.5;
    this.#blocks.material.color.copy(c.block!);
    const w = this.#blocks.uniforms;
    w.uWindow.value.copy(c.window!);
    w.uLit.value.copy(c.windowLit!);
    w.uAmount.value = n.windowAmount;
    w.uShare.value = n.litShare;
    w.uShade.value = n.shade;
    this.#park.leaves.color.copy(c.leaf!);
    this.#park.grass.color.copy(c.leaf!).lerp(c.ground!, 0.6);
    this.#park.water.color.copy(c.upper!);
    if (this.#track) {
      this.#track.surface.color.copy(c.ring!);
      this.#track.light.color.copy(c.edge!);
      this.#track.light.opacity = n.edge;
    }
    for (const a of this.#actors.values()) a.model.paint(this.#look, a.dark, a.yes);
    for (const m of this.#moves) { m.part.uniforms.power.value = n.track; m.podSkin.emissiveIntensity = n.homeGlow * 1.5; }
    // What things reflect can't be mixed, so it changes half way, while it is faint.
    const t = this.#lookT;
    const name = t < 0.5 ? (this.#lookName === "day" ? "night" : "day") : this.#lookName;
    if (!this.#reflections.has(name)) this.#reflections.set(name, reflections(this.#renderer, LOOKS[name]));
    this.#scene.environment = this.#reflections.get(name)!;
    this.#scene.environmentIntensity = n.reflect * (1 - 0.8 * Math.sin(Math.min(1, t) * Math.PI));
    this.#bloom.strength = n.bloom;
    this.#bloom.enabled = n.bloom > 0.01 && this.#quality >= 1;
    this.#renderer.toneMappingExposure = n.exposure;
    this.#painted = true;
  }

  #draw(moved: boolean) {
    const { width, height } = this.#size;
    if (width < 2 || height < 2) return;
    if (moved) {
      const start = 1 - settle(this.#arrive);
      const rise = ((this.#o.ring ? 19 : 11) + start * 16 + this.#lean.y * 1.6) * (Math.PI / 180);
      const around = (this.#lean.x * 3.2 + start * -26) * (Math.PI / 180);
      const distance = this.#view.distance * (1 + start * 0.28);
      const middle = this.#o.ring ? DECK : 0;
      const c = this.#camera;
      c.aspect = width / height;
      c.far = distance + 160;
      c.position.set(Math.sin(around) * Math.cos(rise) * distance, middle + Math.sin(rise) * distance, Math.cos(around) * Math.cos(rise) * distance);
      c.lookAt(0, middle, 0);
      c.setViewOffset(width, height, -this.#view.x, -this.#view.y, width, height);
      c.updateMatrixWorld();
      this.#fog.near = distance + this.#look.n.near;
      this.#fog.far = distance + this.#look.n.far;
      // The street has faded out by here, so this is where the sky starts.
      const edge = new Vector3(c.position.x, 0, c.position.z).multiplyScalar(-(this.#look.n.far * 0.9) / distance).setY(0).project(c);
      this.#sky.uniforms.horizon.value = (edge.y + 1) / 2;
      this.#places();
    }
    this.#composer.render();
  }

  #places() {
    const { width, height } = this.#size;
    const v = new Vector3();
    const at = (x: number, y: number, z: number) => { v.set(x, y, z).project(this.#camera); return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height }; };
    const found = new Map<string, Place>();
    for (const [id, a] of this.#actors) {
      if (!a.onStage || a.wait > 0) continue;
      const { x, y, z } = a.model.group.position;
      const middle = at(x, y, z);
      found.set(id, { x: middle.x, top: at(x, y + a.model.height * a.model.group.scale.y + 0.3, z).y, base: at(x, y - 0.2, z + PLOT).y, half: at(x + 2.35, y, z).x - middle.x });
    }
    this.#o.onPlaces(found);
  }
}

const ROW_GAP = 7.4;
function place(s: Spot, districts: number) {
  if (s.on === "ring") return { at: onRing(turn(s.i, s.n)), scale: 1 };
  if (s.on === "row") return { at: new Vector3((s.i - (s.n - 1) / 2) * ROW_GAP, 0, 0), scale: 1 };
  const middle = district(s.d, districts);
  return { at: new Vector3(middle.x + (s.i - (s.n - 1) / 2) * 3.7, 0, middle.z + (s.i % 2) * 1.2), scale: 0.6 };
}
