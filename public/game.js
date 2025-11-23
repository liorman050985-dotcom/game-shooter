// Game state
let scene, camera, renderer;
let playerMesh, playerId;
let players = {};
let zombies = {};
let weapons = {};
let socket;

// Player state
let playerState = {
    x: 0,
    y: 1,
    z: 0,
    rotation: 0,
    health: 100,
    coins: 0,
    weapon: 'pistol'
};

// Controls
const keys = {};
let mouseX = 0, mouseY = 0;
let isPointerLocked = false;
let canShoot = true;

// Camera offset for third-person view
const cameraOffset = new THREE.Vector3(0, 5, 10);

// Initialize Three.js scene
function initScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87CEEB); // Sky blue
    
    // Camera (will be positioned behind player)
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    
    // Renderer
    renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gameCanvas'), antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    
    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(10, 20, 10);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    scene.add(directionalLight);
    
    // Ground
    const groundGeometry = new THREE.PlaneGeometry(100, 100);
    const groundMaterial = new THREE.MeshStandardMaterial({ color: 0x3a5f3a });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    
    // Create walls/obstacles
    createMap();
    
    // Create player mesh
    createPlayerMesh();
    
    // Add crosshair
    addCrosshair();
}

// Create map obstacles
function createMap() {
    const boxGeometry = new THREE.BoxGeometry(2, 4, 2);
    const boxMaterial = new THREE.MeshStandardMaterial({ color: 0x8b4513 });
    
    // Add some boxes as obstacles
    const positions = [
        [10, 0, 10],
        [-10, 0, 10],
        [10, 0, -10],
        [-10, 0, -10],
        [0, 0, 15],
        [15, 0, 0],
        [-15, 0, 0],
        [0, 0, -15]
    ];
    
    positions.forEach(pos => {
        const box = new THREE.BoxGeometry(3, 4, 3);
        const mesh = new THREE.Mesh(box, boxMaterial);
        mesh.position.set(pos[0], pos[1] + 2, pos[2]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);
    });
}

// Create player mesh
function createPlayerMesh() {
    const group = new THREE.Group();
    
    // Body
    const bodyGeometry = new THREE.CylinderGeometry(0.5, 0.5, 1.5, 8);
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 0.75;
    body.castShadow = true;
    group.add(body);
    
    // Head
    const headGeometry = new THREE.SphereGeometry(0.4, 8, 8);
    const headMaterial = new THREE.MeshStandardMaterial({ color: 0x00cc00 });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.y = 1.7;
    head.castShadow = true;
    group.add(head);
    
    playerMesh = group;
    playerMesh.castShadow = true;
    scene.add(playerMesh);
}

// Create zombie mesh
function createZombieMesh() {
    const group = new THREE.Group();
    
    // Body
    const bodyGeometry = new THREE.BoxGeometry(0.8, 1.2, 0.6);
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x4a4a4a });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 0.6;
    body.castShadow = true;
    group.add(body);
    
    // Head
    const headGeometry = new THREE.BoxGeometry(0.6, 0.6, 0.6);
    const headMaterial = new THREE.MeshStandardMaterial({ color: 0x2a2a2a });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.y = 1.5;
    head.castShadow = true;
    group.add(head);
    
    // Arms
    const armGeometry = new THREE.BoxGeometry(0.3, 1, 0.3);
    const armMaterial = new THREE.MeshStandardMaterial({ color: 0x3a3a3a });
    
    const leftArm = new THREE.Mesh(armGeometry, armMaterial);
    leftArm.position.set(-0.6, 0.5, 0);
    leftArm.castShadow = true;
    group.add(leftArm);
    
    const rightArm = new THREE.Mesh(armGeometry, armMaterial);
    rightArm.position.set(0.6, 0.5, 0);
    rightArm.castShadow = true;
    group.add(rightArm);
    
    // Legs
    const legGeometry = new THREE.BoxGeometry(0.3, 1, 0.3);
    const legMaterial = new THREE.MeshStandardMaterial({ color: 0x2a2a2a });
    
    const leftLeg = new THREE.Mesh(legGeometry, legMaterial);
    leftLeg.position.set(-0.3, -0.5, 0);
    leftLeg.castShadow = true;
    group.add(leftLeg);
    
    const rightLeg = new THREE.Mesh(legGeometry, legMaterial);
    rightLeg.position.set(0.3, -0.5, 0);
    rightLeg.castShadow = true;
    group.add(rightLeg);
    
    return group;
}

