// Geometric units: G = c = 1, rs = 2M.
// Two slices of the same Schwarzschild spacetime:
//   flamm — t = const, equatorial geometry embedded by Flamm's paraboloid
//   pg    — Painlevé–Gullstrand, spatial slices exactly flat, radial rain v = -sqrt(rs/r)

const R_STAR = 3.2;
const R_MAX = 15;
const RS_MIN = 0.35;
const RS_MAX = 8;
const RAIN_N = 80;

let rs = 0.9;
let dist = 26;
let theta = 0.7;
let elev = 0.42;
let dragging = false;
let lastX = 0;
let lastY = 0;
let slice = "flamm";
let chi = 0;
let massKg = 1.98847e30;
let simT = 0;
let weakDeflection = null;
let weakExpected = null;
let orbitAdvance = null;
let orbitWeak = null;
let retAdvance = null;
let proShown = false;
let retShown = false;

let scene, camera, renderer;
let gridGroup, rayGroup, markerGroup, clockGroup;
let glow;
let hawkingGeom, hawkingMat, hawkingPoints;
const quanta = [];
const MAX_Q = 500;
let rayDots = [];
let builtRs = -1;
let builtSlice = "";
let builtChi = -1;
let twistGroup;

let plungeMesh;
let plungeTrailLine;
let plungeTrail = [];
let plungePhase = "fall";
let plungeFade = 1;
let shardMeshes = [];
let plungeR = 6;
let plungeHold = 0;
const plungePhi = 2.35;
let rain = [];
let rainGeom, rainPoints;

function collapsed() { return rs >= R_STAR; }

function zInterior(r, massRs, R) {
  const a = massRs / (R * R * R);
  return (1 / Math.sqrt(a)) * (1 - Math.sqrt(Math.max(0, 1 - a * r * r)));
}

function zAt(r) {
  if (slice === "pg") return 0;
  if (collapsed()) {
    if (r <= rs) return 0;
    return 2 * Math.sqrt(rs * (r - rs));
  }
  if (r <= R_STAR) return zInterior(r, rs, R_STAR);
  const zR = zInterior(R_STAR, rs, R_STAR);
  return zR + 2 * Math.sqrt(rs * (r - rs)) - 2 * Math.sqrt(rs * (R_STAR - rs));
}

function lapseAt(r) {
  if (r <= rs * 1.0000001 && collapsed()) return 0;
  if (!collapsed() && r <= R_STAR) {
    const v = 1.5 * Math.sqrt(Math.max(0, 1 - rs / R_STAR))
      - 0.5 * Math.sqrt(Math.max(0, 1 - (rs * r * r) / (R_STAR * R_STAR * R_STAR)));
    return Math.max(0, v);
  }
  if (r <= rs) return 0;
  return Math.sqrt(Math.max(0, 1 - rs / r));
}

function embed(r, phi) {
  return new THREE.Vector3(r * Math.cos(phi), zAt(r), r * Math.sin(phi));
}

function equatorPoint(r, phi) {
  const R = slice === "pg" ? cylRadius(r) : r;
  return new THREE.Vector3(R * Math.cos(phi), zAt(r), R * Math.sin(phi));
}

function embedRain(r, theta, phi) {
  const s = Math.sin(theta);
  return new THREE.Vector3(r * s * Math.cos(phi), r * Math.cos(theta), r * s * Math.sin(phi));
}

function blRadius(x, y, z) {
  const a = aSpin();
  const R2 = x * x + y * y;
  if (a < 1e-6) return Math.sqrt(R2 + z * z);
  const z2 = z * z;
  const B = a * a - z2 - R2;
  const disc = Math.max(0, B * B + 4 * a * a * z2);
  return Math.sqrt(Math.max(0, (-B + Math.sqrt(disc)) / 2));
}

function zamoLapse(r) {
  const M = massGeom();
  const a = aSpin();
  const delta = r * r - 2 * M * r + a * a;
  if (delta <= 0) return 0;
  const A = (r * r + a * a) ** 2 - a * a * delta;
  if (!(A > 0)) return 0;
  return Math.sqrt(Math.max(0, delta * r * r / A));
}

function clockLapse(r) {
  if (collapsed() && chi > 0.02) return zamoLapse(r);
  return lapseAt(r);
}

function flowColor(r) {
  const v = riverBeta(Math.max(r, 1e-4));
  const u = Math.min(1, Math.pow(Math.min(v, 1), 0.55));
  if (v <= 1) return [0.28 + 0.72 * u, 0.62 - 0.45 * u, 0.98 - 0.9 * u];
  const k = Math.min(1, (v - 1) / 0.7);
  return [1, 0.18 * (1 - k), 0.06 * (1 - k)];
}

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.18, "rgba(255,236,210,0.95)");
  grd.addColorStop(0.42, "rgba(255,150,60,0.35)");
  grd.addColorStop(1, "rgba(255,80,20,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function massGeom() { return rs / 2; }
function aSpin() { return chi * massGeom(); }
function rPlus() {
  const M = massGeom();
  const disc = Math.max(0, M * M - aSpin() * aSpin());
  return M + Math.sqrt(disc);
}
function riverBeta(r) {
  const R = Math.sqrt(r * r + aSpin() * aSpin());
  return Math.sqrt(Math.max(0, 2 * massGeom() * r)) / Math.max(R, 1e-8);
}
function cylRadius(r) {
  return Math.sqrt(r * r + aSpin() * aSpin());
}
function embedRiver(r, theta, phi) {
  const R = cylRadius(r);
  const s = Math.sin(theta);
  return new THREE.Vector3(R * s * Math.cos(phi), r * Math.cos(theta), R * s * Math.sin(phi));
}
function iscoBL(prograde) {
  const M = massGeom();
  const x = Math.min(0.9999, chi);
  const z1 = 1 + Math.cbrt(1 - x * x) * (Math.cbrt(1 + x) + Math.cbrt(1 - x));
  const z2 = Math.sqrt(3 * x * x + z1 * z1);
  const s = prograde ? -1 : 1;
  return M * (3 + z2 + s * Math.sqrt(Math.max(0, (3 - z1) * (3 + z1 + 2 * z2))));
}
function zamoOmega(r) {
  const M = massGeom();
  const a = aSpin();
  const delta = r * r - 2 * M * r + a * a;
  const denom = (r * r + a * a) ** 2 - a * a * delta;
  if (!(denom > 0)) return 0;
  return (2 * M * a * r) / denom;
}
function kerrTempFactor() {
  const s = Math.sqrt(Math.max(0, 1 - chi * chi));
  return (2 * s) / (1 + s);
}

function lineColor(r) {
  if (slice === "pg") return flowColor(r);
  const a = lapseAt(r);
  if (!collapsed() && r <= R_STAR) return [0.96, 0.48 + 0.25 * a, 0.22];
  const slow = 1 - a;
  return [0.45 + 0.5 * slow, 0.62 + 0.15 * a, 0.98 - 0.35 * slow];
}

function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05060c);
  camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.02, 400);
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  document.getElementById("container").appendChild(renderer.domElement);

  gridGroup = new THREE.Group();
  rayGroup = new THREE.Group();
  markerGroup = new THREE.Group();
  clockGroup = new THREE.Group();
  scene.add(gridGroup, rayGroup, markerGroup, clockGroup);

  glow = new THREE.Mesh(
    new THREE.RingGeometry(1.0, 1.22, 96),
    new THREE.MeshBasicMaterial({
      color: 0xff7722,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.renderOrder = 2;
  scene.add(glow);

  hawkingGeom = new THREE.BufferGeometry();
  hawkingGeom.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX_Q * 3), 3));
  hawkingGeom.setAttribute("color", new THREE.BufferAttribute(new Float32Array(MAX_Q * 3), 3));
  hawkingGeom.setDrawRange(0, 0);
  const spark = glowTexture();
  hawkingMat = new THREE.PointsMaterial({
    map: spark,
    size: 0.42,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true
  });
  hawkingPoints = new THREE.Points(hawkingGeom, hawkingMat);
  hawkingPoints.renderOrder = 4;
  scene.add(hawkingPoints);

  plungeMesh = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(),
    color: 0xffffff,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  plungeMesh.scale.set(0.62, 0.62, 1);
  plungeMesh.renderOrder = 5;
  scene.add(plungeMesh);

  const trailGeom = new THREE.BufferGeometry();
  trailGeom.setAttribute("position", new THREE.BufferAttribute(new Float32Array(48 * 3), 3));
  trailGeom.setAttribute("color", new THREE.BufferAttribute(new Float32Array(48 * 3), 3));
  trailGeom.setDrawRange(0, 0);
  plungeTrailLine = new THREE.Line(trailGeom, new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false
  }));
  plungeTrailLine.visible = false;
  scene.add(plungeTrailLine);

  for (let i = 0; i < 8; i++) {
    const shard = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(),
      color: 0xfff4e4,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    }));
    shard.visible = false;
    shard.renderOrder = 6;
    scene.add(shard);
    shardMeshes.push(shard);
  }

  for (let i = 0; i < RAIN_N; i++) rain.push(spawnRain());
  rainGeom = new THREE.BufferGeometry();
  rainGeom.setAttribute("position", new THREE.BufferAttribute(new Float32Array(RAIN_N * 3), 3));
  rainGeom.setAttribute("color", new THREE.BufferAttribute(new Float32Array(RAIN_N * 3), 3));
  rainPoints = new THREE.Points(rainGeom, new THREE.PointsMaterial({
    map: glowTexture(),
    size: 0.16,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true
  }));
  rainPoints.renderOrder = 4;
  rainPoints.visible = false;
  scene.add(rainPoints);

  makeClocks();
  makeTwist();
  document.getElementById("sliceBtn").addEventListener("click", () => {
    slice = slice === "flamm" ? "pg" : "flamm";
    rebuild(true);
  });
  const spinInput = document.getElementById("spin");
  spinInput.addEventListener("input", () => {
    chi = Number(spinInput.value) / 1000;
    document.getElementById("spinValue").textContent = chi.toFixed(3);
  });
  document.getElementById("massPick").addEventListener("change", (e) => {
    massKg = Number(e.target.value);
  });
  window.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("pointerdown", onDown);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("resize", onResize);
  rebuild(true);
  requestAnimationFrame(animate);
}

