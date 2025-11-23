const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Serve static files from public directory
app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;

// Game state
const players = {};
const zombies = {};
let zombieIdCounter = 0;

// Weapon definitions
const weapons = {
  pistol: { damage: 10, fireRate: 500, range: 50, cost: 0, name: 'Pistol' },
  rifle: { damage: 20, fireRate: 300, range: 80, cost: 100, name: 'Rifle' },
  shotgun: { damage: 40, fireRate: 800, range: 30, cost: 200, name: 'Shotgun' },
  sniper: { damage: 60, fireRate: 1200, range: 150, cost: 300, name: 'Sniper' }
};

// Spawn initial zombies
function spawnZombie() {
  const id = `zombie_${zombieIdCounter++}`;
  zombies[id] = {
    id,
    x: (Math.random() - 0.5) * 40,
    y: 0,
    z: (Math.random() - 0.5) * 40,
    health: 50,
    maxHealth: 50,
    target: null,
    lastDamage: 0
  };
  return id;
}

// Initialize zombies
for (let i = 0; i < 10; i++) {
  spawnZombie();
}

// Zombie AI - find nearest player
function findNearestPlayer(zombie) {
  let nearest = null;
  let minDist = Infinity;
  
  for (const playerId in players) {
    const player = players[playerId];
    const dx = player.x - zombie.x;
    const dy = player.y - zombie.y;
    const dz = player.z - zombie.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    
    if (dist < minDist) {
      minDist = dist;
      nearest = playerId;
    }
  }
  
  return nearest;
}

// Move zombie towards target
function updateZombie(zombie, deltaTime) {
  if (zombie.health <= 0) return;
  
  const targetId = findNearestPlayer(zombie);
  if (!targetId || !players[targetId]) {
    zombie.target = null;
    return;
  }
  
  const target = players[targetId];
  zombie.target = targetId;
  
  const dx = target.x - zombie.x;
  const dz = target.z - zombie.z;
  const dist = Math.sqrt(dx * dx + dz * dz);
  
  if (dist > 0.1) {
    const speed = 2.0; // units per second
    zombie.x += (dx / dist) * speed * deltaTime;
    zombie.z += (dz / dist) * speed * deltaTime;
    
    // Rotate zombie to face target
    zombie.rotation = Math.atan2(dx, dz);
  }
  
  // Damage player if close enough
  if (dist < 1.5) {
    const now = Date.now();
    if (now - zombie.lastDamage > 1000) { // Attack every second
      zombie.lastDamage = now;
      if (players[targetId]) {
        players[targetId].health -= 5;
        if (players[targetId].health <= 0) {
          players[targetId].health = 0;
        }
        io.to(targetId).emit('playerHit', { health: players[targetId].health });
      }
    }
  }
}

// Respawn zombie after delay
function respawnZombie(zombieId) {
  setTimeout(() => {
    if (!zombies[zombieId]) {
      const newId = spawnZombie();
      io.emit('zombieSpawn', zombies[newId]);
    }
  }, 5000);
}