// Create other player mesh
function createOtherPlayerMesh() {
    const group = new THREE.Group();
    
    // Body
    const bodyGeometry = new THREE.CylinderGeometry(0.5, 0.5, 1.5, 8);
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x0000ff });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 0.75;
    body.castShadow = true;
    group.add(body);
    
    // Head
    const headGeometry = new THREE.SphereGeometry(0.4, 8, 8);
    const headMaterial = new THREE.MeshStandardMaterial({ color: 0x0000cc });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.y = 1.7;
    head.castShadow = true;
    group.add(head);
    
    group.castShadow = true;
    return group;
}

// Add crosshair
function addCrosshair() {
    const crosshair = document.createElement('div');
    crosshair.className = 'crosshair';
    document.body.appendChild(crosshair);
}

// Initialize Socket.IO connection
function initSocket() {
    socket = io();
    
    socket.on('connect', () => {
        console.log('Connected to server');
        document.getElementById('loading').classList.add('hidden');
    });
    
    socket.on('gameState', (data) => {
        playerId = data.myId;
        weapons = data.weapons;
        
        // Create other players
        for (const id in data.players) {
            if (id !== playerId) {
                addPlayer(id, data.players[id]);
            }
        }
        
        // Create zombies
        for (const id in data.zombies) {
            addZombie(id, data.zombies[id]);
        }
        
        // Update shop
        updateShop();
    });
    
    socket.on('playerJoined', (playerData) => {
        addPlayer(playerData.id, playerData);
    });
    
    socket.on('playerLeft', (id) => {
        removePlayer(id);
    });
    
    socket.on('playerUpdate', (data) => {
        if (players[data.id]) {
            if (data.weapon) players[data.id].weapon = data.weapon;
            if (data.coins !== undefined) players[data.id].coins = data.coins;
            if (data.username) players[data.id].username = data.username;
        }
    });
    
    socket.on('gameUpdate', (data) => {
        // Update other players
        for (const id in data.players) {
            if (id !== playerId && data.players[id]) {
                updatePlayer(id, data.players[id]);
            }
        }
        
        // Update zombies
        for (const id in data.zombies) {
            if (data.zombies[id]) {
                updateZombie(id, data.zombies[id]);
            }
        }
    });
    
    socket.on('zombieSpawn', (zombieData) => {
        addZombie(zombieData.id, zombieData);
    });
    
    socket.on('zombieKilled', (data) => {
        removeZombie(data.zombieId);
        if (data.coins !== undefined) {
            playerState.coins = data.coins;
            updateHUD();
        }
    });
    
    socket.on('zombieHit', (data) => {
        if (zombies[data.zombieId]) {
            zombies[data.zombieId].health = data.health;
        }
    });
    
    socket.on('shootEffect', (data) => {
        if (data.playerId !== playerId) {
            showShootEffect(data.origin, data.direction);
        }
    });
    
    socket.on('playerHit', (data) => {
        playerState.health = data.health;
        updateHUD();
    });
    
    socket.on('weaponPurchased', (data) => {
        playerState.weapon = data.weapon;
        playerState.coins = data.coins;
        updateHUD();
        updateShop();
    });
    
    socket.on('coinsUpdate', (data) => {
        playerState.coins = data.coins;
        updateHUD();
        updateShop();
    });
}

// Add player
function addPlayer(id, data) {
    if (players[id]) return;
    
    const mesh = createOtherPlayerMesh();
    mesh.position.set(data.x, data.y, data.z);
    mesh.rotation.y = data.rotation;
    scene.add(mesh);
    
    // Add name label
    const label = createNameLabel(data.username || `Player_${id.substring(0, 6)}`);
    mesh.add(label);
    
    players[id] = {
        mesh,
        x: data.x,
        y: data.y,
        z: data.z,
        rotation: data.rotation,
        health: data.health,
        coins: data.coins || 0,
        weapon: data.weapon || 'pistol',
        username: data.username
    };
}

// Remove player
function removePlayer(id) {
    if (players[id]) {
        scene.remove(players[id].mesh);
        delete players[id];
    }
}

// Update player
function updatePlayer(id, data) {
    if (!players[id]) {
        addPlayer(id, data);
        return;
    }
    
    players[id].x = data.x;
    players[id].y = data.y;
    players[id].z = data.z;
    players[id].rotation = data.rotation;
    players[id].health = data.health;
    
    players[id].mesh.position.set(data.x, data.y, data.z);
    players[id].mesh.rotation.y = data.rotation;
}