function clearGroup(group) {
  while (group.children.length) {
    const child = group.children.pop();
    if (child.geometry) child.geometry.dispose();
    if (child.material) child.material.dispose();
  }
}

function addColoredLine(group, samples, opacity) {
  const geom = new THREE.BufferGeometry();
  const pos = new Float32Array(samples.length * 3);
  const col = new Float32Array(samples.length * 3);
  for (let i = 0; i < samples.length; i++) {
    pos[i * 3] = samples[i].p.x;
    pos[i * 3 + 1] = samples[i].p.y;
    pos[i * 3 + 2] = samples[i].p.z;
    col[i * 3] = samples[i].c[0];
    col[i * 3 + 1] = samples[i].c[1];
    col[i * 3 + 2] = samples[i].c[2];
  }
  geom.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geom.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const line = new THREE.Line(geom, new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity,
    depthWrite: false
  }));
  line.renderOrder = 1;
  group.add(line);
}

function addSolidLoop(group, radius, y, color, opacity) {
  const pts = [];
  const n = 96;
  for (let i = 0; i <= n; i++) {
    const phi = (i / n) * Math.PI * 2;
    pts.push(new THREE.Vector3(radius * Math.cos(phi), y, radius * Math.sin(phi)));
  }
  const geom = new THREE.BufferGeometry().setFromPoints(pts);
  group.add(new THREE.Line(geom, new THREE.LineBasicMaterial({
    color, transparent: true, opacity, depthWrite: false
  })));
}

function addKerrSurface(rFn, color, opacity, wire) {
  const nth = 40;
  const nph = 56;
  const pos = [];
  const idx = [];
  for (let j = 0; j < nth; j++) {
    const th = (Math.PI * j) / (nth - 1);
    const r = rFn(th);
    const R = cylRadius(r);
    for (let i = 0; i < nph; i++) {
      const phi = (2 * Math.PI * i) / nph;
      pos.push(R * Math.sin(th) * Math.cos(phi), r * Math.cos(th), R * Math.sin(th) * Math.sin(phi));
    }
  }
  for (let j = 0; j < nth - 1; j++) {
    for (let i = 0; i < nph; i++) {
      const i2 = (i + 1) % nph;
      const a0 = j * nph + i;
      const b0 = j * nph + i2;
      const c0 = (j + 1) * nph + i;
      const d0 = (j + 1) * nph + i2;
      idx.push(a0, c0, b0, b0, c0, d0);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geom.setIndex(idx);
  const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    wireframe: !!wire
  }));
  mesh.renderOrder = 2;
  markerGroup.add(mesh);
}

function addWireSphere(radius, color, opacity) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 28, 18),
    new THREE.MeshBasicMaterial({
      color, wireframe: true, transparent: true, opacity, depthWrite: false
    })
  );
  mesh.renderOrder = 2;
  markerGroup.add(mesh);
}

function radialSamples() {
  const radii = [];
  if (slice === "pg") {
    const r0 = collapsed() ? Math.max(0.2 * rs, 0.12) : R_STAR;
    const n = 16;
    for (let i = 0; i <= n; i++) radii.push(r0 + (R_MAX - r0) * (i / n));
    return radii;
  }
  if (collapsed()) {
    radii.push(rs);
    const n = 64;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      radii.push(rs + (R_MAX - rs) * Math.pow(t, 1.65));
    }
    return radii;
  }
  const nIn = 28;
  const nOut = 42;
  for (let i = 0; i <= nIn; i++) radii.push((R_STAR * i) / nIn);
  for (let i = 1; i <= nOut; i++) {
    const t = i / nOut;
    radii.push(R_STAR + (R_MAX - R_STAR) * Math.pow(t, 1.3));
  }
  return radii;
}

function ringRadii(samples) {
  const want = slice === "pg" ? 10 : (collapsed() ? 14 : 12);
  const rings = [];
  const step = Math.max(1, Math.floor(samples.length / want));
  for (let i = 0; i < samples.length; i += step) rings.push(samples[i]);
  if (slice !== "pg" && !collapsed()) rings.push(R_STAR);
  rings.push(samples[samples.length - 1]);
  return Array.from(new Set(rings.map((r) => Math.round(r * 1000) / 1000)));
}

function addLattice() {
  const step = 2.7;
  const rmin = collapsed() ? Math.max(0.22 * rs, 0.12) : R_STAR;
  const coords = [];
  for (let v = -R_MAX; v <= R_MAX + 1e-6; v += step) coords.push(v);
  const positions = [];
  const colors = [];
  const n = coords.length;
  function pushSeg(ax, ay, az, bx, by, bz) {
    const mid = Math.hypot((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    if (mid < rmin) return;
    const ra = blRadius(ax, ay, az);
    const rb = blRadius(bx, by, bz);
    if (Math.hypot(ax, ay, az) > R_MAX && Math.hypot(bx, by, bz) > R_MAX) return;
    const ca = flowColor(Math.max(ra, 1e-3));
    const cb = flowColor(Math.max(rb, 1e-3));
    positions.push(ax, ay, az, bx, by, bz);
    colors.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2]);
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      for (let k = 0; k < n - 1; k++) {
        pushSeg(coords[k], coords[i], coords[j], coords[k + 1], coords[i], coords[j]);
        pushSeg(coords[i], coords[k], coords[j], coords[i], coords[k + 1], coords[j]);
        pushSeg(coords[i], coords[j], coords[k], coords[i], coords[j], coords[k + 1]);
      }
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const line = new THREE.LineSegments(geom, new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false
  }));
  gridGroup.add(line);
}

