const socket = io();
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1120);
scene.fog = new THREE.Fog(0x0b1120, 40, 200);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 600);

const hudHealth = document.getElementById('hud-health');
const hudCoins = document.getElementById('hud-coins');
const hudWeapon = document.getElementById('hud-weapon');
const shopPanel = document.getElementById('shop');
const shopItems = document.getElementById('shop-items');
const notificationsEl = document.getElementById('notifications');

const state = {
  playerId: null,
  weapons: {},
  currentWeapon: 'pistol',
  coins: 0,
  health: 100,
  shopOpen: false
};

const localPlayer = {
  position: new THREE.Vector3(0, 1.5, 0),
  velocity: new THREE.Vector3(),
  rotation: { yaw: Math.PI, pitch: -0.15 },
  speed: 16,
  height: 1.6
};

const keyState = new Set();
let pointerLocked = false;
let mouseDown = false;
let lastLocalShot = 0;
let lastCoins = 0;
let lastWeapon = 'pistol';

const playerMeshes = new Map();
const zombieMeshes = new Map();
let serverPlayers = [];
let serverZombies = [];

initScene();
setupInput();
requestAnimationFrame(loop);
setInterval(sendPlayerUpdate, 50);

const username = window.prompt('Enter your callsign', `Survivor-${Math.floor(Math.random() * 1000)}`) || 'Survivor';
socket.emit('join', username);

socket.on('init', (payload) => {
  state.playerId = payload.id;
  state.weapons = payload.weapons;
  buildShop();
  payload.players?.forEach((p) => syncPlayerMesh(p));
  payload.zombies?.forEach((z) => syncZombieMesh(z));
  const me = payload.players?.find((p) => p.id === payload.id);
  if (me) {
    localPlayer.position.set(me.position.x, me.position.y, me.position.z);
    state.currentWeapon = me.weapon;
    state.coins = me.coins;
    updateHUD();
  }
});

socket.on('state', (payload) => {
  serverPlayers = payload.players || [];
  serverZombies = payload.zombies || [];
  state.weapons = payload.weapons || state.weapons;

  const me = serverPlayers.find((p) => p.id === state.playerId);
  if (me) {
    smoothAssign(localPlayer.position, me.position, 0.2);
    state.currentWeapon = me.weapon;
    state.coins = me.coins;
    state.health = me.health;
    updateHUD();
    updateShopButtons();
    if (me.coins > lastCoins) {
      notify(`+${me.coins - lastCoins} coins`);
    }
    if (me.weapon !== lastWeapon) {
      notify(`Equipped ${state.weapons[me.weapon]?.name || me.weapon}`);
    }
    lastCoins = me.coins;
    lastWeapon = me.weapon;
  }
});

socket.on('weaponPurchased', (payload) => {
  if (payload.coins !== undefined) {
    state.coins = payload.coins;
    updateHUD();
  }
  if (payload.weapon) {
    state.currentWeapon = payload.weapon;
    lastWeapon = payload.weapon;
    updateHUD();
    notify(`Purchased ${state.weapons[payload.weapon]?.name || payload.weapon}`);
  }
  updateShopButtons();
});

function loop(now) {
  requestAnimationFrame(loop);
  const delta = Math.min((now - (loop.lastTime || now)) / 1000, 0.05);
  loop.lastTime = now;
  updateLocalMovement(delta);
  syncPlayers();
  syncZombies();
  updateCamera();
  renderer.render(scene, camera);
}

function initScene() {
  const ambient = new THREE.AmbientLight(0xffffff, 0.4);
  scene.add(ambient);

  const directional = new THREE.DirectionalLight(0xffffff, 1.1);
  directional.position.set(40, 80, 20);
  directional.castShadow = true;
  scene.add(directional);

  const groundGeo = new THREE.PlaneGeometry(400, 400, 1, 1);
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x0d1f0f });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x1b2a3a });
  const wallGeo = new THREE.BoxGeometry(8, 4, 40);
  for (let i = 0; i < 6; i += 1) {
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.set((Math.random() - 0.5) * 140, 2, (Math.random() - 0.5) * 140);
    wall.rotation.y = Math.random() * Math.PI;
    scene.add(wall);
  }
}

