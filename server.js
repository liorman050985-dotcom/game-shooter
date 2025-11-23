const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;

// --- Game configuration ---
const MAP_HALF_SIZE = 80;
const PLAYER_MAX_HEALTH = 100;
const ZOMBIE_POOL_SIZE = 10;
const ZOMBIE_RESPAWN_DELAY = 5000;
const ZOMBIE_SPEED = 1.8; // units per second
const ZOMBIE_ATTACK_RANGE = 2.2;
const ZOMBIE_DAMAGE = 10;
const ZOMBIE_ATTACK_COOLDOWN = 1000; // ms
const ZOMBIE_HIT_RADIUS = 1.6;
const STATE_BROADCAST_RATE = 50; // ms (20 FPS)
const COINS_PER_KILL = 25;
const RESPAWN_PENALTY = 20;

const weapons = {
  pistol: { name: 'Pistol', damage: 15, fireRate: 3, range: 50, cost: 0 },
  rifle: { name: 'Rifle', damage: 10, fireRate: 8, range: 70, cost: 75 },
  shotgun: { name: 'Shotgun', damage: 40, fireRate: 1, range: 30, cost: 120 },
  sniper: { name: 'Sniper', damage: 70, fireRate: 0.6, range: 120, cost: 200 }
};

const players = {};
const zombies = {};
let zombieCounter = 0;

function randomPosition() {
  return {
    x: (Math.random() - 0.5) * 2 * MAP_HALF_SIZE,
    y: 1.5,
    z: (Math.random() - 0.5) * 2 * MAP_HALF_SIZE
  };
}

function createZombie() {
  const id = `z_${zombieCounter++}`;
  zombies[id] = {
    id,
    position: randomPosition(),
    health: 120,
    alive: true,
    lastAttack: 0
  };
  return zombies[id];
}

function respawnZombie(zombie) {
  zombie.position = randomPosition();
  zombie.health = 120;
  zombie.alive = true;
  zombie.lastAttack = 0;
}

function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function normalize(v) {
  const mag = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z) || 1;
  return { x: v.x / mag, y: v.y / mag, z: v.z / mag };
}

function clampPosition(pos) {
  return {
    x: Math.max(-MAP_HALF_SIZE, Math.min(MAP_HALF_SIZE, pos.x)),
    y: Math.max(0.5, Math.min(10, pos.y)),
    z: Math.max(-MAP_HALF_SIZE, Math.min(MAP_HALF_SIZE, pos.z))
  };
}

function applyDamageToZombie(zombie, damage, killer) {
  zombie.health -= damage;
  if (zombie.health <= 0) {
    zombie.alive = false;
    killer.coins += COINS_PER_KILL;
    setTimeout(() => respawnZombie(zombie), ZOMBIE_RESPAWN_DELAY);
  }
}

function respawnPlayer(player) {
  player.health = PLAYER_MAX_HEALTH;
  player.position = randomPosition();
  player.coins = Math.max(0, player.coins - RESPAWN_PENALTY);
}

function handleShot(player, data) {
  if (!player) return;
  const weapon = weapons[player.weapon];
  if (!weapon) return;

  const now = Date.now();
  const minInterval = 1000 / weapon.fireRate;
  player._lastShot = player._lastShot || 0;
  if (now - player._lastShot < minInterval) {
    return;
  }
  player._lastShot = now;

  const origin = data?.origin;
  const direction = data?.direction;
  if (!origin || !direction) {
    return;
  }

  const dir = normalize(direction);
  let targetZombie = null;
  let nearest = Infinity;

  Object.values(zombies).forEach((zombie) => {
    if (!zombie.alive) return;
    const toZombie = {
      x: zombie.position.x - origin.x,
      y: zombie.position.y - origin.y,
      z: zombie.position.z - origin.z
    };
    const proj = toZombie.x * dir.x + toZombie.y * dir.y + toZombie.z * dir.z;
    if (proj < 0 || proj > weapon.range) return;

    const closestPoint = {
      x: origin.x + dir.x * proj,
      y: origin.y + dir.y * proj,
      z: origin.z + dir.z * proj
    };
    const dist = distance(zombie.position, closestPoint);
    if (dist <= ZOMBIE_HIT_RADIUS && proj < nearest) {
      nearest = proj;
      targetZombie = zombie;
    }
  });

  if (targetZombie) {
    applyDamageToZombie(targetZombie, weapon.damage, player);
  }
}