function rebuild(force) {
  if (!force && Math.abs(builtRs - rs) < 1e-6 && builtSlice === slice && Math.abs(builtChi - chi) < 1e-5) return;
  builtRs = rs;
  builtSlice = slice;
  builtChi = chi;
  clearGroup(gridGroup);
  clearGroup(markerGroup);
  clearGroup(rayGroup);
  rayDots.forEach((d) => {
    scene.remove(d.mesh);
    d.mesh.geometry.dispose();
    d.mesh.material.dispose();
  });
  rayDots = [];
  quanta.length = 0;
  resetPlunge();

  const radii = radialSamples();
  const opacity = slice === "pg" ? 0.32 : 0.42;
  const meridians = slice === "pg" ? 24 : 36;
  for (let m = 0; m < meridians; m++) {
    const phi = (m / meridians) * Math.PI * 2;
    addColoredLine(gridGroup, radii.map((r) => ({ p: equatorPoint(r, phi), c: lineColor(r) })), opacity);
  }
  ringRadii(radii).forEach((r) => {
    const samples = [];
    const n = 80;
    for (let i = 0; i <= n; i++) {
      const phi = (i / n) * Math.PI * 2;
      samples.push({ p: equatorPoint(r, phi), c: lineColor(r) });
    }
    addColoredLine(gridGroup, samples, slice === "pg" ? 0.28 : 0.34);
  });

  if (slice === "pg") addLattice();

  const spinning = chi > 0.02 && collapsed() && slice === "pg";
  const photon = 1.5 * rs;
  const isco = 3 * rs;
  const vacuumInner = collapsed() ? rPlus() : R_STAR;
  if (!spinning && photon > vacuumInner && photon < R_MAX) {
    addSolidLoop(markerGroup, photon, zAt(photon), 0xffb03a, 0.95);
    if (slice === "pg") addWireSphere(photon, 0xffb03a, 0.28);
  }
  if (!spinning && isco > vacuumInner && isco < R_MAX) {
    addSolidLoop(markerGroup, isco, zAt(isco), 0x5ddeaf, 0.9);
  }
  if (spinning) {
    const pro = iscoBL(true);
    const ret = iscoBL(false);
    if (pro < R_MAX) addSolidLoop(markerGroup, cylRadius(pro), 0, 0x5ddeaf, 0.95);
    if (ret < R_MAX) addSolidLoop(markerGroup, cylRadius(ret), 0, 0x3d8f86, 0.7);
  }
  if (collapsed()) {
    const hR = slice === "pg" ? cylRadius(rPlus()) : rs;
    addSolidLoop(markerGroup, hR, 0, 0xff3300, 1);
    glow.scale.setScalar(hR);
    glow.position.y = 0.02;
    glow.visible = true;
    if (slice === "pg") {
      addKerrSurface(() => rPlus(), 0x04040a, 0.28, false);
      addKerrSurface(() => rPlus(), 0xff4422, 0.45, true);
      if (chi > 0.02) {
        const M = massGeom();
        const a = aSpin();
        addKerrSurface((th) => M + Math.sqrt(Math.max(0, M * M - a * a * Math.cos(th) * Math.cos(th))), 0xff9944, 0.28, true);
      }
    }
  } else {
    addSolidLoop(markerGroup, R_STAR, zAt(R_STAR), 0xffe2b0, 0.95);
    glow.visible = false;
  }

  buildRays();
  placeClocks();
}

function rk4Null(u, w, dphi) {
  const acc = (uu) => 1.5 * rs * uu * uu - uu;
  const k1u = w, k1w = acc(u);
  const k2u = w + 0.5 * dphi * k1w, k2w = acc(u + 0.5 * dphi * k1u);
  const k3u = w + 0.5 * dphi * k2w, k3w = acc(u + 0.5 * dphi * k2u);
  const k4u = w + dphi * k3w, k4w = acc(u + dphi * k3u);
  return [
    u + (dphi * (k1u + 2 * k2u + 2 * k3u + k4u)) / 6,
    w + (dphi * (k1w + 2 * k2w + 2 * k3w + k4w)) / 6
  ];
}

function heading(r, phi, w) {
  const drdphi = -r * r * w;
  const dx = drdphi * Math.cos(phi) - r * Math.sin(phi);
  const dz = drdphi * Math.sin(phi) + r * Math.cos(phi);
  return Math.atan2(dz, dx);
}

function traceScatter(rp, measure) {
  const dphi = 0.004;
  let u = 1 / rp, w = 0, phi = 0;
  const half = [{ r: rp, phi: 0 }];
  let far = null;
  for (let i = 0; i < 12000; i++) {
    const next = rk4Null(u, w, dphi);
    u = next[0];
    w = next[1];
    phi += dphi;
    if (!(u > 0)) break;
    const r = 1 / u;
    if (measure && r > 6000) { far = { r, phi, w }; break; }
    if (r > R_MAX * 1.02) {
      if (!far) far = { r, phi, w };
      if (!measure) break;
    }
    if (!measure && r <= R_MAX * 1.02) half.push({ r, phi });
    if (!collapsed() && r < R_STAR * 0.98 && i > 2) break;
    if (collapsed() && r < rs * 1.02) break;
  }
  const drawn = [];
  for (let i = half.length - 1; i >= 1; i--) drawn.push({ r: half[i].r, phi: -half[i].phi });
  drawn.push(...half);
  const defl = far ? 2 * (heading(far.r, far.phi, far.w) - Math.PI / 2) : null;
  return { drawn, defl, b: rp / Math.sqrt(1 - rs / rp) };
}

function traceCapture(b) {
  let u = 1 / (R_MAX * 0.96);
  const under = 1 / (b * b) - u * u * (1 - rs * u);
  if (under <= 0) return [];
  let w = Math.sqrt(under);
  let phi = 0, t = 0;
  const pts = [];
  const dphi = 0.007;
  for (let i = 0; i < 8000; i++) {
    const r = 1 / u;
    pts.push({ r, phi, t });
    if (r < rs * 1.025) break;
    const alpha = Math.max(1e-4, 1 - rs / r);
    t += (r * r) / (b * alpha) * dphi;
    const next = rk4Null(u, w, dphi);
    u = next[0];
    w = next[1];
    phi += dphi;
    if (!(u > 0)) break;
  }
  return pts;
}

function chooseOrbit() {
  const isco = 3 * rs;
  const inner = collapsed() ? isco * 1.06 : Math.max(isco * 1.06, R_STAR * 1.15);
  const outerMax = R_MAX * 0.92;
  if (!(inner < outerMax * 0.9)) return null;
  const rp = inner;
  const ra = Math.min(outerMax, Math.max(rp * 1.45, rp + 1.2));
  if (!(ra > rp * 1.12)) return null;
  return { rp, ra };
}

