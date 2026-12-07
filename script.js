// Schwarzschild slice in geometric units: G = c = 1, rs = 2M.
// The surface is Flamm's isometric embedding of the equatorial geometry,
// matched to a constant-density stellar interior when there is no horizon.

const R_STAR = 3.2;
const R_MAX = 15;
const RS_MIN = 0.35;
const RS_MAX = 8;

let rs = 0.9;
let dist = 26;
let theta = 0.7;
let elev = 0.42;
let dragging = false;
let lastX = 0;
let lastY = 0;
let simTime = 0;
let weakDeflection = null;
let weakExpected = null;

let scene, camera, renderer;
let gridGroup, rayGroup, markerGroup, clockGroup;
let glow;
let hawkingGeom, hawkingMat, hawkingPoints;
const quanta = [];
const MAX_Q = 500;
let rayDots = [];
let rayPaths = [];
let builtRs = -1;

function collapsed() { return rs >= R_STAR; }

function zInterior(r, massRs, R) {
  const a = massRs / (R * R * R);
  return (1 / Math.sqrt(a)) * (1 - Math.sqrt(Math.max(0, 1 - a * r * r)));
}

function zAt(r) {
  if (collapsed()) {
    if (r <= rs) return 0;
    return 2 * Math.sqrt(rs * (r - rs));
  }
  if (r <= R_STAR) return zInterior(r, rs, R_STAR);
  const zR = zInterior(R_STAR, rs, R_STAR);
  return zR + 2 * Math.sqrt(rs * (r - rs)) - 2 * Math.sqrt(rs * (R_STAR - rs));
}

function lapseAt(r) {
  if (collapsed()) {
    if (r <= rs * 1.0000001) return 0;
    return Math.sqrt(Math.max(0, 1 - rs / r));
  }
  if (r <= R_STAR) {
    const v = 1.5 * Math.sqrt(1 - rs / R_STAR)
      - 0.5 * Math.sqrt(Math.max(0, 1 - (rs * r * r) / (R_STAR * R_STAR * R_STAR)));
    return Math.max(0, v);
  }
  return Math.sqrt(Math.max(0, 1 - rs / r));
}

function embed(r, phi) {
  const z = zAt(r);
  return new THREE.Vector3(r * Math.cos(phi), z, r * Math.sin(phi));
}

function lineColor(r) {
  const a = lapseAt(r);
  if (!collapsed() && r <= R_STAR) {
    return [0.96, 0.48 + 0.25 * a, 0.22];
  }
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

  const glowGeo = new THREE.RingGeometry(1.0, 1.22, 96);
  glow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({
    color: 0xff7722,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }));
  glow.rotation.x = -Math.PI / 2;
  glow.renderOrder = 2;
  scene.add(glow);

  hawkingGeom = new THREE.BufferGeometry();
  const positions = new Float32Array(MAX_Q * 3);
  const colors = new Float32Array(MAX_Q * 3);
  hawkingGeom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  hawkingGeom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  hawkingGeom.setDrawRange(0, 0);
  hawkingMat = new THREE.PointsMaterial({
    size: 0.09,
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

  makeClocks();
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
  const line = new THREE.Line(geom, new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false
  }));
  line.renderOrder = 2;
  group.add(line);
}

function radialSamples() {
  const radii = [];
  if (collapsed()) {
    radii.push(rs);
    const n = 64;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      radii.push(rs + (R_MAX - rs) * Math.pow(t, 1.65));
    }
  } else {
    const nIn = 28;
    const nOut = 42;
    for (let i = 0; i <= nIn; i++) radii.push((R_STAR * i) / nIn);
    for (let i = 1; i <= nOut; i++) {
      const t = i / nOut;
      radii.push(R_STAR + (R_MAX - R_STAR) * Math.pow(t, 1.3));
    }
  }
  return radii;
}

function ringRadii(samples) {
  const want = collapsed() ? 14 : 12;
  const rings = [];
  const step = Math.max(1, Math.floor(samples.length / want));
  for (let i = 0; i < samples.length; i += step) rings.push(samples[i]);
  if (!collapsed()) rings.push(R_STAR);
  rings.push(samples[samples.length - 1]);
  return Array.from(new Set(rings.map((r) => Math.round(r * 1000) / 1000)));
}

