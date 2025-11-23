/* global io, THREE */

(() => {
  'use strict';

  const socket = io();
  const container = document.getElementById('game');
  const overlay = document.getElementById('overlay');
  const enterBtn = document.getElementById('enterBtn');
  const shopEl = document.getElementById('shop');
  const shopItemsEl = document.getElementById('shopItems');
  const messagesEl = document.getElementById('messages');
  const hud = {
    health: document.getElementById('healthValue'),
    coins: document.getElementById('coinValue'),
    weapon: document.getElementById('weaponValue')
  };

  // Ensure CSS transition classes are available
  shopEl.classList.remove('hidden');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050b15);
  scene.fog = new THREE.Fog(0x050b15, 60, 180);

  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 400);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
  renderer.setSize(window.innerWidth, window.innerHeight);
  container.appendChild(renderer.domElement);

  const ambient = new THREE.AmbientLight(0x7c8da5, 0.45);
  const directional = new THREE.DirectionalLight(0xffffff, 1.1);
  directional.position.set(60, 80, 40);
  directional.castShadow = false;
  scene.add(ambient, directional);

  buildMap();

  const clock = new THREE.Clock();
  const remotePlayers = new Map();
  const zombieEntities = new Map();
  const muzzleEffects = [];
  const keys = new Set();

  let localPlayerId = null;
  let localEntity = null;
  let isPointerLocked = false;
  let shopOpen = false;

  const weaponButtons = new Map();
  const aimDirection = new THREE.Vector3(0, 0, -1);
  const tmpVector = new THREE.Vector3();

  const localState = {
    position: new THREE.Vector3(),
    yaw: 0,
    pitch: 0,
    health: 100,
    coins: 0,
    weapon: 'pistol',
    ownedWeapons: new Set(['pistol']),
    lastShot: 0
  };

  let weaponDefinitions = {};
  let weaponCosts = {};
  let lastMoveSent = 0;

  function buildMap() {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({ color: 0x16262d, roughness: 0.8, metalness: 0.1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const grid = new THREE.GridHelper(200, 40, 0x18303e, 0x0d1a24);
    grid.position.y = 0.01;
    scene.add(grid);

    const obstacles = [
      [-20, 2, -15],
      [15, 1.5, -10],
      [0, 3, 20],
      [28, 1, 5],
      [-30, 2.5, 12]
    ];
    obstacles.forEach(([x, h, z]) => {
      const cube = new THREE.Mesh(
        new THREE.BoxGeometry(6, h * 2, 6),
        new THREE.MeshStandardMaterial({ color: 0x384854, metalness: 0.2 })
      );
      cube.position.set(x, h, z);
      cube.castShadow = false;
      cube.receiveShadow = true;
      scene.add(cube);
    });
  }

  function createPlayerMesh(color = 0xffffff) {
    const bodyMat = new THREE.MeshStandardMaterial({ color, metalness: 0.2, roughness: 0.7 });
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 1), bodyMat);
    body.position.y = 1.1;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), new THREE.MeshStandardMaterial({ color: 0xfafafa }));
    head.position.y = 2.2;
    group.add(body, head);
    return group;
  }

  function createZombieMesh() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x4caf50, emissive: 0x0c3b17, roughness: 0.6 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 1.2), mat);
    mesh.position.y = 1.1;
    return mesh;
  }

  function pushMessage(text) {
    const el = document.createElement('div');
    el.className = 'message';
    el.textContent = text;
    messagesEl.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      setTimeout(() => messagesEl.removeChild(el), 250);
    }, 4000);
  }

  function requestPointerLock() {
    if (shopOpen) return;
    renderer.domElement.requestPointerLock?.();
  }

  enterBtn.addEventListener('click', () => requestPointerLock());
  renderer.domElement.addEventListener('click', () => {
    if (!isPointerLocked && !shopOpen) {
      requestPointerLock();
    }
  });

  document.addEventListener('pointerlockchange', () => {
    isPointerLocked = document.pointerLockElement === renderer.domElement;
    overlay.classList.toggle('hidden', isPointerLocked);
    if (!isPointerLocked) {
      keys.clear();
    }
  });

  renderer.domElement.addEventListener('mousemove', (event) => {
    if (!isPointerLocked || shopOpen) return;
    const sensitivity = 0.0025;
    localState.yaw -= event.movementX * sensitivity;
    localState.pitch -= event.movementY * sensitivity;
    const MAX_PITCH = Math.PI / 3;
    const MIN_PITCH = -Math.PI / 4;
    localState.pitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, localState.pitch));
  });

  document.addEventListener('keydown', (event) => {
    if (event.code === 'KeyB' && !event.repeat) {
      toggleShop();
      return;
    }
    if (shopOpen) return;
    keys.add(event.code);
  });

  document.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });

  window.addEventListener('blur', () => keys.clear());
  window.addEventListener('contextmenu', (e) => e.preventDefault());

  renderer.domElement.addEventListener('mousedown', (event) => {
    if (event.button === 0 && isPointerLocked && !shopOpen) {
      shoot();
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  function toggleShop(force) {
    const nextState = typeof force === 'boolean' ? force : !shopOpen;
    if (nextState === shopOpen) return;
    shopOpen = nextState;
    shopEl.classList.toggle('visible', shopOpen);

    if (shopOpen) {
      document.exitPointerLock?.();
    } else {
      requestPointerLock();
    }
    updateShopButtons();
  }

  function spawnLocalPlayer(data) {
    localEntity = {
      mesh: createPlayerMesh(0x2f9bff)
    };
    scene.add(localEntity.mesh);
    localState.position.set(data.position.x, data.position.y, data.position.z);
    localEntity.mesh.position.copy(localState.position);
    localState.yaw = data.rotation?.y || 0;
    localState.health = data.health;
    localState.coins = data.coins;
    localState.weapon = data.currentWeapon;
    localState.ownedWeapons = new Set(data.ownedWeapons || ['pistol']);
    updateHUD();
  }

  function upsertRemotePlayer(data, immediate = false) {
    let remote = remotePlayers.get(data.id);
    if (!remote) {
      remote = {
        mesh: createPlayerMesh(0xf5f5f5),
        targetPosition: new THREE.Vector3(),
        username: data.username || 'Player'
      };
      remote.mesh.position.set(data.position.x, data.position.y, data.position.z);
      scene.add(remote.mesh);
      remotePlayers.set(data.id, remote);
    }
    remote.targetPosition.set(data.position.x, data.position.y, data.position.z);
    remote.mesh.visible = !data.isDead;
    remote.rotation = data.rotation?.y || 0;
    if (immediate) {
      remote.mesh.position.copy(remote.targetPosition);
    }
  }

  function removeRemotePlayer(id) {
    const remote = remotePlayers.get(id);
    if (!remote) return;
    scene.remove(remote.mesh);
    remotePlayers.delete(id);
  }

  function upsertZombie(data) {
    let entity = zombieEntities.get(data.id);
    if (!entity) {
      entity = {
        mesh: createZombieMesh(),
        targetPosition: new THREE.Vector3()
      };
      entity.mesh.position.set(data.position.x, data.position.y, data.position.z);
      scene.add(entity.mesh);
      zombieEntities.set(data.id, entity);
    }
    entity.targetPosition.set(data.position.x, data.position.y, data.position.z);
    entity.mesh.visible = data.alive;
    const healthRatio = Math.max(0.2, Math.min(1, data.health / 120));
    entity.mesh.material.color.setHSL(0.33 * healthRatio, 0.7, 0.4);
  }

  function syncZombies(list) {
    const seen = new Set();
    list.forEach((data) => {
      seen.add(data.id);
      upsertZombie(data);
    });
    for (const [id, entity] of zombieEntities.entries()) {
      if (!seen.has(id)) {
        scene.remove(entity.mesh);
        zombieEntities.delete(id);
      }
    }
  }

  function buildShop() {
    shopItemsEl.innerHTML = '';
    weaponButtons.clear();
    Object.entries(weaponDefinitions).forEach(([key, weapon]) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'shop-item';

      const info = document.createElement('div');
      const title = document.createElement('h3');
      title.textContent = weapon.name;
      const desc = document.createElement('p');
      desc.textContent = `Damage ${weapon.damage} · Fire ${weapon.fireRate}/s · Range ${weapon.range}`;
      info.appendChild(title);
      info.appendChild(desc);

      const button = document.createElement('button');
      button.addEventListener('click', () => handleShopCommand(key));
      wrapper.appendChild(info);
      wrapper.appendChild(button);
      shopItemsEl.appendChild(wrapper);
      weaponButtons.set(key, button);
    });
    updateShopButtons();
  }

  function handleShopCommand(weaponKey) {
    socket.emit('buyWeapon', weaponKey);
  }

  function updateShopButtons() {
    weaponButtons.forEach((button, weaponKey) => {
      const owned = localState.ownedWeapons.has(weaponKey);
      const cost = weaponCosts[weaponKey] ?? 0;
      if (owned) {
        button.textContent = weaponKey === localState.weapon ? 'Equipped' : 'Equip';
        button.disabled = weaponKey === localState.weapon;
      } else {
        button.textContent = `Buy (${cost}c)`;
        button.disabled = localState.coins < cost;
      }
    });
  }

  function updateHUD() {
    hud.health.textContent = Math.max(0, Math.round(localState.health));
    hud.coins.textContent = Math.floor(localState.coins);
    const weaponName = weaponDefinitions[localState.weapon]?.name || localState.weapon;
    hud.weapon.textContent = weaponName;
    updateShopButtons();
  }

  function sendMovement() {
    const now = performance.now();
    if (now - lastMoveSent < 50) return;
    lastMoveSent = now;
    socket.emit('playerMove', {
      position: { x: localState.position.x, y: localState.position.y, z: localState.position.z },
      rotation: { y: localState.yaw }
    });
  }

  function updateLocalPlayer(delta) {
    if (!localEntity) return;
    let moved = false;
    const moveSpeed = keys.has('ShiftLeft') ? 12 : 8;
    const forward = new THREE.Vector3(Math.sin(localState.yaw), 0, -Math.cos(localState.yaw));
    const right = new THREE.Vector3(Math.cos(localState.yaw), 0, Math.sin(localState.yaw));
    const moveDir = new THREE.Vector3();

    if (keys.has('KeyW')) moveDir.add(forward);
    if (keys.has('KeyS')) moveDir.sub(forward);
    if (keys.has('KeyD')) moveDir.add(right);
    if (keys.has('KeyA')) moveDir.sub(right);

    if (moveDir.lengthSq() > 0) {
      moveDir.normalize().multiplyScalar(moveSpeed * delta);
      localState.position.add(moveDir);
      moved = true;
    }

    const limit = 90;
    localState.position.x = Math.max(-limit, Math.min(limit, localState.position.x));
    localState.position.z = Math.max(-limit, Math.min(limit, localState.position.z));
    localState.position.y = 1.1;

    localEntity.mesh.position.copy(localState.position);
    localEntity.mesh.rotation.y = localState.yaw;

    if (moved) {
      sendMovement();
    }
  }

  function updateCamera() {
    if (!localEntity) return;
    aimDirection.set(
      Math.sin(localState.yaw) * Math.cos(localState.pitch),
      Math.sin(localState.pitch),
      -Math.cos(localState.yaw) * Math.cos(localState.pitch)
    ).normalize();

    const cameraOffset = aimDirection.clone().multiplyScalar(-6);
    cameraOffset.y += 3;
    const playerPos = localEntity.mesh.position;
    camera.position.copy(playerPos).add(cameraOffset);

    const lookTarget = tmpVector.copy(playerPos).add(new THREE.Vector3(0, 1.4, 0)).add(aimDirection.clone().multiplyScalar(6));
    camera.lookAt(lookTarget);
  }

  function updateRemoteEntities(delta) {
    remotePlayers.forEach((remote) => {
      remote.mesh.position.lerp(remote.targetPosition, Math.min(1, delta * 5));
      remote.mesh.rotation.y = remote.rotation || 0;
    });
  }

  function updateZombies(delta) {
    zombieEntities.forEach((entity) => {
      entity.mesh.position.lerp(entity.targetPosition, Math.min(1, delta * 3));
    });
  }

  function updateEffects(delta) {
    for (let i = muzzleEffects.length - 1; i >= 0; i -= 1) {
      const fx = muzzleEffects[i];
      fx.ttl -= delta;
      if (fx.ttl <= 0) {
        scene.remove(fx.mesh);
        muzzleEffects.splice(i, 1);
      } else {
        fx.mesh.material.opacity = Math.max(0, fx.ttl * 4);
      }
    }
  }

  function animate() {
    const delta = clock.getDelta();
    updateLocalPlayer(delta);
    updateRemoteEntities(delta);
    updateZombies(delta);
    updateCamera();
    updateEffects(delta);
    renderer.render(scene, camera);
  }

  renderer.setAnimationLoop(animate);

  function spawnMuzzleFlash(origin, direction) {
    const geom = new THREE.CylinderGeometry(0.03, 0.18, 0.8, 6, 1, true);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffc043, transparent: true });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.copy(origin);
    const quat = new THREE.Quaternion();
    quat.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
    mesh.quaternion.copy(quat);
    scene.add(mesh);
    muzzleEffects.push({ mesh, ttl: 0.1 });
  }

  function shoot() {
    if (!localEntity) return;
    const now = performance.now();
    const weapon = weaponDefinitions[localState.weapon];
    if (!weapon) return;
    const minInterval = 1000 / weapon.fireRate;
    if (now - localState.lastShot < minInterval) return;
    localState.lastShot = now;

    const muzzle = localEntity.mesh.position.clone();
    muzzle.y += 1.3;
    socket.emit('shoot', {
      origin: { x: muzzle.x, y: muzzle.y, z: muzzle.z },
      direction: { x: aimDirection.x, y: aimDirection.y, z: aimDirection.z }
    });
    spawnMuzzleFlash(muzzle, aimDirection);
  }

  function applyState(snapshot) {
    const seenPlayers = new Set();
    snapshot.players.forEach((player) => {
      seenPlayers.add(player.id);
      if (player.id === localPlayerId) {
        localState.health = player.health;
        localState.coins = player.coins;
        localState.weapon = player.currentWeapon;
        localState.ownedWeapons = new Set(player.ownedWeapons || ['pistol']);
        if (localEntity) {
          localEntity.mesh.visible = !player.isDead;
          if (player.isDead) {
            localEntity.mesh.position.set(player.position.x, player.position.y, player.position.z);
          }
        }
        updateHUD();
      } else {
        upsertRemotePlayer(player);
      }
    });

    for (const id of remotePlayers.keys()) {
      if (!seenPlayers.has(id)) {
        removeRemotePlayer(id);
      }
    }

    if (snapshot.zombies) {
      syncZombies(snapshot.zombies);
    }
  }

  // Socket events
  socket.on('connected', ({ id }) => {
    localPlayerId = id;
  });

  socket.on('init', (data) => {
    weaponDefinitions = data.weapons || {};
    weaponCosts = data.weaponCosts || {};
    const me = (data.players || []).find((p) => p.id === data.playerId);
    if (me) {
      spawnLocalPlayer(me);
    }
    (data.players || []).forEach((player) => {
      if (player.id !== data.playerId) {
        upsertRemotePlayer(player, true);
      }
    });
    syncZombies(data.zombies || []);
    buildShop();
    updateHUD();
  });

  socket.on('state', (snapshot) => applyState(snapshot));

  socket.on('playerConnected', (player) => {
    if (player.id === localPlayerId) return;
    pushMessage(`${player.username || 'Survivor'} joined the fight`);
    upsertRemotePlayer(player, true);
  });

  socket.on('playerDisconnected', ({ id }) => {
    removeRemotePlayer(id);
    pushMessage('A survivor has fallen back.');
  });

  socket.on('playerMoved', (payload) => {
    if (payload.id === localPlayerId) return;
    const remote = remotePlayers.get(payload.id);
    if (remote) {
      remote.targetPosition.set(payload.position.x, payload.position.y, payload.position.z);
      remote.rotation = payload.rotation?.y || 0;
    }
  });

  socket.on('playerShot', ({ playerId }) => {
    if (playerId === localPlayerId) return;
    const shooter = remotePlayers.get(playerId);
    if (!shooter) return;
    const start = shooter.mesh.position.clone();
    start.y += 1.3;
    const dir = new THREE.Vector3(Math.sin(shooter.rotation || 0), 0, -Math.cos(shooter.rotation || 0));
    spawnMuzzleFlash(start, dir);
  });

  socket.on('shopPurchase', (data) => {
    if (data.playerId === localPlayerId) {
      localState.coins = data.coins;
      localState.weapon = data.weapon;
      localState.ownedWeapons = new Set(data.ownedWeapons || Array.from(localState.ownedWeapons));
      updateHUD();
      const weaponName = weaponDefinitions[data.weapon]?.name || data.weapon;
      pushMessage(data.purchased ? `Purchased ${weaponName}` : `Equipped ${weaponName}`);
    } else {
      const weaponName = weaponDefinitions[data.weapon]?.name || data.weapon;
      pushMessage(`${weaponName} armed by ally`);
    }
  });

  socket.on('zombieKilled', ({ playerId, coins }) => {
    if (playerId === localPlayerId) {
      localState.coins = coins;
      updateHUD();
      pushMessage('Zombie eliminated + coins awarded');
    } else {
      pushMessage('An ally dropped a zombie');
    }
  });

  socket.on('zombieUpdate', (list) => syncZombies(list));

  socket.on('disconnect', () => {
    pushMessage('Connection lost. Attempting to reconnect...');
  });
})();