// Add zombie
function addZombie(id, data) {
    if (zombies[id]) return;
    
    const mesh = createZombieMesh();
    mesh.position.set(data.x, data.y, data.z);
    mesh.rotation.y = data.rotation || 0;
    scene.add(mesh);
    
    zombies[id] = {
        mesh,
        x: data.x,
        y: data.y,
        z: data.z,
        health: data.health,
        maxHealth: data.maxHealth || 50,
        rotation: data.rotation || 0
    };
}

// Remove zombie
function removeZombie(id) {
    if (zombies[id]) {
        scene.remove(zombies[id].mesh);
        delete zombies[id];
    }
}

// Update zombie
function updateZombie(id, data) {
    if (!zombies[id]) {
        addZombie(id, data);
        return;
    }
    
    zombies[id].x = data.x;
    zombies[id].y = data.y;
    zombies[id].z = data.z;
    zombies[id].rotation = data.rotation;
    zombies[id].health = data.health;
    
    zombies[id].mesh.position.set(data.x, data.y, data.z);
    zombies[id].mesh.rotation.y = data.rotation;
}

// Create name label
function createNameLabel(text) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    canvas.width = 256;
    canvas.height = 64;
    
    context.fillStyle = 'rgba(0, 0, 0, 0.7)';
    context.fillRect(0, 0, canvas.width, canvas.height);
    
    context.fillStyle = 'white';
    context.font = '24px Arial';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, canvas.width / 2, canvas.height / 2);
    
    const texture = new THREE.CanvasTexture(canvas);
    const spriteMaterial = new THREE.SpriteMaterial({ map: texture });
    const sprite = new THREE.Sprite(spriteMaterial);
    sprite.scale.set(2, 0.5, 1);
    sprite.position.y = 2.5;
    
    return sprite;
}

// Show shoot effect
function showShootEffect(origin, direction) {
    const geometry = new THREE.BufferGeometry();
    const material = new THREE.LineBasicMaterial({ color: 0xffff00 });
    const points = [
        new THREE.Vector3(origin.x, origin.y, origin.z),
        new THREE.Vector3(
            origin.x + direction.x * 10,
            origin.y + direction.y * 10,
            origin.z + direction.z * 10
        )
    ];
    geometry.setFromPoints(points);
    const line = new THREE.Line(geometry, material);
    scene.add(line);
    
    setTimeout(() => {
        scene.remove(line);
        geometry.dispose();
        material.dispose();
    }, 100);
}

// Controls
document.addEventListener('keydown', (e) => {
    keys[e.key.toLowerCase()] = true;
    
    if (e.key.toLowerCase() === 'b') {
        toggleShop();
    }
});

document.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
});

// Pointer lock for mouse controls
const canvas = document.getElementById('gameCanvas');
canvas.addEventListener('click', () => {
    canvas.requestPointerLock();
});

document.addEventListener('pointerlockchange', () => {
    isPointerLocked = document.pointerLockElement === canvas;
});

document.addEventListener('mousemove', (e) => {
    if (isPointerLocked) {
        const sensitivity = 0.002;
        playerState.rotation -= e.movementX * sensitivity;
        
        // Update camera rotation based on mouse Y
        mouseY -= e.movementY * sensitivity;
        mouseY = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, mouseY));
    }
});

// Shooting
canvas.addEventListener('click', () => {
    if (isPointerLocked && canShoot) {
        shoot();
    }
});

function shoot() {
    const weapon = weapons[playerState.weapon];
    if (!weapon) return;
    
    canShoot = false;
    
    // Calculate ray origin and direction
    const direction = new THREE.Vector3(
        Math.sin(playerState.rotation),
        0,
        Math.cos(playerState.rotation)
    );
    
    const origin = {
        x: playerState.x,
        y: playerState.y + 1.5,
        z: playerState.z
    };
    
    socket.emit('shoot', {
        origin,
        direction: {
            x: direction.x,
            y: direction.y,
            z: direction.z
        }
    });
    
    // Visual effect
    showShootEffect(origin, direction);
    
    setTimeout(() => {
        canShoot = true;
    }, weapon.fireRate);
}