function setupInput() {
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'KeyB') {
      toggleShop();
      return;
    }
    keyState.add(e.code);
  });

  window.addEventListener('keyup', (e) => {
    keyState.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keyState.clear();
    mouseDown = false;
  });

  canvas.addEventListener('mousedown', (e) => {
    if (state.shopOpen) return;
    if (!pointerLocked) {
      canvas.requestPointerLock();
    }
    if (e.button === 0) {
      mouseDown = true;
      tryShoot();
    }
  });

  document.addEventListener('mouseup', (e) => {
    if (e.button === 0) {
      mouseDown = false;
    }
  });

  document.addEventListener('pointerlockchange', () => {
    pointerLocked = document.pointerLockElement === canvas;
  });

  document.addEventListener('mousemove', (e) => {
    if (!pointerLocked || state.shopOpen) return;
    const sensitivity = 0.0025;
    localPlayer.rotation.yaw -= e.movementX * sensitivity;
    localPlayer.rotation.pitch -= e.movementY * sensitivity;
    localPlayer.rotation.pitch = Math.max(-1.2, Math.min(1.2, localPlayer.rotation.pitch));
  });
}

function updateLocalMovement(delta) {
  if (!state.playerId) return;
  if (state.shopOpen) return;
  const direction = new THREE.Vector3();
  if (keyState.has('KeyW')) direction.z -= 1;
  if (keyState.has('KeyS')) direction.z += 1;
  if (keyState.has('KeyA')) direction.x -= 1;
  if (keyState.has('KeyD')) direction.x += 1;

  if (direction.lengthSq() > 0) {
    direction.normalize();
    const yaw = localPlayer.rotation.yaw;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const moveX = direction.x * cos - direction.z * sin;
    const moveZ = direction.x * sin + direction.z * cos;
    localPlayer.position.x += moveX * localPlayer.speed * delta;
    localPlayer.position.z += moveZ * localPlayer.speed * delta;
  }

  localPlayer.position.y = localPlayer.height;
  clampPosition(localPlayer.position);

  if (mouseDown) {
    tryShoot();
  }
}

function updateCamera() {
  const target = playerMeshes.get(state.playerId)?.position || localPlayer.position;
  const forward = getForwardVector(true);
  const cameraTarget = target.clone();
  const camOffset = forward.clone().multiplyScalar(-8);
  camOffset.y += 4;
  camera.position.copy(target.clone().add(camOffset));
  camera.lookAt(target.clone().add(new THREE.Vector3(0, 1.5, 0)));
}

function getForwardVector(includeVertical = false) {
  const yaw = localPlayer.rotation.yaw;
  const pitch = includeVertical ? localPlayer.rotation.pitch : 0;
  const horizontal = Math.cos(pitch);
  const vector = new THREE.Vector3(
    Math.sin(yaw) * horizontal,
    includeVertical ? Math.sin(pitch) : 0,
    Math.cos(yaw) * horizontal
  );
  vector.normalize();
  return vector;
}

function clampPosition(vec) {
  const limit = 180;
  vec.x = Math.max(-limit, Math.min(limit, vec.x));
  vec.z = Math.max(-limit, Math.min(limit, vec.z));
}

function syncPlayers() {
  const seen = new Set();
  serverPlayers.forEach((player) => {
    seen.add(player.id);
    const mesh = syncPlayerMesh(player);
    if (player.id !== state.playerId) {
      smoothAssign(mesh.position, player.position, 0.3);
      mesh.rotation.y = player.rotation?.y || 0;
    } else {
      mesh.position.copy(localPlayer.position);
      mesh.rotation.y = localPlayer.rotation.yaw;
    }
  });

  // Ensure the local player mesh exists even before the first server state packet arrives.
  if (state.playerId && !playerMeshes.has(state.playerId)) {
    syncPlayerMesh({
      id: state.playerId,
      position: {
        x: localPlayer.position.x,
        y: localPlayer.position.y,
        z: localPlayer.position.z
      },
      rotation: { y: localPlayer.rotation.yaw },
      weapon: state.currentWeapon
    });
  }

  [...playerMeshes.keys()].forEach((id) => {
    if (id === state.playerId) return;
    if (!seen.has(id)) {
      const mesh = playerMeshes.get(id);
      scene.remove(mesh);
      playerMeshes.delete(id);
    }
  });
}

function syncPlayerMesh(player) {
  let mesh = playerMeshes.get(player.id);
  if (!mesh) {
    const geo = new THREE.BoxGeometry(1.2, 2.2, 1.2);
    const mat = new THREE.MeshStandardMaterial({ color: player.id === state.playerId ? 0x3ba7ff : 0xff914d, metalness: 0.1, roughness: 0.6 });
    mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(player.position.x, player.position.y, player.position.z);
    scene.add(mesh);
    playerMeshes.set(player.id, mesh);
  }
  return mesh;
}