function traceTimelike(rp, ra) {
  const fp = 1 - rs / rp;
  const fa = 1 - rs / ra;
  const denom = fp / (rp * rp) - fa / (ra * ra);
  const L2 = (fa - fp) / denom;
  if (!(L2 > 0) || !isFinite(L2)) return null;
  const M = rs / 2;
  const acc = (uu) => M / L2 + 3 * M * uu * uu - uu;
  const dphi = 0.006;
  let u = 1 / rp, w = 0, phi = 0, lastW = 0;
  const pts = [{ r: rp, phi: 0 }];
  let advance = null;
  for (let i = 0; i < 30000; i++) {
    const k1u = w, k1w = acc(u);
    const k2u = w + 0.5 * dphi * k1w, k2w = acc(u + 0.5 * dphi * k1u);
    const k3u = w + 0.5 * dphi * k2w, k3w = acc(u + 0.5 * dphi * k2u);
    const k4u = w + dphi * k3w, k4w = acc(u + dphi * k3u);
    u += (dphi * (k1u + 2 * k2u + 2 * k3u + k4u)) / 6;
    w += (dphi * (k1w + 2 * k2w + 2 * k3w + k4w)) / 6;
    phi += dphi;
    if (!(u > 0)) break;
    const r = 1 / u;
    if (r < (collapsed() ? rs * 1.02 : R_STAR * 0.98)) break;
    if (r <= R_MAX * 1.02) pts.push({ r, phi });
    if (lastW > 0 && w <= 0 && phi > 0.5 && advance == null) advance = phi - 2 * Math.PI;
    lastW = w;
    if (advance != null && phi > (advance + 2 * Math.PI) * 2.15) break;
    if (phi > 42) break;
  }
  const a = (rp + ra) / 2;
  const e = (ra - rp) / (ra + rp);
  const weak = (3 * Math.PI * rs) / (a * (1 - e * e));
  return { pts, advance, weak };
}

function kerrRadial(r, E, L) {
  const M = massGeom();
  const a = aSpin();
  const P = E * (r * r + a * a) - a * L;
  const delta = r * r - 2 * M * r + a * a;
  return P * P - delta * (r * r + (L - a * E) * (L - a * E));
}

function kerrPhiDot(r, E, L) {
  const M = massGeom();
  const a = aSpin();
  const alpha = 1 - 2 * M / r;
  const beta = 2 * M * a / r;
  const gamma = r * r + a * a + 2 * M * a * a / r;
  const denom = alpha * gamma + beta * beta;
  if (!(Math.abs(denom) > 1e-10)) return 0;
  return (alpha * L + beta * E) / denom;
}

function solveKerrEL(rp, ra, prograde) {
  const M = massGeom();
  const fp = Math.max(1e-4, 1 - 2 * M / rp);
  const fa = Math.max(1e-4, 1 - 2 * M / ra);
  const denom = fp / (rp * rp) - fa / (ra * ra);
  const L2 = (fa - fp) / denom;
  if (!(L2 > 0) || !isFinite(L2)) return null;
  let L = Math.sqrt(L2) * (prograde ? 1 : -1);
  let E = Math.sqrt(fp * (1 + L2 / (rp * rp)));
  for (let k = 0; k < 30; k++) {
    const f1 = kerrRadial(rp, E, L);
    const f2 = kerrRadial(ra, E, L);
    if (Math.abs(f1) < 1e-8 * rp ** 4 && Math.abs(f2) < 1e-8 * ra ** 4) break;
    const hE = 1e-6;
    const hL = 1e-6;
    const j11 = (kerrRadial(rp, E + hE, L) - f1) / hE;
    const j12 = (kerrRadial(rp, E, L + hL) - f1) / hL;
    const j21 = (kerrRadial(ra, E + hE, L) - f2) / hE;
    const j22 = (kerrRadial(ra, E, L + hL) - f2) / hL;
    const det = j11 * j22 - j12 * j21;
    if (!(Math.abs(det) > 1e-18)) return null;
    E += (-f1 * j22 + j12 * f2) / det;
    L += (-j11 * f2 + j21 * f1) / det;
  }
  if (Math.abs(kerrRadial(rp, E, L)) > 1e-4 * rp ** 4) return null;
  if (!(E > 0 && E < 1)) return null;
  return { E, L };
}

function traceKerrOrbit(rp, ra, prograde) {
  const sol = solveKerrEL(rp, ra, prograde);
  if (!sol) return null;
  const E = sol.E;
  const L = sol.L;
  const dir = prograde ? 1 : -1;
  const dphi = 0.006;
  let r = rp + 1e-3;
  let sign = 1;
  let phi = prograde ? 0.4 : 2.8;
  const pts = [];
  const hits = [];
  let guard = 0;
  const floor = Math.max(rPlus() * 1.01, rs * 0.5);
  for (let i = 0; i < 160000; i++) {
    const ph = kerrPhiDot(r, E, L);
    const f = kerrRadial(r, E, L) / r ** 4;
    if (!(f > 0) || !isFinite(ph) || Math.abs(ph) < 1e-8) {
      sign *= -1;
      r += sign * 1e-3;
      guard++;
      if (guard > 12) break;
      continue;
    }
    guard = 0;
    const rn = r + dir * dphi * sign * Math.sqrt(f) / ph;
    const fn = rn > floor ? kerrRadial(rn, E, L) / rn ** 4 : -1;
    if (!(fn > 0)) {
      sign *= -1;
      if (sign > 0) {
        hits.push(phi);
        if (hits.length >= 2) break;
      }
      continue;
    }
    r = rn;
    phi += dir * dphi;
    pts.push({ r, phi });
  }
  if (pts.length < 8) return null;
  const advance = hits.length >= 2 ? Math.abs(hits[1] - hits[0]) - 2 * Math.PI : null;
  return { pts, advance };
}

function embedOrbit(r, phi) {
  if (slice === "pg") {
    const R = cylRadius(r);
    return new THREE.Vector3(R * Math.cos(phi), 0, R * Math.sin(phi));
  }
  return embed(r, phi);
}

function pushOrbit(points, color, kerr) {
  if (!points || points.length < 2) return;
  const geom = new THREE.BufferGeometry().setFromPoints(points.map((p) => (
    kerr ? embedOrbit(p.r, p.phi) : embed(p.r, p.phi)
  )));
  const line = new THREE.Line(geom, new THREE.LineBasicMaterial({
    color, transparent: true, opacity: 0.95, depthWrite: false
  }));
  line.renderOrder = 3;
  rayGroup.add(line);
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 12, 10),
    new THREE.MeshBasicMaterial({ color })
  );
  scene.add(mesh);
  rayDots.push({ pts: points, t: Math.random(), mesh, timed: false, kerr: !!kerr });
}

function buildKerrOrbits() {
  proShown = false;
  retShown = false;
  function one(prograde, color) {
    const isco = iscoBL(prograde);
    const rp = Math.max(isco * 1.15, rPlus() * 1.25);
    const ra = Math.min(R_MAX * 0.86, Math.max(rp * 1.42, rp + 1.8));
    if (!(ra > rp * 1.18)) return null;
    const traced = traceKerrOrbit(rp, ra, prograde);
    if (!traced) return null;
    pushOrbit(traced.pts, color, true);
    return traced.advance;
  }
  const pro = one(true, 0x7ee0ff);
  if (pro != null && isFinite(pro)) {
    orbitAdvance = pro;
    proShown = true;
  }
  const ret = one(false, 0xd2a6ff);
  if (ret != null && isFinite(ret)) {
    retAdvance = ret;
    retShown = true;
  }
}

function pushRay(points, color, timed) {
  if (!points || points.length < 2) return;
  const geom = new THREE.BufferGeometry().setFromPoints(points.map((p) => embed(p.r, p.phi)));
  const line = new THREE.Line(geom, new THREE.LineBasicMaterial({
    color, transparent: true, opacity: 0.92, depthWrite: false
  }));
  line.renderOrder = 3;
  rayGroup.add(line);
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(timed ? 0.1 : 0.08, 12, 10),
    new THREE.MeshBasicMaterial({ color })
  );
  scene.add(mesh);
  rayDots.push({ pts: points, t: 0, mesh, timed: !!timed });
}