// Update player movement
function updateMovement(deltaTime) {
    if (!playerId) return;
    
    const speed = 5.0; // units per second
    let moveX = 0;
    let moveZ = 0;
    
    if (keys['w']) moveZ -= speed * deltaTime;
    if (keys['s']) moveZ += speed * deltaTime;
    if (keys['a']) moveX -= speed * deltaTime;
    if (keys['d']) moveX += speed * deltaTime;
    
    if (moveX !== 0 || moveZ !== 0) {
        // Rotate movement vector based on player rotation
        const cos = Math.cos(playerState.rotation);
        const sin = Math.sin(playerState.rotation);
        
        const rotatedX = moveX * cos - moveZ * sin;
        const rotatedZ = moveX * sin + moveZ * cos;
        
        playerState.x += rotatedX;
        playerState.z += rotatedZ;
        
        // Keep player in bounds
        playerState.x = Math.max(-45, Math.min(45, playerState.x));
        playerState.z = Math.max(-45, Math.min(45, playerState.z));
        
        // Update mesh
        playerMesh.position.set(playerState.x, playerState.y, playerState.z);
        playerMesh.rotation.y = playerState.rotation;
        
        // Send update to server
        socket.emit('playerMove', {
            x: playerState.x,
            y: playerState.y,
            z: playerState.z,
            rotation: playerState.rotation
        });
    }
}

// Update camera (third-person)
function updateCamera() {
    const offset = new THREE.Vector3(
        Math.sin(playerState.rotation) * cameraOffset.z,
        cameraOffset.y,
        Math.cos(playerState.rotation) * cameraOffset.z
    );
    
    const targetPosition = new THREE.Vector3(
        playerState.x + offset.x,
        playerState.y + offset.y,
        playerState.z + offset.z
    );
    
    camera.position.lerp(targetPosition, 0.1);
    
    const lookAtPosition = new THREE.Vector3(
        playerState.x,
        playerState.y + 1,
        playerState.z
    );
    
    camera.lookAt(lookAtPosition);
}

// Shop functions
function toggleShop() {
    const shop = document.getElementById('shop');
    shop.classList.toggle('hidden');
    
    if (!shop.classList.contains('hidden')) {
        updateShop();
    }
}

function updateShop() {
    const shopItems = document.getElementById('shopItems');
    shopItems.innerHTML = '';
    
    document.getElementById('shopCoins').textContent = playerState.coins;
    
    for (const weaponKey in weapons) {
        const weapon = weapons[weaponKey];
        const item = document.createElement('div');
        item.className = 'shop-item';
        
        if (playerState.weapon === weaponKey) {
            item.classList.add('owned');
        }
        
        if (weapon.cost > playerState.coins && playerState.weapon !== weaponKey) {
            item.classList.add('disabled');
        }
        
        item.innerHTML = `
            <div class="shop-item-header">
                <span class="shop-item-name">${weapon.name}</span>
                <span class="shop-item-price">${weapon.cost} Coins</span>
            </div>
            <div class="shop-item-stats">
                <div class="shop-item-stat">
                    <span class="shop-item-stat-label">Damage</span>
                    <span class="shop-item-stat-value">${weapon.damage}</span>
                </div>
                <div class="shop-item-stat">
                    <span class="shop-item-stat-label">Fire Rate</span>
                    <span class="shop-item-stat-value">${weapon.fireRate}ms</span>
                </div>
                <div class="shop-item-stat">
                    <span class="shop-item-stat-label">Range</span>
                    <span class="shop-item-stat-value">${weapon.range}</span>
                </div>
            </div>
        `;
        
        if (playerState.weapon !== weaponKey && weapon.cost <= playerState.coins) {
            item.addEventListener('click', () => {
                buyWeapon(weaponKey);
            });
        }
        
        shopItems.appendChild(item);
    }
}

function buyWeapon(weaponKey) {
    socket.emit('buyWeapon', { weapon: weaponKey });
}

// Update HUD
function updateHUD() {
    document.getElementById('healthText').textContent = Math.max(0, Math.floor(playerState.health));
    const healthPercent = Math.max(0, Math.min(100, playerState.health));
    document.getElementById('healthFill').style.width = healthPercent + '%';
    
    document.getElementById('coinsText').textContent = playerState.coins;
    
    const weaponName = weapons[playerState.weapon]?.name || 'Unknown';
    document.getElementById('weaponText').textContent = weaponName;
}

// Handle window resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// Game loop
let lastTime = performance.now();

function animate() {
    requestAnimationFrame(animate);
    
    const currentTime = performance.now();
    const deltaTime = (currentTime - lastTime) / 1000;
    lastTime = currentTime;
    
    updateMovement(deltaTime);
    updateCamera();
    
    renderer.render(scene, camera);
}

// Initialize game
initScene();
initSocket();
animate();

// Initial HUD update
setInterval(() => {
    updateHUD();
}, 100);
