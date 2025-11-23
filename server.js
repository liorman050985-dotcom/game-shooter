const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

const TICK_RATE = 20;
const FRAME_TIME = 1000 / TICK_RATE;
const PLAYER_RESPAWN_TIME = 3000;
const ZOMBIE_RESPAWN_TIME = 5000;
const ZOMBIE_COUNT = 8;
const ZOMBIE_REWARD = 25;

const weaponDefinitions = {
  pistol: { name: 'Pistol', damage: 15, fireRate: 4, range: 40 },
  rifle: { name: 'Rifle', damage: 12, fireRate: 10, range: 55 },
  shotgun: { name: 'Shotgun', damage: 35, fireRate: 1.2, range: 25 },
  sniper: { name: 'Sniper', damage: 70, fireRate: 0.8, range: 90 }
};

const weaponCosts = {
  pistol: 0,
  rifle: 150,
  shotgun: 200,
  sniper: 350
};

const players = new Map();
const zombies = [];

function randomSpawn(range = 25) {
  return {
    x: (Math.random() - 0.5) * range * 2,
    y: 1.6,
    z: (Math.random() - 0.5) * range * 2
  };
}

function createPlayer(id) {
  const spawn = randomSpawn(10);
  return {
    id,
    username: `Survivor-${Math.floor(Math.random() * 9999)}`,
    position: spawn,
    rotation: { y: 0 },
    health: 100,
    coins: 0,
    currentWeapon: 'pistol',
    ownedWeapons: new Set(['pistol']),
    lastShotAt: 0,
    isDead: false,
    respawnAt: 0
  };
}

function createZombie(id) {
  return {
    id,
    position: randomSpawn(35),
    health: 120,
    alive: true,
    respawnAt: 0,
    speed: 3,
    attackRange: 1.8,
    damagePerSecond: 12
  };
}

function serializePlayer(player) {
  return {
    id: player.id,
    username: player.username,
    position: player.position,
    rotation: player.rotation,
    health: player.health,
    coins: player.coins,
    currentWeapon: player.currentWeapon,
    ownedWeapons: Array.from(player.ownedWeapons),
    isDead: player.isDead
  };
}

function serializePlayers() {
  return Array.from(players.values()).map(serializePlayer);
}

function serializeZombies() {
  return zombies.map((z) => ({
    id: z.id,
    position: z.position,
    health: z.health,
    alive: z.alive
  }));
}

function sanitizeVector(vec, fallback) {
  if (!vec || typeof vec !== 'object') return { ...fallback };
  const result = { ...fallback };
  for (const key of Object.keys(fallback)) {
    const value = Number(vec[key]);
    result[key] = Number.isFinite(value) ? value : fallback[key];
  }
  return result;
}

function normalizeVector(vec) {
  const length = Math.sqrt(vec.x * vec.x + vec.y * vec.y + vec.z * vec.z);
  if (length === 0) return { x: 0, y: 0, z: 0 };
  return { x: vec.x / length, y: vec.y / length, z: vec.z / length };
}

function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function respawnPlayer(player) {
  player.position = randomSpawn(10);
  player.health = 100;
  player.isDead = false;
  player.respawnAt = 0;
}

function respawnZombie(zombie) {
  zombie.position = randomSpawn(35);
  zombie.health = 120;
  zombie.alive = true;
  zombie.respawnAt = 0;
}

function findNearestPlayer(zombie) {
  let nearest = null;
  let nearestDist = Infinity;
  for (const player of players.values()) {
    if (player.isDead) continue;
    const dist = distance(zombie.position, player.position);
    if (dist < nearestDist) {
      nearest = player;
      nearestDist = dist;
    }
  }
  return nearest;
}

function awardKill(playerId, zombie) {
  const player = players.get(playerId);
  if (!player) return;
  player.coins += ZOMBIE_REWARD;
  io.emit('zombieKilled', { playerId: player.id, zombieId: zombie.id, coins: player.coins });
}

function intersectRaySphere(origin, direction, center, radius, maxDistance) {
  const oc = {
    x: origin.x - center.x,
    y: origin.y - center.y,
    z: origin.z - center.z
  };
  const b = 2 * (oc.x * direction.x + oc.y * direction.y + oc.z * direction.z);
  const c = oc.x * oc.x + oc.y * oc.y + oc.z * oc.z - radius * radius;
  const discriminant = b * b - 4 * c;
  if (discriminant < 0) return null;
  const t = (-b - Math.sqrt(discriminant)) / 2;
  if (t < 0 || t > maxDistance) return null;
  return t;
}