function buildRays() {
  weakDeflection = null;
  weakExpected = null;
  orbitAdvance = null;
  orbitWeak = null;
  retAdvance = null;
  proShown = false;
  retShown = false;
  if (chi > 0.02) {
    if (collapsed() && slice === "pg") buildKerrOrbits();
    return;
  }
  const rpWeak = Math.min(R_MAX * 0.72, Math.max(collapsed() ? rs * 6 : R_STAR * 2.5, rs * 5));
  if (rpWeak > 1.5 * rs + 0.2 && rpWeak < R_MAX) {
    const traced = traceScatter(rpWeak, false);
    const measured = traceScatter(rpWeak, true);
    pushRay(traced.drawn, 0xffe29a, false);
    if (measured.defl != null && isFinite(measured.defl)) {
      weakDeflection = measured.defl;
      weakExpected = (2 * rs) / measured.b;
    }
  }
  const rpStrong = Math.max(collapsed() ? rs * 2.15 : R_STAR * 1.08, 1.5 * rs + 0.15);
  if (rpStrong > 1.5 * rs && rpStrong < rpWeak * 0.85) {
    pushRay(traceScatter(rpStrong, false).drawn, 0xff9a2a, false);
  }
  if (collapsed()) pushRay(traceCapture(2.15 * rs), 0xff5544, true);

  const orb = chooseOrbit();
  if (orb) {
    const traced = traceTimelike(orb.rp, orb.ra);
    if (traced && traced.pts.length > 8) {
      pushRay(traced.pts, 0x7ee0ff, false);
      if (traced.advance != null && isFinite(traced.advance)) {
        orbitAdvance = traced.advance;
        orbitWeak = traced.weak;
      }
    }
  }
}

function makeTwist() {
  twistGroup = new THREE.Group();
  scene.add(twistGroup);
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.2, 8),
      new THREE.MeshBasicMaterial({ color: 0x9fd4ff })
    );
    arrow.rotation.z = -Math.PI / 2;
    arrow.position.x = 0.22;
    g.add(arrow);
    twistGroup.add(g);
  }
}

function stepTwist(dt) {
  simT += dt;
  const show = slice === "pg" && collapsed() && chi > 0.02;
  twistGroup.visible = show;
  if (!show) return;
  const rH = rPlus();
  const radii = [rH * 1.7, rH * 2.8, Math.min(R_MAX * 0.62, rH * 5), Math.min(R_MAX * 0.84, rH * 8)];
  twistGroup.children.forEach((g, i) => {
    const r = Math.max(radii[i], rH * 1.2);
    const R = cylRadius(r);
    const phi = zamoOmega(r) * simT * Math.max(rs, 0.4) * 1.5;
    g.position.set(R * Math.cos(phi), 0.04, R * Math.sin(phi));
    g.rotation.y = -phi - Math.PI / 2;
  });
}

function paintClock(sprite) {
  const canvas = sprite.userData.canvas;
  const g = canvas.getContext("2d");
  const w = canvas.width;
  g.clearRect(0, 0, w, w);
  const cx = w / 2;
  const cy = w / 2;
  const rad = w * 0.34;
  g.beginPath();
  g.arc(cx, cy, rad, 0, Math.PI * 2);
  g.fillStyle = "rgba(8, 10, 20, 0.9)";
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = "#ead7aa";
  g.stroke();
  g.strokeStyle = "#ead7aa";
  g.lineCap = "round";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const inner = i % 3 === 0 ? 0.68 : 0.8;
    g.lineWidth = i % 3 === 0 ? 3 : 1.5;
    g.beginPath();
    g.moveTo(cx + Math.sin(a) * rad * inner, cy - Math.cos(a) * rad * inner);
    g.lineTo(cx + Math.sin(a) * rad * 0.9, cy - Math.cos(a) * rad * 0.9);
    g.stroke();
  }
  const a = sprite.userData.angle || 0;
  g.strokeStyle = "#fff6dc";
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(cx + Math.sin(a) * rad * 0.58, cy - Math.cos(a) * rad * 0.58);
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, 4, 0, Math.PI * 2);
  g.fillStyle = "#fff6dc";
  g.fill();
  if (sprite.userData.rateText) {
    g.font = "bold 28px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(sprite.userData.rateText, cx, cy + rad + 16);
  }
  sprite.userData.tex.needsUpdate = true;
}

function makeClocks() {
  for (let i = 0; i < 3; i++) {
    const canvas = document.createElement("canvas");
    canvas.width = 200;
    canvas.height = 200;
    const tex = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false
    }));
    sprite.userData.canvas = canvas;
    sprite.userData.tex = tex;
    sprite.userData.angle = i * 1.4;
    sprite.renderOrder = 6;
    paintClock(sprite);
    clockGroup.add(sprite);
  }
}

function placeClocks() {
  const outer = R_MAX * 0.9;
  const inner = collapsed()
    ? (chi > 0.02 ? rPlus() * 1.06 : rs * 1.008)
    : R_STAR * 1.04;
  const mid = inner + (outer - inner) * 0.5;
  const radii = [inner, mid, outer];
  const phis = [0.15, 2.35, 4.55];
  const far = clockLapse(radii[2]);
  const scales = [0.82, 1.0, 1.25];
  clockGroup.children.forEach((g, i) => {
    const r = radii[i];
    g.userData.r = r;
    const here = clockLapse(r);
    const q = far > 1e-8 ? here / far : 0;
    g.userData.rateText = q >= 0.995 ? "1×" : q < 0.005 ? "0×" : q.toFixed(2) + "×";
    const p = slice === "pg"
      ? embedRiver(r, Math.PI / 2, phis[i])
      : embed(r, phis[i]);
    p.y += 0.7;
    g.position.copy(p);
    const d = scales[i];
    g.scale.set(d, d, 1);
  });
}

function stepClocks(dt) {
  clockGroup.children.forEach((g) => {
    const rate = clockLapse(g.userData.r);
    g.userData.angle = (g.userData.angle || 0) + dt * rate * 2.6;
    paintClock(g);
  });
}

function stepDots(dt) {
  rayDots.forEach((path) => {
    const pts = path.pts;
    if (pts.length < 2) return;
    const at = (pt) => path.kerr ? embedOrbit(pt.r, pt.phi) : embed(pt.r, pt.phi);
    if (!path.timed) {
      path.t = (path.t + dt * 0.07) % 1;
      const f = path.t * (pts.length - 1);
      const i = Math.min(pts.length - 2, Math.floor(f));
      const u = f - i;
      path.mesh.position.lerpVectors(at(pts[i]), at(pts[i + 1]), u);
      return;
    }
    const tEnd = pts[pts.length - 1].t || 1;
    path.t += dt * (tEnd / 6);
    if (path.t > tEnd * 0.96) path.t = 0;
    let i = 0;
    while (i < pts.length - 2 && pts[i + 1].t < path.t) i++;
    const t0 = pts[i].t;
    const t1 = pts[i + 1].t || t0 + 1e-6;
    const u = Math.min(1, Math.max(0, (path.t - t0) / (t1 - t0)));
    path.mesh.position.lerpVectors(embed(pts[i].r, pts[i].phi), embed(pts[i + 1].r, pts[i + 1].phi), u);
  });
}

function clearShards() {
  shardMeshes.forEach((s) => {
    s.visible = false;
    s.material.opacity = 0;
  });
}

