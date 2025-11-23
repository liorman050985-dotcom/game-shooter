const express = require('express');
const app = express();
const http = require('http');
const server = http.createServer(app);
const { Server } = require('socket.io');
const io = new Server(server);

// Serve static files from public directory
app.use(express.static('public'));

const PORT = process.env.PORT || 3000;

// Game state
const players = {};
const zombies = [];
const ZOMBIE_COUNT = 10;
const ZOMBIE_RESPAWN_TIME = 5000; // 5 seconds
const UPDATE_RATE = 50; // 20 times per second (1000ms / 20 = 50ms)

// Weapon definitions
const WEAPONS = {
  pistol: { name: 'Pistol', damage: 20, fireRate: 500, range: 100, cost: 0 },
  rifle: { name: 'Rifle', damage: 30, fireRate: 200, range: 150, cost: 100 },
  shotgun: { name: 'Shotgun', damage: 50, fireRate: 800, range: 50, cost: 150 },
  sniper: { name: 'Sniper', damage: 100, fireRate: 1500, range: 300, cost: 200 }
};

// Initialize zombies
function initZombies() {
  for (let i = 0; i < ZOMBIE_COUNT; i++) {
    zombies.push({
      id: `zombie_${i}`,
      x: Math.random() * 200 - 100,
      y: 0,
      z: Math.random() * 200 - 100,
      health: 100,
      maxHealth: 100,
      speed: 2,
      damage: 10,
      alive: true,
      respawnTimer: null
    });
  }
}

initZombies();

// Zombie AI - moves towards nearest player
function updateZombies() {
  const playerList = Object.values(players);
  
  zombies.forEach(zombie => {
    if (!zombie.alive) return;
    
    // Find nearest player
    let nearestPlayer = null;
    let nearestDistance = Infinity;
    
    playerList.forEach(player => {
      const dx = player.x - zombie.x;
      const dz = player.z - zombie.z;
      const distance = Math.sqrt(dx * dx + dz * dz);
      
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestPlayer = player;
      }
    });
    
    if (nearestPlayer) {
      // Move towards player
      const dx = nearestPlayer.x - zombie.x;
      const dz = nearestPlayer.z - zombie.z;
      const distance = Math.sqrt(dx * dx + dz * dz);
      
      if (distance > 2) {
        // Move towards player
        zombie.x += (dx / distance) * zombie.speed * (UPDATE_RATE / 1000);
        zombie.z += (dz / distance) * zombie.speed * (UPDATE_RATE / 1000);
      } else {
        // Attack player
        nearestPlayer.health -= zombie.damage * (UPDATE_RATE / 1000);
        if (nearestPlayer.health < 0) nearestPlayer.health = 0;
      }
    }
  });
}

// Respawn zombie
function respawnZombie(zombie) {
  zombie.x = Math.random() * 200 - 100;
  zombie.y = 0;
  zombie.z = Math.random() * 200 - 100;
  zombie.health = zombie.maxHealth;
  zombie.alive = true;
}

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log('Player connected:', socket.id);
  
  // Initialize player
  players[socket.id] = {
    id: socket.id,
    username: `Player${Math.floor(Math.random() * 1000)}`,
    x: Math.random() * 40 - 20,
    y: 0,
    z: Math.random() * 40 - 20,
    rotation: 0,
    health: 100,
    maxHealth: 100,
    coins: 0,
    weapon: 'pistol',
    ownedWeapons: ['pistol']
  };
  
  // Send current game state to new player
  socket.emit('init', {
    playerId: socket.id,
    players: players,
    zombies: zombies,
    weapons: WEAPONS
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
    if (!players[socket.id]) return;
    
    const player = players[socket.id];
    const weapon = WEAPONS[player.weapon];
    
    // Check if bullet hit any zombie
    zombies.forEach(zombie => {
      if (!zombie.alive) return;
      
      const dx = zombie.x - data.origin.x;
      const dy = zombie.y - data.origin.y;
      const dz = zombie.z - data.origin.z;
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
      
      if (distance > weapon.range) return;
      
      // Calculate distance from ray to zombie
      const t = (dx * data.direction.x + dy * data.direction.y + dz * data.direction.z);
      
      if (t < 0) return; // Behind the ray
      
      const closestX = data.origin.x + data.direction.x * t;
      const closestY = data.origin.y + data.direction.y * t;
      const closestZ = data.origin.z + data.direction.z * t;
      
      const hitDx = zombie.x - closestX;
      const hitDy = zombie.y - closestY;
      const hitDz = zombie.z - closestZ;
      const hitDistance = Math.sqrt(hitDx * hitDx + hitDy * hitDy + hitDz * hitDz);
      
      // If ray passes close to zombie (within 2 units), it's a hit
      if (hitDistance < 2) {
        zombie.health -= weapon.damage;
        
        if (zombie.health <= 0) {
          zombie.health = 0;
          zombie.alive = false;
          player.coins += 10; // Reward player
          
          // Respawn zombie after delay
          setTimeout(() => {
            respawnZombie(zombie);
            io.emit('zombieRespawn', zombie);
          }, ZOMBIE_RESPAWN_TIME);
          
          io.emit('zombieKilled', {
            zombieId: zombie.id,
            playerId: socket.id,
            playerCoins: player.coins
          });
        } else {
          io.emit('zombieHit', {
            zombieId: zombie.id,
            health: zombie.health
          });
        }
      }
    });
    
    // Broadcast shot to all clients for visual effect
    io.emit('playerShot', {
      playerId: socket.id,
      origin: data.origin,
      direction: data.direction
    });
  });
  
  // Handle weapon purchase
  socket.on('buyWeapon', (weaponKey) => {
    const player = players[socket.id];
    if (!player) return;
    
    const weapon = WEAPONS[weaponKey];
    if (!weapon) return;
    
    // Check if player already owns weapon
    if (player.ownedWeapons.includes(weaponKey)) {
      socket.emit('purchaseResult', { success: false, message: 'Already owned' });
      return;
    }
    
    // Check if player has enough coins
    if (player.coins < weapon.cost) {
      socket.emit('purchaseResult', { success: false, message: 'Not enough coins' });
      return;
    }
    
    // Purchase weapon
    player.coins -= weapon.cost;
    player.ownedWeapons.push(weaponKey);
    player.weapon = weaponKey;
    
    socket.emit('purchaseResult', {
      success: true,
      weapon: weaponKey,
      coins: player.coins
    });
    
    io.emit('playerWeaponChanged', {
      playerId: socket.id,
      weapon: weaponKey
    });
  });
  
  // Handle weapon switch
  socket.on('switchWeapon', (weaponKey) => {
    const player = players[socket.id];
    if (!player) return;
    
    if (player.ownedWeapons.includes(weaponKey)) {
      player.weapon = weaponKey;
      io.emit('playerWeaponChanged', {
        playerId: socket.id,
        weapon: weaponKey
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

// Game loop - send updates to all clients
setInterval(() => {
  updateZombies();
  
  io.emit('gameUpdate', {
    players: players,
    zombies: zombies
  });
}, UPDATE_RATE);

// Start server
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Game server ready - navigate to http://localhost:${PORT}`);
});