function rebuild(force) {
  if (!force && Math.abs(builtRs - rs) < 1e-6) return;
  builtRs = rs;
  clearGroup(gridGroup);
  clearGroup(markerGroup);
  clearGroup(rayGroup);
  rayDots.forEach((d) => {
    scene.remove(d.mesh);
    d.mesh.geometry.dispose();
    d.mesh.material.dispose();
  });
  rayDots = [];
  rayPaths = [];
  quanta.length = 0;

  const radii = radialSamples();
  const meridians = 36;
  for (let m = 0; m < meridians; m++) {
    const phi = (m / meridians) * Math.PI * 2;
    const samples = radii.map((r) => ({ p: embed(r, phi), c: lineColor(r) }));
    addColoredLine(gridGroup, samples, 0.42);
  }
  ringRadii(radii).forEach((r) => {
    const y = zAt(r);
    const samples = [];
    const n = 80;
    for (let i = 0; i <= n; i++) {
      const phi = (i / n) * Math.PI * 2;
      samples.push({
        p: new THREE.Vector3(r * Math.cos(phi), y, r * Math.sin(phi)),
        c: lineColor(r)
      });
    }
    addColoredLine(gridGroup, samples, 0.34);
  });

  const photon = 1.5 * rs;
  const isco = 3 * rs;
  const vacuumInner = collapsed() ? rs : R_STAR;
  if (photon > vacuumInner && photon < R_MAX) {
    addSolidLoop(markerGroup, photon, zAt(photon), 0xffb03a, 0.95);
  }
  if (isco > vacuumInner && isco < R_MAX) {
    addSolidLoop(markerGroup, isco, zAt(isco), 0x5ddeaf, 0.9);
  }
  if (collapsed()) {
    addSolidLoop(markerGroup, rs, 0, 0xff3300, 1);
    glow.scale.setScalar(rs);
    glow.position.y = 0.02;
    glow.visible = true;
  } else {
    addSolidLoop(markerGroup, R_STAR, zAt(R_STAR), 0xffe2b0, 0.95);
    glow.visible = false;
  }

  buildRays();
  placeClocks();
}

function rk4(u, w, dphi) {
  const acc = (uu) => 1.5 * rs * uu * uu - uu;
  const k1u = w;
  const k1w = acc(u);
  const k2u = w + 0.5 * dphi * k1w;
  const k2w = acc(u + 0.5 * dphi * k1u);
  const k3u = w + 0.5 * dphi * k2w;
  const k3w = acc(u + 0.5 * dphi * k2u);
  const k4u = w + dphi * k3w;
  const k4w = acc(u + dphi * k3u);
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
  let u = 1 / rp;
  let w = 0;
  let phi = 0;
  const half = [{ r: rp, phi: 0, w: 0 }];
  let far = null;
  for (let i = 0; i < 12000; i++) {
    const next = rk4(u, w, dphi);
    u = next[0];
    w = next[1];
    phi += dphi;
    if (!(u > 0)) break;
    const r = 1 / u;
    if (measure && r > 6000) {
      far = { r, phi, w };
      break;
    }
    if (r > R_MAX * 1.02) {
      if (!far) far = { r, phi, w };
      if (!measure) break;
    }
    if (!measure && r <= R_MAX * 1.02) half.push({ r, phi, w });
    if (!collapsed() && r < R_STAR * 0.98 && i > 2) break;
    if (collapsed() && r < rs * 1.02) break;
  }
  const drawn = [];
  for (let i = half.length - 1; i >= 1; i--) {
    drawn.push({ r: half[i].r, phi: -half[i].phi });
  }
  drawn.push(...half.map((p) => ({ r: p.r, phi: p.phi })));
  let defl = null;
  if (far) defl = 2 * (heading(far.r, far.phi, far.w) - Math.PI / 2);
  return { drawn, defl, b: rp / Math.sqrt(1 - rs / rp) };
}

function traceCapture(b) {
  let u = 1 / (R_MAX * 0.96);
  const under = 1 / (b * b) - u * u * (1 - rs * u);
  if (under <= 0) return [];
  let w = Math.sqrt(under);
  let phi = 0;
  const pts = [];
  let t = 0;
  const dphi = 0.007;
  for (let i = 0; i < 8000; i++) {
    const r = 1 / u;
    pts.push({ r, phi, t });
    if (r < rs * 1.025) break;
    const alpha = Math.max(1e-4, 1 - rs / r);
    const dt = (r * r) / (b * alpha) * dphi;
    t += dt;
    const next = rk4(u, w, dphi);
    u = next[0];
    w = next[1];
    phi += dphi;
    if (!(u > 0)) break;
  }
  return pts;
}

