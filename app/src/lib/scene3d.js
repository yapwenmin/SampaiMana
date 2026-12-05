// The 3D flood scene, kept apart from React. Units are metres; the road/ground is y = 0.
// The house floor sits floorM above the ground (steps x step height, as in the forecast).
// Water is drawn at the street's middle estimate; the gauge post shows the low-high range.

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export const DOOR_M = 2.1; // standard Malaysian door height, used to scale a Hi3D model
const DEFAULT_GLB_HEIGHT_M = 5; // a guess for an uncalibrated model: single storey with roof
const STEP_DEPTH_M = 0.28;

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
const box = (w, h, d, material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);

function label(text, className) {
  const el = document.createElement('div');
  el.className = className;
  el.textContent = text;
  return new CSS2DObject(el);
}

function disposeTree(obj) {
  obj.traverse((o) => {
    o.geometry?.dispose();
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    ms.forEach((m) => {
      Object.values(m).forEach((v) => v?.isTexture && v.dispose());
      m.dispose();
    });
    if (o.isCSS2DObject) o.element.remove();
  });
}

/** A single-storey terrace house with steps, a car and a person for scale. */
export function buildDemoHouse(floorM, steps) {
  const g = new THREE.Group();
  const W = 7;
  const D = 10;
  const WALL_H = 3.1;
  const front = D / 2;

  if (floorM > 0) {
    const plinth = box(W, floorM, D, mat('#a7a39a'));
    plinth.position.y = floorM / 2;
    g.add(plinth);
  }
  const walls = box(W, WALL_H, D, mat('#efe2c4'));
  walls.position.y = floorM + WALL_H / 2;
  g.add(walls);

  // Pitched tile roof, ridge running front to back.
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2 - 0.5, 0);
  shape.lineTo(W / 2 + 0.5, 0);
  shape.lineTo(0, 2.1);
  shape.closePath();
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: D + 1, bevelEnabled: false }), mat('#b4553c'));
  roof.position.set(0, floorM + WALL_H, -D / 2 - 0.5);
  g.add(roof);

  // Front: door on the left, two windows, a porch roof.
  const door = box(0.95, DOOR_M, 0.08, mat('#74472a'));
  door.position.set(-1.9, floorM + DOOR_M / 2, front + 0.02);
  g.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04), mat('#d9b44a', { metalness: 0.8, roughness: 0.3 }));
  knob.position.set(-1.55, floorM + 1.0, front + 0.08);
  g.add(knob);
  for (const x of [0.5, 2.3]) {
    const frame = box(1.3, 1.3, 0.06, mat('#ffffff'));
    frame.position.set(x, floorM + 1.65, front + 0.02);
    const glass = box(1.1, 1.1, 0.06, mat('#8fb8cc', { roughness: 0.2, metalness: 0.1 }));
    glass.position.set(x, floorM + 1.65, front + 0.05);
    g.add(frame, glass);
  }
  const porch = box(W + 0.4, 0.1, 1.6, mat('#9c4a35'));
  porch.position.set(0, floorM + 2.75, front + 0.8);
  g.add(porch);

  // Steps up to the door: the lowest is furthest out, the top one is level with the floor.
  const stepMat = mat('#bdb8ad');
  for (let k = 0; k < steps; k++) {
    const h = (floorM * (k + 1)) / steps;
    const s = box(1.4, h, STEP_DEPTH_M, stepMat);
    s.position.set(-1.9, h / 2, front + (steps - 1 - k) * STEP_DEPTH_M + STEP_DEPTH_M / 2);
    g.add(s);
  }

  // A car in the driveway: the thing people most often lose.
  const car = new THREE.Group();
  const body = box(1.8, 0.65, 4.3, mat('#c0392b', { roughness: 0.4, metalness: 0.3 }));
  body.position.y = 0.55;
  const cabin = box(1.6, 0.55, 2.2, mat('#2c3e50', { roughness: 0.3 }));
  cabin.position.set(0, 1.15, -0.2);
  car.add(body, cabin);
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.25, 20).rotateZ(Math.PI / 2);
  for (const [x, z] of [[-0.85, 1.35], [0.85, 1.35], [-0.85, -1.35], [0.85, -1.35]]) {
    const w = new THREE.Mesh(wheelGeo, mat('#1b1b1b'));
    w.position.set(x, 0.32, z);
    car.add(w);
  }
  car.position.set(1.8, 0, front + 3.2);
  g.add(car);

  // A 1.6 m adult at the door, standing on the floor level.
  g.add(person(-0.9, floorM, front + 0.6));
  g.userData.gauge = new THREE.Vector3(-3.0, 0, front + 0.5);
  return g;
}