function handleShot(playerId, payload) {
  const player = players.get(playerId);
  if (!player || player.isDead) return;

  const weapon = weaponDefinitions[player.currentWeapon];
  if (!weapon) return;

  const now = Date.now();
  const minInterval = 1000 / weapon.fireRate;
  if (now - player.lastShotAt < minInterval) return;
  player.lastShotAt = now;

  const origin = sanitizeVector(payload?.origin, player.position);
  const direction = normalizeVector(sanitizeVector(payload?.direction, { x: 0, y: 0, z: -1 }));
  if (direction.x === 0 && direction.y === 0 && direction.z === 0) return;

  for (const zombie of zombies) {
    if (!zombie.alive) continue;
    const hitDistance = intersectRaySphere(origin, direction, zombie.position, 1.2, weapon.range);
    if (hitDistance === null) continue;
    zombie.health -= weapon.damage;
    if (zombie.health <= 0) {
      zombie.alive = false;
      zombie.respawnAt = now + ZOMBIE_RESPAWN_TIME;
      awardKill(playerId, zombie);
    }
    break;
  }

  io.emit('playerShot', { playerId, weapon: player.currentWeapon });
}

function handlePurchase(playerId, weaponKey) {
  const player = players.get(playerId);
  if (!player || !weaponDefinitions[weaponKey]) return;

  const alreadyOwned = player.ownedWeapons.has(weaponKey);
  if (!alreadyOwned) {
    const cost = weaponCosts[weaponKey] ?? Infinity;
    if (player.coins < cost) return;
    player.coins -= cost;
    player.ownedWeapons.add(weaponKey);
  }

  player.currentWeapon = weaponKey;

  io.emit('shopPurchase', {
    playerId,
    weapon: weaponKey,
    coins: player.coins,
    ownedWeapons: Array.from(player.ownedWeapons),
    purchased: !alreadyOwned
  });
}

function updateZombies(now, dt) {
  for (const zombie of zombies) {
    if (!zombie.alive) {
      if (now >= zombie.respawnAt) {
        respawnZombie(zombie);
      }
      continue;
    }

    const target = findNearestPlayer(zombie);
    if (!target) continue;

    const dir = {
      x: target.position.x - zombie.position.x,
      y: target.position.y - zombie.position.y,
      z: target.position.z - zombie.position.z
    };
    const dist = Math.sqrt(dir.x * dir.x + dir.y * dir.y + dir.z * dir.z) || 0.0001;
    const step = Math.min(dist, zombie.speed * dt);
    zombie.position.x += (dir.x / dist) * step;
    zombie.position.y += (dir.y / dist) * step;
    zombie.position.z += (dir.z / dist) * step;

    if (dist < zombie.attackRange) {
      const damage = zombie.damagePerSecond * dt;
      if (!target.isDead) {
        target.health = Math.max(0, target.health - damage);
        if (target.health <= 0) {
          target.isDead = true;
          target.respawnAt = now + PLAYER_RESPAWN_TIME;
        }
      }
    }
  }
}

function updatePlayers(now) {
  for (const player of players.values()) {
    if (player.isDead && now >= player.respawnAt) {
      respawnPlayer(player);
    }
  }
}

for (let i = 0; i < ZOMBIE_COUNT; i += 1) {
  zombies.push(createZombie(i));
}

io.on('connection', (socket) => {
  const player = createPlayer(socket.id);
  players.set(socket.id, player);

  socket.emit('connected', { id: socket.id });
  socket.emit('init', {
    playerId: socket.id,
    players: serializePlayers(),
    zombies: serializeZombies(),
    weapons: weaponDefinitions,
    weaponCosts,
    coins: player.coins
  });
  socket.broadcast.emit('playerConnected', serializePlayer(player));

  socket.on('playerMove', (data) => {
    const current = players.get(socket.id);
    if (!current) return;
    current.position = sanitizeVector(data?.position, current.position);
    current.rotation = sanitizeVector(data?.rotation, current.rotation);
    socket.broadcast.emit('playerMoved', {
      id: socket.id,
      position: current.position,
      rotation: current.rotation
    });
  });

  socket.on('shoot', (payload) => handleShot(socket.id, payload));
  socket.on('buyWeapon', (weaponKey) => handlePurchase(socket.id, weaponKey));

  socket.on('disconnect', () => {
    players.delete(socket.id);
    socket.broadcast.emit('playerDisconnected', { id: socket.id });
  });
});

let lastTick = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = (now - lastTick) / 1000;
  lastTick = now;

  updateZombies(now, dt);
  updatePlayers(now);

  const snapshot = {
    players: serializePlayers(),
    zombies: serializeZombies()
  };

  io.emit('state', snapshot);
  io.emit('zombieUpdate', snapshot.zombies);
}, FRAME_TIME);

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