function pushRay(points, color, timed) {
  if (points.length < 2) return;
  const geom = new THREE.BufferGeometry().setFromPoints(points.map((p) => embed(p.r, p.phi)));
  const line = new THREE.Line(geom, new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.92,
    depthWrite: false
  }));
  line.renderOrder = 3;
  rayGroup.add(line);

  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 12, 10),
    new THREE.MeshBasicMaterial({ color })
  );
  scene.add(mesh);
  const path = { pts: points, t: 0, mesh, timed: !!timed, color };
  rayDots.push(path);
}

function buildRays() {
  weakDeflection = null;
  weakExpected = null;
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
    const strong = traceScatter(rpStrong, false);
    pushRay(strong.drawn, 0xff9a2a, false);
  }
  if (collapsed()) {
    const cap = traceCapture(2.15 * rs);
    pushRay(cap, 0xff5544, true);
  }
}

function makeClocks() {
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(1, 24),
      new THREE.MeshBasicMaterial({ color: 0x101018, side: THREE.DoubleSide })
    );
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 1, 28),
      new THREE.MeshBasicMaterial({ color: 0xf0d7a2, side: THREE.DoubleSide })
    );
    const hand = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 0.1),
      new THREE.MeshBasicMaterial({ color: 0xfff0c8, side: THREE.DoubleSide })
    );
    hand.position.x = 0.28;
    const pivot = new THREE.Group();
    pivot.add(hand);
    g.add(face, rim, pivot);
    g.userData.pivot = pivot;
    g.userData.r = R_MAX * 0.5;
    clockGroup.add(g);
  }
}

function placeClocks() {
  const inner = collapsed() ? rs * 1.4 : R_STAR * 1.25;
  const mid = collapsed() ? Math.min(R_MAX * 0.55, Math.max(iscoSafe(), rs * 4)) : R_MAX * 0.5;
  const outer = R_MAX * 0.82;
  const radii = [inner, mid, outer];
  clockGroup.children.forEach((g, i) => {
    const r = Math.min(R_MAX * 0.9, Math.max(radii[i], collapsed() ? rs * 1.2 : R_STAR * 1.05));
    g.userData.r = r;
    const p = embed(r, 0.55 + i * 0.15);
    g.position.copy(p);
    const s = 0.16 + 0.01 * r;
    g.scale.setScalar(s);
  });
}

function iscoSafe() {
  return 3 * rs;
}

function stepClocks(dt) {
  clockGroup.children.forEach((g) => {
    const rate = lapseAt(g.userData.r);
    g.userData.angle = (g.userData.angle || 0) + dt * rate * 1.7;
    g.userData.pivot.rotation.z = g.userData.angle;
    g.lookAt(camera.position);
  });
}