function resetPlunge() {
  plungeR = collapsed()
    ? Math.min(R_MAX * 0.8, Math.max(rs * 3.2, rs * 2.2))
    : Math.min(R_MAX * 0.72, R_STAR * 2.6);
  plungeHold = 0;
  plungeFade = 0;
  plungePhase = "fall";
  plungeTrail = [];
  clearShards();
  if (plungeTrailLine) plungeTrailLine.geometry.setDrawRange(0, 0);
}

function plungeGoal() {
  if (!collapsed()) return R_STAR;
  if (slice === "pg") return Math.max(0.15, rPlus() * 0.4);
  return rs * 1.004;
}

function plungePosition() {
  return slice === "pg"
    ? embedRiver(Math.max(plungeR, 0.05), Math.PI / 2, plungePhi)
    : embed(Math.max(plungeR, 0.05), plungePhi);
}

function beginBreakup() {
  plungePhase = "break";
  plungeHold = 0;
  const p = plungePosition();
  shardMeshes.forEach((s, i) => {
    const a = (i / shardMeshes.length) * Math.PI * 2;
    s.position.copy(p);
    s.userData.vx = Math.cos(a) * 0.22;
    s.userData.vy = 0.05 + (i % 3) * 0.04;
    s.userData.vz = Math.sin(a) * 0.22;
    s.visible = true;
    s.material.opacity = 0.75;
    s.scale.set(0.18, 0.18, 1);
  });
}

function stepPlunge(dt) {
  const goal = plungeGoal();
  if (plungePhase === "fall") {
    plungeFade = Math.min(1, plungeFade + dt * 1.4);
    const visual = 0.65 + rs * 0.22;
    let vr;
    if (slice === "pg") vr = -riverBeta(Math.max(plungeR, goal)) * visual;
    else {
      const alpha = Math.max(0, 1 - rs / Math.max(plungeR, rs * 1.0001));
      vr = -alpha * Math.sqrt(rs / Math.max(plungeR, rs)) * visual;
    }
    plungeR += vr * dt;
    if (plungeR <= goal) {
      plungeR = goal;
      plungePhase = "hold";
      plungeHold = 0;
      plungeFade = 1;
    }
  } else if (plungePhase === "hold") {
    plungeR = goal;
    plungeFade = 1;
    plungeHold += dt;
    if (plungeHold > 2.4) resetPlunge();
  } else {
    plungeR = goal;
    plungeHold += dt;
    const u = Math.min(1, plungeHold / 1.7);
    plungeFade = 1 - u;
    shardMeshes.forEach((s) => {
      if (!s.visible) return;
      s.position.x += s.userData.vx * dt;
      s.position.y += s.userData.vy * dt;
      s.position.z += s.userData.vz * dt;
      s.material.opacity = Math.max(0, 0.75 * (1 - u));
      const k = 0.16 * (1.4 - u);
      s.scale.set(k, k, 1);
    });
    if (u >= 1) resetPlunge();
  }
  const p = plungePosition();
  plungeMesh.position.copy(p);
  plungeMesh.material.opacity = plungeFade;
  const s = 0.5 * (0.35 + 0.65 * plungeFade);
  plungeMesh.scale.set(s, s, 1);
}

function spawnRain() {
  const r0 = collapsed() ? Math.max(rs * 1.15, 0.4) : R_STAR * 1.15;
  const r = r0 + Math.random() * Math.max(0.4, R_MAX * 0.9 - r0);
  return {
    r,
    theta: Math.acos(2 * Math.random() - 1),
    phi: Math.random() * Math.PI * 2
  };
}

function stepRain(dt) {
  if (slice !== "pg") {
    rainPoints.visible = false;
    return;
  }
  rainPoints.visible = true;
  const pos = rainGeom.attributes.position.array;
  const col = rainGeom.attributes.color.array;
  const visual = Math.max(rs, 0.4) * 2.2;
  const stop = collapsed() ? Math.max(0.16 * rs, 0.08) : R_STAR;
  for (let i = 0; i < rain.length; i++) {
    const q = rain[i];
    q.r += -riverBeta(Math.max(q.r, 1e-3)) * visual * dt;
    if (q.r <= stop) {
      const born = spawnRain();
      q.theta = born.theta;
      q.phi = born.phi;
      q.r = R_MAX * (0.62 + 0.3 * Math.random());
    }
    const p = embedRiver(q.r, q.theta, q.phi);
    pos[i * 3] = p.x;
    pos[i * 3 + 1] = p.y;
    pos[i * 3 + 2] = p.z;
    const c = flowColor(q.r);
    col[i * 3] = c[0];
    col[i * 3 + 1] = c[1];
    col[i * 3 + 2] = c[2];
  }
  rainGeom.attributes.position.needsUpdate = true;
  rainGeom.attributes.color.needsUpdate = true;
}

function zoomFactor() {
  return Math.min(8, Math.max(0.35, (Math.max(rs, 0.8) * 4.2) / dist));
}

function inHawkingRange() {
  if (chi > 0.02 && slice !== "pg") return false;
  return collapsed() && zoomFactor() >= 1.15;
}

function horizonRing() {
  if (!collapsed()) return Math.max(rs, 0.2);
  return slice === "pg" ? cylRadius(rPlus()) : rs;
}

function stepHawking(dt) {
  glow.scale.setScalar(horizonRing());
  if (!inHawkingRange()) {
    quanta.length = 0;
    hawkingGeom.setDrawRange(0, 0);
    glow.material.opacity = collapsed() ? 0.05 : 0;
    return;
  }
  const T = 1 / (4 * Math.PI * rs);
  const zoom = zoomFactor();
  let spawn = (0.2 + 22 * T) * (0.35 + zoom) * dt;
  while (spawn > 0) {
    if (spawn < 1 && Math.random() > spawn) break;
    const phi = Math.random() * Math.PI * 2;
    const theta = slice === "pg" ? Math.acos(2 * Math.random() - 1) : Math.PI / 2;
    const rH = rPlus();
    const r0 = rH * (1.012 + Math.random() * 0.035);
    quanta.push({ r: r0, phi, theta, dir: 1, age: 0 });
    quanta.push({ r: r0, phi: phi + 0.04, theta, dir: -1, age: 0 });
    spawn -= 1;
    if (quanta.length > MAX_Q) quanta.splice(0, quanta.length - MAX_Q);
  }
  const speed = 0.62 * Math.max(rs, 0.6);
  for (let i = quanta.length - 1; i >= 0; i--) {
    const q = quanta[i];
    let vr;
    if (slice === "pg") {
      const v = riverBeta(Math.max(q.r, 1e-4));
      vr = q.dir > 0 ? (1 - v) : (-1 - v);
    } else {
      vr = q.dir * Math.max(1e-5, 1 - rs / Math.max(q.r, rs));
    }
    q.r += vr * speed * dt;
    q.age += dt;
    const rH = rPlus();
    const insideKill = slice === "pg" ? q.r < rH * 0.25 : q.r <= Math.max(rs, rH) * 1.004;
    if (q.dir > 0 && (q.r > R_MAX * 0.92 || q.age > 18 || (slice === "pg" && q.r < rH * 0.9 && vr < 0 && q.age > 0.4))) {
      quanta.splice(i, 1);
    } else if (q.dir < 0 && (insideKill || q.age > 8)) quanta.splice(i, 1);
  }
  const pos = hawkingGeom.attributes.position.array;
  const col = hawkingGeom.attributes.color.array;
  const n = quanta.length;
  for (let i = 0; i < n; i++) {
    const q = quanta[i];
    const p = slice === "pg" ? embedRiver(Math.max(q.r, 0.05), q.theta, q.phi) : embed(Math.max(q.r, rs), q.phi);
    pos[i * 3] = p.x;
    pos[i * 3 + 1] = p.y + (slice === "pg" ? 0 : 0.03);
    pos[i * 3 + 2] = p.z;
    let hot = 0.15;
    if (q.r > rs * 1.002) {
      const local = 1 / Math.sqrt(1 - rs / q.r);
      hot = Math.min(1, Math.max(0, (local - 1) / 7));
    } else if (q.r > rPlus() * 1.002) {
      hot = 0.9;
    }
    if (q.dir > 0) {
      col[i * 3] = 1;
      col[i * 3 + 1] = 0.35 + 0.6 * hot;
      col[i * 3 + 2] = 0.15 + 0.85 * hot;
    } else {
      col[i * 3] = 0.45;
      col[i * 3 + 1] = 0.15;
      col[i * 3 + 2] = 0.35 + 0.3 * hot;
    }
  }
  hawkingGeom.setDrawRange(0, n);
  hawkingGeom.attributes.position.needsUpdate = true;
  hawkingGeom.attributes.color.needsUpdate = true;
  hawkingMat.size = Math.max(0.28, rs * 0.11) * (0.8 + 0.12 * Math.min(zoom, 4));
  glow.material.opacity = Math.min(0.62, 0.04 + 0.07 * zoom);
  glow.scale.setScalar(horizonRing());
}

