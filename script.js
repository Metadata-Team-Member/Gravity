let scene, camera, renderer, grid, sphere, mass = 0;
const MAX_MASS = 100;
const BLACK_HOLE_THRESHOLD = 70;

let originalPositions = [];

function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050510);

  camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 1000);
  camera.position.set(22, 14, 22);
  camera.lookAt(0, 0, 0);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  document.getElementById('container').appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0x404070));
  const dir = new THREE.DirectionalLight(0xffffff, 0.5);
  dir.position.set(15, 25, 10);
  scene.add(dir);

  create3DGrid();

  document.getElementById('addSphere').onclick = addSphere;

  // Mouse wheel changes mass
  window.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (!sphere) return;
    const delta = e.deltaY > 0 ? -4 : 4;
    changeMass(delta);
  }, { passive: false });

  window.addEventListener('resize', onWindowResize);
  animate();
}

function create3DGrid() {
  const size = 28;
  const divisions = 10;
  const step = size / divisions;
  const half = size / 2;

  const positions = [];
  const orig = [];

  // Full 3D lattice: lines in all three axes
  for (let i = 0; i <= divisions; i++) {
    for (let j = 0; j <= divisions; j++) {
      const a = -half + i * step;
      const b = -half + j * step;

      // Parallel to X
      positions.push(a, b, -half, a, b, half);
      orig.push(a, b, -half, a, b, half);

      // Parallel to Y
      positions.push(a, -half, b, a, half, b);
      orig.push(a, -half, b, a, half, b);

      // Parallel to Z
      positions.push(-half, a, b, half, a, b);
      orig.push(-half, a, b, half, a, b);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));

  const material = new THREE.LineBasicMaterial({
    color: 0x77aaff,
    transparent: true,
    opacity: 0.5
  });

  grid = new THREE.LineSegments(geometry, material);
  scene.add(grid);
  originalPositions = orig.slice();
}

function addSphere() {
  if (sphere) return;
  const geo = new THREE.SphereGeometry(0.7, 32, 32);
  const mat = new THREE.MeshPhongMaterial({
    color: 0xffaa44,
    shininess: 50,
    transparent: true,
    opacity: 0.8
  });
  sphere = new THREE.Mesh(geo, mat);
  scene.add(sphere);
  mass = 12;
  updateSimulation();
}

function changeMass(delta) {
  if (!sphere) return;
  mass = Math.max(0, Math.min(MAX_MASS, mass + delta));
  updateSimulation();
}

function updateSimulation() {
  document.getElementById('massValue').textContent = mass.toFixed(0);
  const statusEl = document.getElementById('status');

  let statusText = 'Flat spacetime';
  let radius = 0.55 + mass * 0.03;

  if (mass > BLACK_HOLE_THRESHOLD) {
    statusText = 'BLACK HOLE — gridlines bunched into horizon';
  } else if (mass > 45) {
    statusText = 'Extreme curvature — spacetime densifying';
  } else if (mass > 18) {
    statusText = 'Strong gravity — 3D grid curving inward';
  } else if (mass > 0) {
    statusText = 'Spacetime curving around mass';
  }
  statusEl.textContent = statusText;

  if (sphere) {
    sphere.scale.setScalar(radius / 0.7);

    if (mass > BLACK_HOLE_THRESHOLD) {
      sphere.material.color.setHex(0x000000);
      sphere.material.emissive = new THREE.Color(0x000000);
      sphere.material.opacity = 0.25; // transparent middle so grid shows through
      sphere.material.transparent = true;
    } else {
      const t = Math.min(1, mass / 55);
      sphere.material.color.setRGB(
        (255 - t * 200) / 255,
        (160 - t * 130) / 255,
        (50 - t * 40) / 255
      );
      sphere.material.opacity = 0.85;
      sphere.material.emissive = new THREE.Color(0x000000);
    }
  }

  // Radial bunching of the 3D lattice
  const posAttr = grid.geometry.attributes.position;
  const strength = mass * 0.022;
  const width = 5.5 + mass * 0.035;

  for (let i = 0; i < posAttr.count; i++) {
    const ox = originalPositions[i * 3];
    const oy = originalPositions[i * 3 + 1];
    const oz = originalPositions[i * 3 + 2];
    const dist = Math.sqrt(ox * ox + oy * oy + oz * oz) || 0.01;
    const pull = strength * Math.exp(-dist * dist / (width * width));
    const factor = Math.max(0.12, 1 - pull);
    posAttr.setXYZ(i, ox * factor, oy * factor, oz * factor);
  }
  posAttr.needsUpdate = true;
}

function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
  requestAnimationFrame(animate);
  if (grid) {
    grid.rotation.y += 0.002;
    grid.rotation.x += 0.0004;
  }
  if (sphere) sphere.rotation.y += 0.005;
  renderer.render(scene, camera);
}

init();