function stepDots(dt) {
  rayDots.forEach((path) => {
    const pts = path.pts;
    if (pts.length < 2) return;
    if (!path.timed) {
      path.t = (path.t + dt * 0.15) % 1;
      const f = path.t * (pts.length - 1);
      const i = Math.floor(f);
      const u = f - i;
      const a = embed(pts[i].r, pts[i].phi);
      const b = embed(pts[Math.min(i + 1, pts.length - 1)].r, pts[Math.min(i + 1, pts.length - 1)].phi);
      path.mesh.position.lerpVectors(a, b, u);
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
    const a = embed(pts[i].r, pts[i].phi);
    const b = embed(pts[i + 1].r, pts[i + 1].phi);
    path.mesh.position.lerpVectors(a, b, u);
  });
}

function zoomFactor() {
  return Math.min(8, Math.max(0.35, (Math.max(rs, 0.8) * 4.2) / dist));
}

function stepHawking(dt) {
  if (!collapsed()) return;
  const T = 1 / (4 * Math.PI * rs);
  const zoom = zoomFactor();
  const rate = (0.2 + 22 * T) * (0.35 + zoom);
  let spawn = rate * dt;
  while (spawn > 0) {
    if (spawn < 1 && Math.random() > spawn) break;
    const phi = Math.random() * Math.PI * 2;
    const r0 = rs * (1.012 + Math.random() * 0.035);
    quanta.push({ r: r0, phi, dir: 1, age: 0 });
    quanta.push({ r: r0, phi: phi + 0.04, dir: -1, age: 0 });
    spawn -= 1;
    if (quanta.length > MAX_Q) quanta.splice(0, quanta.length - MAX_Q);
  }
  const speed = 0.62 * Math.max(rs, 0.6);
  for (let i = quanta.length - 1; i >= 0; i--) {
    const q = quanta[i];
    const alpha = Math.max(1e-5, 1 - rs / q.r);
    q.r += q.dir * alpha * speed * dt;
    q.age += dt;
    if (q.dir > 0 && (q.r > R_MAX * 0.92 || q.age > 18)) quanta.splice(i, 1);
    else if (q.dir < 0 && (q.r <= rs * 1.004 || q.age > 8)) quanta.splice(i, 1);
    else if (q.r <= rs * 1.001) quanta.splice(i, 1);
  }
  const pos = hawkingGeom.attributes.position.array;
  const col = hawkingGeom.attributes.color.array;
  const n = quanta.length;
  for (let i = 0; i < n; i++) {
    const q = quanta[i];
    const p = embed(Math.max(q.r, rs), q.phi);
    pos[i * 3] = p.x;
    pos[i * 3 + 1] = p.y + 0.03;
    pos[i * 3 + 2] = p.z;
    const local = 1 / Math.sqrt(Math.max(1e-3, 1 - rs / Math.max(q.r, rs * 1.001)));
    const hot = Math.min(1, Math.max(0, (local - 1) / 7));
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
  hawkingGeom.computeBoundingSphere();
  hawkingMat.size = Math.max(0.055, rs * 0.028) * (0.75 + 0.2 * Math.min(zoom, 4));
  glow.material.opacity = Math.min(0.62, 0.04 + 0.07 * zoom);
  glow.scale.setScalar(rs);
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

function updateHud() {
  const M = rs / 2;
  document.getElementById("rsValue").textContent = rs.toFixed(2);
  document.getElementById("mValue").textContent = M.toFixed(2);
  const buch = (8 / 9) * R_STAR;
  let status;
  if (collapsed()) {
    status = "Black hole. Horizon is the throat at r = rs. Vacuum outside. Hawking flux is on.";
  } else if (rs >= buch) {
    status = "Past the Buchdahl limit rs = (8/9)R. A static constant-density star cannot support this.";
  } else if (rs > R_STAR / 3) {
    status = "Static star. Interior cap is the constant-density geometry, matched to the vacuum Flamm exterior.";
  } else {
    status = "Weak field. The slice is almost flat. Clocks still run slow by the lapse √(1 − rs/r).";
  }
  document.getElementById("status").textContent = status;
  const innermost = collapsed() ? rs * 1.4 : R_STAR;
  document.getElementById("lapseValue").textContent = lapseAt(innermost).toFixed(2);

  const hawk = document.getElementById("hawking");
  if (!collapsed()) {
    hawk.textContent = "No horizon, so no Hawking radiation. Raise rs to the stellar surface.";
  } else {
    const T = 1 / (4 * Math.PI * rs);
    const rLocal = rs * 1.02;
    const local = T / Math.sqrt(1 - rs / rLocal);
    hawk.textContent = "Hawking T_H = 1/(8πM) = " + T.toFixed(4)
      + " (geometric). At r = 1.02 rs the local temperature is " + local.toFixed(3)
      + ". Larger holes are colder. Zoom in: quanta crawl off the throat, then redshift.";
  }
  const defl = document.getElementById("defl");
  if (weakDeflection == null) {
    defl.textContent = "";
  } else {
    defl.textContent = "Light deflection " + weakDeflection.toFixed(3)
      + " rad · weak-field 4GM/b = " + weakExpected.toFixed(3) + " rad";
  }
}

function animate(now) {
  if (!animate.prev) animate.prev = now;
  const dt = Math.min(0.05, (now - animate.prev) / 1000);
  animate.prev = now;
  simTime += dt;
  if (!dragging) theta += dt * 0.05;
  if (Math.abs(rs - builtRs) > 1e-6) rebuild(false);
  updateCamera();
  stepClocks(dt);
  stepDots(dt);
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