function focusHeight() {
  const outer = zAt(Math.min(R_MAX, Math.max(R_STAR, rs) + 2));
  const throat = collapsed() ? 0.15 : zAt(R_STAR * 0.25);
  const near = Math.min(1, 7 / dist);
  return near * throat + (1 - near) * outer * 0.42;
}

function updateCamera() {
  const y = focusHeight();
  camera.position.set(
    dist * Math.cos(elev) * Math.cos(theta),
    y + dist * Math.sin(elev),
    dist * Math.cos(elev) * Math.sin(theta)
  );
  camera.lookAt(0, y * 0.35, 0);
}

function onWheel(e) {
  if (e.target.closest && e.target.closest("#ui")) {
    if (e.ctrlKey || e.metaKey) e.preventDefault();
    return;
  }
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) {
    dist *= Math.exp(Math.sign(e.deltaY) * 0.12);
    dist = Math.max(0.42, Math.min(58, dist));
    return;
  }
  const dir = e.deltaY > 0 ? -1 : 1;
  const mag = Math.min(0.28, Math.max(0.035, Math.abs(e.deltaY) * 0.00085));
  rs = Math.max(RS_MIN, Math.min(RS_MAX, rs + dir * mag));
  rebuild(false);
}

function onDown(e) {
  if (e.target.closest && e.target.closest("#ui")) return;
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
}

function onUp() { dragging = false; }