// Calculate distance between two 3D points
function distance3D(x1, y1, z1, x2, y2, z2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dz = z2 - z1;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log('Player connected:', socket.id);
  
  // Initialize new player
  players[socket.id] = {
    id: socket.id,
    x: (Math.random() - 0.5) * 10,
    y: 1,
    z: (Math.random() - 0.5) * 10,
    rotation: 0,
    health: 100,
    maxHealth: 100,
    username: `Player_${socket.id.substring(0, 6)}`,
    weapon: 'pistol',
    coins: 0
  };
  
  // Send current game state to new player
  socket.emit('gameState', {
    players,
    zombies,
    weapons,
    myId: socket.id
  });
  
  // Notify others about new player
  socket.broadcast.emit('playerJoined', players[socket.id]);
  
  // Handle player movement
  socket.on('playerMove', (data) => {
    if (players[socket.id]) {
      players[socket.id].x = data.x;
      players[socket.id].y = data.y;
      players[socket.id].z = data.z;
      players[socket.id].rotation = data.rotation;
    }
  });
  
  // Handle shooting
  socket.on('shoot', (data) => {
    const player = players[socket.id];
    if (!player || player.health <= 0) return;
    
    const weapon = weapons[player.weapon];
    if (!weapon) return;
    
    // Check raycast against zombies
    const rayOrigin = { x: data.origin.x, y: data.origin.y, z: data.origin.z };
    const rayDirection = { x: data.direction.x, y: data.direction.y, z: data.direction.z };
    
    let hitZombie = null;
    let minDist = weapon.range;
    
    for (const zombieId in zombies) {
      const zombie = zombies[zombieId];
      if (zombie.health <= 0) continue;
      
      // Simple ray-sphere intersection
      const toZombie = {
        x: zombie.x - rayOrigin.x,
        y: zombie.y - rayOrigin.y,
        z: zombie.z - rayOrigin.z
      };
      
      const distToZombie = Math.sqrt(toZombie.x * toZombie.x + toZombie.y * toZombie.y + toZombie.z * toZombie.z);
      
      if (distToZombie > weapon.range) continue;
      
      // Project ray direction onto zombie vector
      const dot = toZombie.x * rayDirection.x + toZombie.y * rayDirection.y + toZombie.z * rayDirection.z;
      const closestDist = Math.sqrt(distToZombie * distToZombie - dot * dot);
      
      // If ray passes close enough to zombie center (within 1 unit)
      if (closestDist < 1.0 && distToZombie < minDist) {
        minDist = distToZombie;
        hitZombie = zombie;
      }
    }
    
    if (hitZombie) {
      hitZombie.health -= weapon.damage;
      
      if (hitZombie.health <= 0) {
        hitZombie.health = 0;
        // Give coins to player
        player.coins += 10;
        const zombieId = hitZombie.id;
        delete zombies[zombieId];
        io.emit('zombieKilled', { zombieId, coins: player.coins });
        socket.emit('coinsUpdate', { coins: player.coins });
        respawnZombie(zombieId);
      } else {
        io.emit('zombieHit', { zombieId: hitZombie.id, health: hitZombie.health });
      }
    }
    
    // Emit shoot event for visual effects
    io.emit('shootEffect', {
      playerId: socket.id,
      origin: rayOrigin,
      direction: rayDirection
    });
  });
  
  // Handle shop purchase
  socket.on('buyWeapon', (data) => {
    const player = players[socket.id];
    if (!player) return;
    
    const weapon = weapons[data.weapon];
    if (!weapon) return;
    
    if (player.coins >= weapon.cost) {
      player.coins -= weapon.cost;
      player.weapon = data.weapon;
      
      socket.emit('weaponPurchased', {
        weapon: data.weapon,
        coins: player.coins
      });
      
      io.emit('playerUpdate', {
        id: socket.id,
        weapon: data.weapon,
        coins: player.coins
      });
    } else {
      socket.emit('purchaseFailed', { reason: 'Not enough coins' });
    }
  });
  
  // Handle username change
  socket.on('setUsername', (data) => {
    if (players[socket.id]) {
      players[socket.id].username = data.username || players[socket.id].username;
      io.emit('playerUpdate', {
        id: socket.id,
        username: players[socket.id].username
      });
    }
  });
  
  // Handle disconnect
  socket.on('disconnect', () => {
    console.log('Player disconnected:', socket.id);
    delete players[socket.id];
    io.emit('playerLeft', socket.id);
  });
});

// Game loop - update zombies and broadcast state
let lastUpdate = Date.now();
setInterval(() => {
  const now = Date.now();
  const deltaTime = (now - lastUpdate) / 1000; // Convert to seconds
  lastUpdate = now;
  
  // Update all zombies
  for (const zombieId in zombies) {
    updateZombie(zombies[zombieId], deltaTime);
  }
  
  // Broadcast game state to all clients (20 times per second = 50ms interval)
  io.emit('gameUpdate', {
    players,
    zombies
  });
}, 50); // 50ms = 20 updates per second

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
