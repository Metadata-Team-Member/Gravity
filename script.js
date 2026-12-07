let scene, camera, renderer, grid, sphere;
let mass = 0;
let cameraDistance = 32;

const HALF = 14;
const DIVS = 20;
const BLACK_HOLE_MASS = 72;

// Throat profile. Curvature of the Schwarzschild spatial slice is
// localized (Riemann ~ rs/r^3) and the Flamm embedding goes vertical at
// r = rs. A purely conformal chart hides that, so the display radius
// eases from a tight throat to Euclidean across a few Schwarzschild radii.
const THROAT = 0.55;
const RECOVER = 0.55;
const SHARP = 1.35;

let segmentPairs = [];

function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050510);

  camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.05, 500);
  camera.position.set(18, 11, 18);
  cameraDistance = camera.position.length();
  camera.lookAt(0, 0, 0);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  document.getElementById("container").appendChild(renderer.domElement);

  buildLattice();
  createGrid();

  document.getElementById("addSphere").onclick = addSphere;
  window.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("resize", onWindowResize);
  animate();
}

function setCameraDistance(distance) {
  cameraDistance = Math.max(2.4, Math.min(90, distance));
  const len = Math.hypot(camera.position.x, camera.position.y, camera.position.z) || 1;
  camera.position.multiplyScalar(cameraDistance / len);
  camera.lookAt(0, 0, 0);
}

function schwarzschildRadius(m) {
  return (m / 100) * HALF * 0.58;
}

function displayRadius(r, rs) {
  if (rs <= 1e-6) return r;
  const throat = rs * THROAT;
  if (r <= rs) return throat;
  const x = (r - rs) / (RECOVER * rs);
  const grow = Math.pow(1 - Math.exp(-x), SHARP);
  return throat + (r - throat) * grow;
}

function warp(x, y, z, rs) {
  const r = Math.hypot(x, y, z);
  if (r < 1e-8) return { x: 0, y: 0, z: 0 };
  const s = displayRadius(r, rs) / r;
  return { x: x * s, y: y * s, z: z * s };
}

function hitSphereT(ax, ay, az, bx, by, bz, rs) {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const A = dx * dx + dy * dy + dz * dz;
  const B = 2 * (ax * dx + ay * dy + az * dz);
  const C = ax * ax + ay * ay + az * az - rs * rs;
  const disc = B * B - 4 * A * C;
  if (disc < 0 || A < 1e-12) return null;
  const root = Math.sqrt(disc);
  const t1 = (-B - root) / (2 * A);
  const t2 = (-B + root) / (2 * A);
  if (t1 > 0.0001 && t1 < 0.9999) return t1;
  if (t2 > 0.0001 && t2 < 0.9999) return t2;
  return null;
}

function buildLattice() {
  const step = (2 * HALF) / DIVS;
  const pairs = [];
  for (let i = 0; i <= DIVS; i++) {
    for (let j = 0; j <= DIVS; j++) {
      const a = -HALF + i * step;
      const b = -HALF + j * step;
      for (let k = 0; k < DIVS; k++) {
        const c0 = -HALF + k * step;
        const c1 = c0 + step;
        pairs.push(c0, a, b, c1, a, b);
        pairs.push(a, c0, b, a, c1, b);
        pairs.push(a, b, c0, a, b, c1);
      }
    }
  }
  segmentPairs = pairs;
}

function createGrid() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0], 3));
  const material = new THREE.LineBasicMaterial({
    color: 0xd6e6ff,
    transparent: true,
    opacity: 0.3,
    depthWrite: false
  });
  grid = new THREE.LineSegments(geometry, material);
  grid.renderOrder = 2;
  scene.add(grid);
  rebuildGrid(0);
}

function rebuildGrid(rs) {
  const out = [];
  const p = segmentPairs;
  for (let i = 0; i < p.length; i += 6) {
    let ax = p[i], ay = p[i + 1], az = p[i + 2];
    let bx = p[i + 3], by = p[i + 4], bz = p[i + 5];
    const ra = Math.hypot(ax, ay, az);
    const rb = Math.hypot(bx, by, bz);
    if (rs > 1e-6 && ra <= rs && rb <= rs) continue;
    if (rs > 1e-6 && (ra < rs || rb < rs)) {
      const t = hitSphereT(ax, ay, az, bx, by, bz, rs);
      if (t == null) continue;
      const hx = ax + (bx - ax) * t;
      const hy = ay + (by - ay) * t;
      const hz = az + (bz - az) * t;
      if (ra < rs) {
        ax = hx; ay = hy; az = hz;
      } else {
        bx = hx; by = hy; bz = hz;
      }
    }
    const wa = warp(ax, ay, az, rs);
    const wb = warp(bx, by, bz, rs);
    out.push(wa.x, wa.y, wa.z, wb.x, wb.y, wb.z);
  }
  grid.geometry.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
  grid.geometry.computeBoundingSphere();
}

function addSphere() {
  if (sphere) return;
  const geo = new THREE.SphereGeometry(1, 48, 32);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffaa66,
    transparent: true,
    opacity: 0.4,
    depthWrite: false
  });
  sphere = new THREE.Mesh(geo, mat);
  sphere.renderOrder = 1;
  scene.add(sphere);
  mass = 8;
  updateSimulation();
}

function onWheel(e) {
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) {
    setCameraDistance(cameraDistance * Math.exp(Math.sign(e.deltaY) * 0.1));
    return;
  }
  if (!sphere) return;
  const dir = e.deltaY > 0 ? -1 : 1;
  const mag = Math.min(7, Math.max(1.2, Math.abs(e.deltaY) / 35));
  mass = Math.max(0, Math.min(100, mass + dir * mag));
  updateSimulation();
}

function updateSimulation() {
  const rs = schwarzschildRadius(mass);
  const throat = displayRadius(rs, rs);
  document.getElementById("massValue").textContent = mass.toFixed(0);
  document.getElementById("rsValue").textContent = rs.toFixed(2);

  let statusText = "Minkowski — flat spatial slice";
  let color = 0xffaa66;
  let opacity = 0.42;
  let radius = Math.max(throat * 2.6, 0.55);

  if (mass >= BLACK_HOLE_MASS) {
    statusText = "Horizon — embedding slope vertical, lines packed on the throat";
    color = 0x000000;
    opacity = 0.16;
    radius = Math.max(throat, 0.25);
  } else if (mass > 46) {
    statusText = "Strong field — curvature ~ M/r\u00b3, lines bending into the well";
    color = 0x991818;
    opacity = 0.28;
    radius = Math.max(throat * 1.7, 0.6);
  } else if (mass > 16) {
    statusText = "Curved space — grid leaves Euclidean";
    color = 0xdd6633;
    opacity = 0.36;
  } else if (mass > 0) {
    statusText = "Weak field — curvature still tight around the mass";
  }

  document.getElementById("status").textContent = statusText;
  rebuildGrid(rs);

  if (sphere) {
    sphere.scale.setScalar(radius);
    sphere.material.color.setHex(color);
    sphere.material.opacity = opacity;
  }
}

function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
  requestAnimationFrame(animate);
  if (grid) grid.rotation.y += 0.0006;
  renderer.render(scene, camera);
}

init();