function updateZombies(deltaMs) {
  const deltaSeconds = deltaMs / 1000;
  const playerList = Object.values(players);
  if (!playerList.length) return;

  Object.values(zombies).forEach((zombie) => {
    if (!zombie.alive) return;
    let nearestPlayer = null;
    let nearestDist = Infinity;

    playerList.forEach((player) => {
      const dist = distance(zombie.position, player.position);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestPlayer = player;
      }
    });

    if (!nearestPlayer) return;

    if (nearestDist > ZOMBIE_ATTACK_RANGE) {
      const dir = normalize({
        x: nearestPlayer.position.x - zombie.position.x,
        y: 0,
        z: nearestPlayer.position.z - zombie.position.z
      });
      const moveDistance = ZOMBIE_SPEED * deltaSeconds;
      zombie.position.x += dir.x * moveDistance;
      zombie.position.z += dir.z * moveDistance;
    }

    if (nearestDist <= ZOMBIE_ATTACK_RANGE) {
      const now = Date.now();
      if (now - zombie.lastAttack >= ZOMBIE_ATTACK_COOLDOWN) {
        nearestPlayer.health -= ZOMBIE_DAMAGE;
        zombie.lastAttack = now;
        if (nearestPlayer.health <= 0) {
          respawnPlayer(nearestPlayer);
        }
      }
    }
  });
}

function buildStatePayload() {
  return {
    players: Object.values(players).map((player) => ({
      id: player.id,
      username: player.username,
      position: player.position,
      rotation: player.rotation,
      health: player.health,
      coins: player.coins,
      weapon: player.weapon
    })),
    zombies: Object.values(zombies).map((zombie) => ({
      id: zombie.id,
      position: zombie.position,
      health: zombie.health,
      alive: zombie.alive
    })),
    weapons
  };
}

io.on('connection', (socket) => {
  let joined = false;
  console.log(`Socket connected: ${socket.id}`);

  socket.on('join', (username) => {
    if (joined) return;
    joined = true;
    const player = {
      id: socket.id,
      username: username?.trim() || 'Survivor',
      position: randomPosition(),
      rotation: { x: 0, y: 0, z: 0 },
      health: PLAYER_MAX_HEALTH,
      coins: 0,
      weapon: 'pistol'
    };
    players[socket.id] = player;
    socket.emit('init', {
      id: player.id,
      players: buildStatePayload().players,
      zombies: buildStatePayload().zombies,
      weapons
    });
  });

  socket.on('updatePlayer', (data) => {
    const player = players[socket.id];
    if (!player || !data) return;
    player.position = clampPosition(data.position || player.position);
    player.rotation = data.rotation || player.rotation;
  });

  socket.on('shoot', (data) => {
    const player = players[socket.id];
    if (!player) return;
    handleShot(player, data);
  });

  socket.on('purchaseWeapon', (weaponKey) => {
    const player = players[socket.id];
    if (!player) return;
    const weapon = weapons[weaponKey];
    if (!weapon || player.weapon === weaponKey) return;
    if (player.coins < weapon.cost) return;

    player.coins -= weapon.cost;
    player.weapon = weaponKey;
    socket.emit('weaponPurchased', { weapon: weaponKey, coins: player.coins });
  });

  socket.on('disconnect', () => {
    delete players[socket.id];
    console.log(`Socket disconnected: ${socket.id}`);
  });
});

let lastTick = Date.now();
setInterval(() => {
  const now = Date.now();
  const delta = now - lastTick;
  lastTick = now;
  updateZombies(delta);
  io.emit('state', buildStatePayload());
}, STATE_BROADCAST_RATE);

for (let i = 0; i < ZOMBIE_POOL_SIZE; i += 1) {
  createZombie();
}

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