function person(x, y, z) {
  const p = new THREE.Group();
  const m = mat('#5d6d7e');
  const bodyMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.0, 4, 12), m);
  bodyMesh.position.y = 0.7;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), m);
  head.position.y = 1.48;
  p.add(bodyMesh, head);
  p.position.set(x, y, z);
  return p;
}

export function createFloodScene(container, { onPick } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.appendChild(renderer.domElement);
  const labels = new CSS2DRenderer();
  labels.domElement.className = 'h3d-labels';
  container.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#cfdde6');
  scene.fog = new THREE.Fog('#cfdde6', 35, 80);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  camera.position.set(11, 6.5, 17);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.5, 2);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 4;
  controls.maxDistance = 45;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.35;
  controls.addEventListener('start', () => (controls.autoRotate = false));

  // Soft reflections, so the water and the car read as shiny rather than flat.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envMap;
  scene.environmentIntensity = 0.3;
  scene.add(new THREE.HemisphereLight('#ffffff', '#6b7f5a', 1.1));
  const sun = new THREE.DirectionalLight('#fff4e0', 2.0);
  sun.position.set(8, 14, 10);
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), mat('#7d9e64'));
  const road = new THREE.Mesh(new THREE.PlaneGeometry(120, 6).rotateX(-Math.PI / 2), mat('#55585c'));
  road.position.set(0, 0.01, 13);
  scene.add(ground, road);

  // Water: a wavy translucent sheet, eased towards the target level.
  const waterGeo = new THREE.PlaneGeometry(120, 120, 60, 60).rotateX(-Math.PI / 2);
  const basePos = waterGeo.attributes.position.array.slice();
  const water = new THREE.Mesh(
    waterGeo,
    new THREE.MeshStandardMaterial({
      color: '#7b6a48', // flood water is muddy brown, not pool blue
      transparent: true,
      opacity: 0.68,
      roughness: 0.06,
      metalness: 0.25,
      depthWrite: false,
    }),
  );
  water.renderOrder = 2;
  scene.add(water);

  const gauge = new THREE.Group();
  scene.add(gauge);
  let house = null;
  let houseKind = null;
  let floorM = 0;
  let level = 0;
  let target = 0;
  let marker = null;
  let disposed = false;

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    labels.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const t = clock.getElapsedTime();
    level += (target - level) * 0.06;
    water.visible = level > 0.015;
    water.position.y = level;
    const p = waterGeo.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      p[i + 1] = basePos[i + 1] + 0.04 * Math.sin(basePos[i] * 0.7 + t * 1.6) + 0.03 * Math.cos(basePos[i + 2] * 0.9 + t * 1.1);
    }
    waterGeo.attributes.position.needsUpdate = true;
    waterGeo.computeVertexNormals();
    controls.update();
    renderer.render(scene, camera);
    labels.render(scene, camera);
  });

  // Tap (not drag) on the house model -> onPick(world point).
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => (down = { x: e.clientX, y: e.clientY }));
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down || !onPick || !house || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    const r = renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObject(house, true)[0];
    if (hit) onPick(hit.point.clone());
  });

  function setHouse(obj, kind) {
    if (house) {
      scene.remove(house);
      disposeTree(house);
    }
    house = obj;
    houseKind = kind;
    scene.add(house);
  }

  /** Box of the current house, for placing the gauge and framing the camera. */
  const houseBox = () => new THREE.Box3().setFromObject(house);

  return {
    showDemoHouse(floor, steps) {
      floorM = floor;
      setHouse(buildDemoHouse(floor, steps), 'demo');
    },

    /** Loads a GLB. calib = { s, y } from a door calibration, or null to guess the size. */
    async showGlb(url, floor, calib) {
      floorM = floor;
      const gltf = await new GLTFLoader().loadAsync(url);
      if (disposed) return;
      const wrap = new THREE.Group();
      const model = gltf.scene;
      wrap.add(model);
      // Centre the model on the origin in x/z, in its own units.
      const b = new THREE.Box3().setFromObject(model);
      const c = b.getCenter(new THREE.Vector3());
      model.position.set(-c.x, -b.min.y, -c.z);
      if (calib) {
        wrap.scale.setScalar(calib.s);
        wrap.position.y = calib.y;
      } else {
        const h = b.max.y - b.min.y || 1;
        wrap.scale.setScalar(DEFAULT_GLB_HEIGHT_M / h);
        wrap.position.y = 0;
      }
      setHouse(wrap, 'glb');
    },

    /**
     * Door calibration: bottom and top of the front door (world points) -> new scale so the door
     * is DOOR_M tall and its bottom sits on the floor level. Returns { s, y } to save.
     */
    calibrate(bottom, top) {
      if (houseKind !== 'glb') return null;
      const s0 = house.scale.x;
      const y0 = house.position.y;
      const ly1 = (bottom.y - y0) / s0;
      const ly2 = (top.y - y0) / s0;
      if (Math.abs(ly2 - ly1) < 1e-6) return null;
      const s = DOOR_M / Math.abs(ly2 - ly1);
      const y = floorM - s * Math.min(ly1, ly2);
      house.scale.setScalar(s);
      house.position.y = y;
      return { s, y };
    },

    showMarker(point) {
      if (marker) {
        scene.remove(marker);
        disposeTree(marker);
        marker = null;
      }
      if (!point) return;
      marker = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), new THREE.MeshBasicMaterial({ color: '#ff3b30' }));
      marker.position.copy(point);
      scene.add(marker);
    },

    /**
     * Water and gauge. streetCm = {lo, mid, hi} above the road; bands = meta.bands (cm above floor).
     * names: band key -> short label in the current language.
     */
    setFlood({ streetCm, bands, names, waterLabel }) {
      target = Math.max(0, streetCm.mid) / 100;
      gauge.children.slice().forEach((c) => {
        gauge.remove(c);
        disposeTree(c);
      });
      if (!house) return;
      if (house.userData.gauge) {
        gauge.position.copy(house.userData.gauge);
      } else {
        const b = houseBox();
        gauge.position.set(b.min.x - 0.4, 0, b.max.z + 0.4);
      }

      const top = Math.max(floorM + 2, streetCm.hi / 100 + 0.3);
      const pole = box(0.08, top, 0.08, mat('#f5f5f5'));
      pole.position.y = top / 2;
      gauge.add(pole);

      // Forecast range (low-high) as a coloured sleeve on the post.
      const lo = Math.max(0, streetCm.lo) / 100;
      const hi = Math.max(lo + 0.02, streetCm.hi / 100);
      const sleeve = box(0.16, hi - lo, 0.16, new THREE.MeshBasicMaterial({ color: '#ff7a00', transparent: true, opacity: 0.85 }));
      sleeve.position.y = (lo + hi) / 2;
      gauge.add(sleeve);

      // Body-height ticks, measured from the house floor like the forecast bands.
      const floorTick = box(0.4, 0.02, 0.02, mat('#222'));
      floorTick.position.y = floorM;
      gauge.add(floorTick);
      const fl = label(names.floor, 'h3d-tick');
      fl.position.set(-0.25, floorM, 0);
      fl.center.set(1, 0.5);
      gauge.add(fl);
      for (const band of bands) {
        if (!band.lo || band.lo < 20) continue;
        const y = floorM + band.lo / 100;
        const tick = box(0.3, 0.015, 0.015, mat('#222'));
        tick.position.y = y;
        gauge.add(tick);
        const l = label(names[band.key], 'h3d-tick');
        l.position.set(-0.25, y, 0);
        l.center.set(1, 0.5);
        gauge.add(l);
      }
      if (waterLabel && target > 0.015) {
        const wl = label(waterLabel, 'h3d-water');
        wl.position.set(0.25, target, 0);
        wl.center.set(0, 0.5);
        gauge.add(wl);
      }
    },

    resetView() {
      camera.position.set(11, 6.5, 17);
      controls.target.set(0, 1.5, 2);
      controls.autoRotate = true;
    },

    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      ro.disconnect();
      controls.dispose();
      disposeTree(scene);
      envMap.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      labels.domElement.remove();
    },
  };
}
