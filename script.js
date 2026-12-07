let scene, camera, renderer, grid, sphere, mass = 0;
const MAX_MASS = 100;
const BLACK_HOLE_THRESHOLD = 75;

// Store original positions for deformation
let originalPositions = [];

function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050510);

  camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
  camera.position.set(18, 12, 18);
  camera.lookAt(0, 0, 0);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  document.getElementById('container').appendChild(renderer.domElement);

  // Lights
  scene.add(new THREE.AmbientLight(0x303050));
  const dir = new THREE.DirectionalLight(0xffffff, 0.6);
  dir.position.set(10, 20, 10);
  scene.add(dir);

  // 3D Spacetime grid
  create3DGrid();

  // UI
  document.getElementById('addSphere').onclick = addSphere;
  document.getElementById('increase').onclick = () => changeMass(5);
  document.getElementById('decrease').onclick = () => changeMass(-5);

  window.addEventListener('resize', onWindowResize);
  animate();
}

function create3DGrid() {
  const size = 30;
  const divisions = 12;
  const step = size / divisions;
  const half = size / 2;

  const positions = [];
  const orig = [];

  // Create lines along X, Y, Z in a 3D lattice
  for (let i = 0; i <= divisions; i++) {
    for (let j = 0; j <= divisions; j++) {
      const a = -half + i * step;
      const b = -half + j * step;

      // Lines parallel to X
      positions.push(a, b, -half, a, b, half);
      orig.push(a, b, -half, a, b, half);

      // Lines parallel to Y
      positions.push(a, -half, b, a, half, b);
      orig.push(a, -half, b, a, half, b);

      // Lines parallel to Z
      positions.push(-half, a, b, half, a, b);
      orig.push(-half, a, b, half, a, b);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));

  const material = new THREE.LineBasicMaterial({
    color: 0x6688dd,
    transparent: true,
    opacity: 0.45
  });

  grid = new THREE.LineSegments(geometry, material);
  scene.add(grid);

  // Store originals for deformation
  originalPositions = orig.slice();
}

function addSphere() {
  if (sphere) return;
  const geo = new THREE.SphereGeometry(0.6, 32, 32);
  const mat = new THREE.MeshPhongMaterial({
    color: 0xffaa44,
    shininess: 60,
    transparent: true,
    opacity: 0.85
  });
  sphere = new THREE.Mesh(geo, mat);
  scene.add(sphere);
  mass = 10;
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
  let radius = 0.5 + mass * 0.025;

  if (mass > BLACK_HOLE_THRESHOLD) {
    statusText = 'BLACK HOLE — spacetime bunched into a horizon';
  } else if (mass > 50) {
    statusText = 'Extreme curvature — gridlines densifying';
  } else if (mass > 20) {
    statusText = 'Strong gravity — spacetime curving';
  } else if (mass > 0) {
    statusText = 'Spacetime curving around mass';
  }

  statusEl.textContent = statusText;

  if (sphere) {
    sphere.scale.setScalar(radius / 0.6);

    if (mass > BLACK_HOLE_THRESHOLD) {
      // Completely black, middle transparent so grid is visible through it
      sphere.material.color.setHex(0x000000);
      sphere.material.emissive = new THREE.Color(0x000000);
      sphere.material.opacity = 0.35;
      sphere.material.transparent = true;
    } else {
      const t = Math.min(1, mass / 60);
      const r = Math.floor(255 - t * 180);
      const g = Math.floor(170 - t * 140);
      const b = Math.floor(68 - t * 50);
      sphere.material.color.setRGB(r / 255, g / 255, b / 255);
      sphere.material.opacity = 0.9;
      sphere.material.emissive = new THREE.Color(0x000000);
    }
  }

  // Deform 3D grid: pull vertices toward center (bunching spacetime)
  const posAttr = grid.geometry.attributes.position;
  const strength = mass * 0.018;
  const width = 6 + mass * 0.04;

  for (let i = 0; i < posAttr.count; i++) {
    const ox = originalPositions[i * 3];
    const oy = originalPositions[i * 3 + 1];
    const oz = originalPositions[i * 3 + 2];

    const dist = Math.sqrt(ox * ox + oy * oy + oz * oz) || 0.001;
    // Radial pull toward origin — densifies lines near the mass
    const pull = strength * Math.exp(-dist * dist / (width * width));
    const factor = Math.max(0.15, 1 - pull); // don't collapse to zero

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
  if (grid) grid.rotation.y += 0.0015;
  if (sphere && mass > 0) sphere.rotation.y += 0.004;
  renderer.render(scene, camera);
}

init();