function onMove(e) {
  if (!dragging) return;
  theta -= (e.clientX - lastX) * 0.005;
  elev += (e.clientY - lastY) * 0.004;
  elev = Math.max(-0.2, Math.min(1.25, elev));
  lastX = e.clientX;
  lastY = e.clientY;
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function shadowCurve(x) {
  const pts = [];
  if (x < 1e-4) {
    const b = 3 * Math.sqrt(3);
    for (let i = 0; i <= 96; i++) {
      const t = (i / 96) * Math.PI * 2;
      pts.push([b * Math.cos(t), b * Math.sin(t)]);
    }
    return pts;
  }
  const f = (r) => 4 * x * x - r * (r - 3) * (r - 3);
  function root(lo, hi) {
    let flo = f(lo);
    for (let i = 0; i < 50; i++) {
      const mid = (lo + hi) / 2;
      if (f(mid) * flo > 0) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }
  const r1 = root(1.0001, 3 - 1e-6);
  const r2 = root(3 + 1e-6, 4.5);
  const upper = [];
  const lower = [];
  for (let i = 0; i <= 160; i++) {
    const r = r1 + ((r2 - r1) * i) / 160;
    const lam = (-r * r * (r - 3) - x * x * (r + 1)) / (x * (r - 1));
    const eta = (r ** 3 * (4 * x * x - r * (r - 3) * (r - 3))) / (x * x * (r - 1) * (r - 1));
    if (!(eta >= 0) || !isFinite(lam)) continue;
    const alpha = -lam;
    const beta = Math.sqrt(eta);
    upper.push([alpha, beta]);
    lower.push([alpha, -beta]);
  }
  lower.reverse();
  return upper.concat(lower);
}

function drawShadow() {
  const canvas = document.getElementById("shadow");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#070814";
  ctx.fillRect(0, 0, w, h);
  const scale = (Math.min(w, h) * 0.42) / 7.2;
  const cx = w * 0.56;
  const cy = h * 0.52;
  const X = (a) => cx + a * scale;
  const Y = (b) => cy - b * scale;
  ctx.strokeStyle = "rgba(180,190,220,0.25)";
  ctx.beginPath();
  ctx.moveTo(8, cy);
  ctx.lineTo(w - 8, cy);
  ctx.moveTo(cx, 8);
  ctx.lineTo(cx, h - 8);
  ctx.stroke();
  if (chi > 0.02) {
    ctx.strokeStyle = "rgba(255,220,160,0.35)";
    ctx.beginPath();
    ctx.arc(cx, cy, 5.19615 * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  const pts = shadowCurve(chi);
  ctx.beginPath();
  pts.forEach((p, i) => {
    const x = X(p[0]);
    const y = Y(p[1]);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fill();
  ctx.strokeStyle = "#ffb15a";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = "#d5def8";
  ctx.font = "11px system-ui, sans-serif";
  ctx.fillText("shadow / M, edge-on", 8, 14);
}

function sci(x) {
  if (!isFinite(x) || x === 0) return "0";
  const e = Math.floor(Math.log10(Math.abs(x)));
  const m = x / 10 ** e;
  return m.toFixed(2) + "×10^" + e;
}

function writeThermo() {
  const el = document.getElementById("thermo");
  if (!collapsed()) {
    el.textContent = "No horizon yet, so no Hawking temperature. The mass menu is the physical mass after collapse. The diagram size is not that mass.";
    return;
  }
  const Msun = 1.98847e30;
  const Msolar = massKg / Msun;
  const factor = kerrTempFactor();
  const T = 6.170073824811397e-8 * factor / Msolar;
  const years = 2.095682423232581e67 * Msolar ** 3;
  let tempText;
  if (T < 1e-6) tempText = (T * 1e9).toFixed(2) + " nK";
  else if (T < 0.01) tempText = (T * 1e6).toFixed(2) + " µK";
  else tempText = sci(T) + " K";
  const grams = massKg * 1000;
  const species = grams < 1e18
    ? "This mass is hot enough that neutrinos and other light species are emitted too. Page 1976 found that raises the power by about ten over this blackbody number. "
    : "A hole this cold emits only photons and gravitons. Page's greybodies make that life about half the blackbody number. Neutrinos matter only for much smaller holes. ";
  el.textContent = "T_H = " + tempText
    + " (Kerr factor " + factor.toFixed(3) + " × the Schwarzschild value). "
    + "Horizon-area blackbody lifetime, spin ignored: " + sci(years) + " yr. "
    + species
    + "Age of the universe ≈ 1.4×10^10 yr. "
    + "Sparks show where the modes start. They are not this emission rate, and the diagram size is not this mass.";
}

function renderKey() {
  const sig = slice + (chi > 0.02 ? "s" : "z") + (collapsed() ? "h" : "t") + (inHawkingRange() ? "q" : "n") + (proShown ? "p" : "") + (retShown ? "r" : "");
  if (renderKey.sig === sig) return;
  renderKey.sig = sig;
  const items = [
    ["#8eb4ff", "Spacetime"],
    ["#ffffff", "Test mass"],
    ["#f0d7a2", "Clocks"]
  ];
  if (slice === "pg") items.push(["#ff8844", "Infalling space"]);
  if (chi <= 0.02) {
    items.push(["#7ee0ff", "Orbiting mass"]);
    items.push(["#ffe29a", "Photon"]);
    items.push(["#ffb03a", "Photon sphere"]);
    items.push(["#5ddeaf", "Innermost stable orbit"]);
  } else {
    if (proShown) items.push(["#7ee0ff", "Prograde orbit"]);
    if (retShown) items.push(["#d2a6ff", "Retrograde orbit"]);
    if (slice === "pg" && collapsed()) {
      items.push(["#9fd4ff", "Dragged observers"]);
      items.push(["#ff9944", "Ergosphere"]);
      items.push(["#5ddeaf", "Innermost stable orbits"]);
    }
  }
  items.push(collapsed()
    ? ["#ff3300", "Event horizon"]
    : ["#ffe2b0", "Star"]);
  if (inHawkingRange()) items.push(["#ffb070", "Hawking radiation"]);
  const ul = document.getElementById("key");
  ul.replaceChildren();
  items.forEach((pair) => {
    const li = document.createElement("li");
    const sw = document.createElement("i");
    sw.style.background = pair[0];
    li.append(sw, document.createTextNode(pair[1]));
    ul.append(li);
  });
}

function updateHud() {
  document.getElementById("rsValue").textContent = rs.toFixed(2);
  document.getElementById("mValue").textContent = (rs / 2).toFixed(2);
  const buch = (8 / 9) * R_STAR;
  const btn = document.getElementById("sliceBtn");
  const label = document.getElementById("sliceLabel");
  let status;
  if (slice === "pg") {
    btn.textContent = "Show the curved slice";
    label.textContent = chi > 0.02
      ? "Doran rain · flat space, radial fall, frame-drag twist"
      : "Painlevé–Gullstrand slice · space is flat, space is falling";
    status = collapsed()
      ? (chi > 0.02
        ? "Kerr rain. The lines stay straight, and they turn red where the inflow reaches light, which is the horizon. Cyan is the prograde orbit and violet is the retrograde one. Streaks fall inward with no swirl. Clock numbers are zero-angular-momentum observers against the far clock. Blue arrows are dragged frames. The orange wire is the ergosphere. The white dot crosses the horizon and is not destroyed there."
        : "Rain frame. These lines stay straight at every mass. That is exact: this slice of space is flat. Mass only changes the flow v = √(rs/r), so the red region and the horizon grow. The white dot crosses the horizon. It is not destroyed there. r = 0 is the singularity.")
      : "Rain frame outside the star. The lines stay straight. Mass speeds the fall. A spinning star is not the Kerr vacuum, so spin is drawn once a horizon exists.";
  } else {
    btn.textContent = "Show the rain frame";
    label.textContent = "Schwarzschild t = const · exact Flamm embedding";
    if (collapsed()) {
      status = chi > 0.02
        ? "The funnel height is exact only for zero spin. Switch to the rain frame for the oblate horizon, the ergosphere, and the Kerr orbits."
        : "Curved slice. Height is the embedding of space, not an extra direction. The throat is the horizon: radial distance piles up there. The white dot falls from rest and freezes in this time coordinate. It has not stopped, and it has not broken apart.";
    } else if (rs >= buch) {
      status = "Past the Buchdahl limit rs = (8/9)R. A static constant-density star cannot support this.";
    } else if (rs > R_STAR / 3) {
      status = "Static star. The cap is the constant-density interior, matched to the vacuum exterior. Height is embedding, not a place.";
    } else {
      status = "Weak field. The slice is almost flat. Clocks still run slow by √(1 − rs/r). That time curvature is most of ordinary gravity.";
    }
  }
  document.getElementById("status").textContent = status;
  const innermost = !collapsed()
    ? R_STAR
    : (chi > 0.02 ? rPlus() * 1.45 : rs * 1.45);
  document.getElementById("lapseValue").textContent = clockLapse(innermost).toFixed(2);

  const hawk = document.getElementById("hawking");
  if (!collapsed()) {
    hawk.textContent = "No horizon, so no Hawking radiation. Raise rs to the stellar surface, then Ctrl+scroll in. Cyan is a massive particle. Yellow is light.";
  } else {
    const factor = kerrTempFactor();
    const T = factor / (4 * Math.PI * rs);
    const rLoc = (chi > 0.02 ? rPlus() : rs) * 1.02;
    const alpha = Math.max(1e-4, clockLapse(rLoc));
    const local = T / alpha;
    const where = chi > 0.02
      ? "At 1.02 r+ a zero-angular-momentum observer measures " + local.toFixed(3) + "."
      : "At r = 1.02 rs the local temperature is " + local.toFixed(3) + ".";
    const cross = slice === "pg"
      ? " Ingoing partners cross the horizon."
      : " Ingoing partners freeze on the throat in this time.";
    hawk.textContent = inHawkingRange()
      ? "Hawking T_H = " + (chi > 0.02 ? factor.toFixed(3) + "/(8πM) = " : "1/(8πM) = ") + T.toFixed(4)
        + ". " + where
        + " Larger holes are colder." + cross
      : "Zoom in with Ctrl+scroll to see the Hawking quanta. They are cleared when you zoom back out.";
  }

  const parts = [];
  if (weakDeflection != null) {
    parts.push("Light deflection " + weakDeflection.toFixed(3) + " rad · 4GM/b = " + weakExpected.toFixed(3));
  }
  if (orbitAdvance != null) {
    const close = Math.abs(orbitAdvance - orbitWeak) < 0.15 * Math.max(0.05, Math.abs(orbitWeak));
    parts.push(close
      ? "Perihelion " + orbitAdvance.toFixed(2) + " rad/orbit, near 6πM/(a(1−e²)) = " + orbitWeak.toFixed(2)
      : "Perihelion " + orbitAdvance.toFixed(2) + " rad/orbit. Weak-field 6πM/(a(1−e²)) = " + orbitWeak.toFixed(2) + " — too close for that formula. The cyan curve is the geodesic.");
  }
  if (chi > 0.02 && collapsed()) {
    if (proShown && orbitAdvance != null) parts.push("Prograde periapsis advance " + orbitAdvance.toFixed(2) + " rad/orbit");
    if (retShown && retAdvance != null) parts.push("Retrograde " + retAdvance.toFixed(2) + " rad/orbit");
    else parts.push("The retrograde orbit does not fit in the box at this spin.");
    parts.push("Those advances are from the Kerr geodesic. Light rays stay hidden, because the ones computed here are the non-spinning ones.");
  } else if (chi > 0.02) {
    parts.push("These orbits are the Kerr vacuum. They are drawn once a horizon forms.");
  }
  document.getElementById("defl").textContent = parts.join("  ·  ");
  drawShadow();
  writeThermo();
  renderKey();
}

function animate(now) {
  if (!animate.prev) animate.prev = now;
  const dt = Math.min(0.05, (now - animate.prev) / 1000);
  animate.prev = now;
  if (!dragging) theta += dt * 0.05;
  if (Math.abs(rs - builtRs) > 1e-6 || builtSlice !== slice || Math.abs(chi - builtChi) > 1e-5) rebuild(false);
  updateCamera();
  stepClocks(dt);
  stepDots(dt);
  stepPlunge(dt);
  stepRain(dt);
  stepTwist(dt);
  if (collapsed()) stepHawking(dt);
  else if (quanta.length) {
    quanta.length = 0;
    hawkingGeom.setDrawRange(0, 0);
  }
  updateHud();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

init();