function syncZombies() {
  const seen = new Set();
  serverZombies.forEach((zombie) => {
    seen.add(zombie.id);
    const mesh = syncZombieMesh(zombie);
    smoothAssign(mesh.position, zombie.position, 0.4);
    mesh.visible = zombie.alive;
  });

  [...zombieMeshes.keys()].forEach((id) => {
    if (!seen.has(id)) {
      const mesh = zombieMeshes.get(id);
      scene.remove(mesh);
      zombieMeshes.delete(id);
    }
  });
}

function syncZombieMesh(zombie) {
  let mesh = zombieMeshes.get(zombie.id);
  if (!mesh) {
    const geo = new THREE.BoxGeometry(1.6, 2.4, 1.2);
    const mat = new THREE.MeshStandardMaterial({ color: 0x77dd77, emissive: 0x113311, roughness: 0.9 });
    mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(zombie.position.x, zombie.position.y, zombie.position.z);
    scene.add(mesh);
    zombieMeshes.set(zombie.id, mesh);
  }
  return mesh;
}

function smoothAssign(target, source, lerpFactor) {
  if (!source || !target) return;
  target.x += (source.x - target.x) * lerpFactor;
  target.y += (source.y - target.y) * lerpFactor;
  target.z += (source.z - target.z) * lerpFactor;
}

function sendPlayerUpdate() {
  if (!state.playerId) return;
  socket.emit('updatePlayer', {
    position: {
      x: localPlayer.position.x,
      y: localPlayer.position.y,
      z: localPlayer.position.z
    },
    rotation: {
      x: localPlayer.rotation.pitch,
      y: localPlayer.rotation.yaw,
      z: 0
    }
  });
}

function tryShoot() {
  if (!state.playerId || state.shopOpen) return;
  const weapon = state.weapons[state.currentWeapon];
  if (!weapon) return;
  const now = performance.now();
  const minInterval = 1000 / (weapon.fireRate || 1);
  if (now - lastLocalShot < minInterval) return;
  lastLocalShot = now;

  const origin = {
    x: localPlayer.position.x,
    y: localPlayer.position.y + 0.6,
    z: localPlayer.position.z
  };
  const dirVec = getForwardVector(true);
  const direction = { x: dirVec.x, y: dirVec.y, z: dirVec.z };
  socket.emit('shoot', { origin, direction });
  spawnTracer(origin, direction, weapon.range || 50);
}

function spawnTracer(origin, direction, range) {
  const start = new THREE.Vector3(origin.x, origin.y, origin.z);
  const end = start.clone().add(new THREE.Vector3(direction.x, direction.y, direction.z).normalize().multiplyScalar(Math.min(range, 50)));
  const geometry = new THREE.BufferGeometry().setFromPoints([start, end]);
  const material = new THREE.LineBasicMaterial({ color: 0xfff2a1 });
  const line = new THREE.Line(geometry, material);
  scene.add(line);
  setTimeout(() => {
    scene.remove(line);
    geometry.dispose();
    material.dispose();
  }, 80);
}

function buildShop() {
  if (!state.weapons) return;
  shopItems.innerHTML = '';
  Object.entries(state.weapons).forEach(([key, weapon]) => {
    const card = document.createElement('div');
    card.className = 'shop-card';
    card.innerHTML = `
      <h3>${weapon.name}</h3>
      <p>Damage: ${weapon.damage}</p>
      <p>Fire Rate: ${weapon.fireRate}/s</p>
      <p>Range: ${weapon.range}</p>
      <button data-weapon="${key}">Buy • ${weapon.cost}c</button>
    `;
    const button = card.querySelector('button');
    button.addEventListener('click', () => {
      socket.emit('purchaseWeapon', key);
    });
    shopItems.appendChild(card);
  });
  updateShopButtons();
}

function updateShopButtons() {
  shopItems.querySelectorAll('button').forEach((button) => {
    const weaponKey = button.dataset.weapon;
    const weapon = state.weapons[weaponKey];
    const isOwned = state.currentWeapon === weaponKey;
    button.disabled = !weapon || weapon.cost > state.coins || isOwned;
    if (weapon) {
      button.textContent = isOwned ? 'Equipped' : `Buy • ${weapon.cost}c`;
    }
  });
}

function toggleShop() {
  state.shopOpen = !state.shopOpen;
  shopPanel.classList.toggle('hidden', !state.shopOpen);
  if (state.shopOpen) {
    document.exitPointerLock?.();
    keyState.clear();
  }
  updateShopButtons();
}

function updateHUD() {
  hudHealth.textContent = Math.max(0, Math.floor(state.health));
  hudCoins.textContent = state.coins;
  hudWeapon.textContent = state.weapons[state.currentWeapon]?.name || state.currentWeapon;
}

function notify(message) {
  const el = document.createElement('div');
  el.className = 'notification';
  el.textContent = message;
  notificationsEl.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 2000);
}
