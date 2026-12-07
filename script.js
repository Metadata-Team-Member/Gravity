let scene, camera, renderer, grid, sphere, mass = 0;
const MAX_MASS = 100;
const BLACK_HOLE_THRESHOLD = 75;

function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050510);

  camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
  camera.position.set(0, 12, 22);
  camera.lookAt(0, 0, 0);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  document.getElementById('container').appendChild(renderer.domElement);

  // Lights
  scene.add(new THREE.AmbientLight(0x404060));
  const dir = new THREE.DirectionalLight(0xffffff, 0.8);
  dir.position.set(10, 20, 10);
  scene.add(dir);

  // Spacetime grid (deformable)
  createGrid();

  // UI
  document.getElementById('addSphere').onclick = addSphere;
  document.getElementById('increase').onclick = () => changeMass(5);
  document.getElementById('decrease').onclick = () => changeMass(-5);

  window.addEventListener('resize', onWindowResize);
  animate();
}

function createGrid() {
  const size = 40;
  const divisions = 40;
  const geometry = new THREE.PlaneGeometry(size, size, divisions, divisions);
  geometry.rotateX(-Math.PI / 2);

  const material = new THREE.MeshBasicMaterial({
    color: 0x4466cc,
    wireframe: true,
    transparent: true,
    opacity: 0.7
  });

  grid = new THREE.Mesh(geometry, material);
  scene.add(grid);
}

function addSphere() {
  if (sphere) return;
  const geo = new THREE.SphereGeometry(0.4, 32, 32);
  const mat = new THREE.MeshPhongMaterial({ color: 0xffaa44, shininess: 80 });
  sphere = new THREE.Mesh(geo, mat);
  sphere.position.y = 0.4;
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
  let color = 0xffaa44;
  let radius = 0.4 + mass * 0.03;

  if (mass > BLACK_HOLE_THRESHOLD) {
    statusText = 'BLACK HOLE — spacetime curved into a horizon';
    color = 0x111111;
    radius = 1.2 + (mass - BLACK_HOLE_THRESHOLD) * 0.02;
  } else if (mass > 50) {
    statusText = 'Extreme curvature — approaching singularity';
    color = 0xff4444;
  } else if (mass > 20) {
    statusText = 'Strong gravity well';
    color = 0xff7744;
  } else if (mass > 0) {
    statusText = 'Spacetime curving around mass';
  }

  statusEl.textContent = statusText;

  if (sphere) {
    sphere.scale.setScalar(radius / 0.4);
    sphere.material.color.setHex(color);
    if (mass > BLACK_HOLE_THRESHOLD) {
      sphere.material.emissive = new THREE.Color(0x220000);
    } else {
      sphere.material.emissive = new THREE.Color(0x000000);
    }
  }

  // Deform grid
  const positions = grid.geometry.attributes.position;
  const strength = mass * 0.15;
  const width = 8 + mass * 0.05;

  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const dist = Math.sqrt(x * x + z * z);
    // Approximate gravitational potential well (visual)
    const well = -strength * Math.exp(-dist * dist / (width * width));
    positions.setY(i, well);
  }
  positions.needsUpdate = true;
  grid.geometry.computeVertexNormals();
}

function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function animate() {
  requestAnimationFrame(animate);
  if (sphere && mass > 0) {
    sphere.rotation.y += 0.005;
  }
  renderer.render(scene, camera);
}

init();
