// Game state
let scene, camera, renderer;
let socket;
let playerMeshes = {};
let zombieMeshes = {};
let myPlayerId = null;
let myPlayer = null;
let keys = {};
let mouse = { x: 0, y: 0 };
let raycaster = new THREE.Raycaster();
let gameStarted = false;
let shopOpen = false;
let weapons = {};
let lastShootTime = 0;
let groundMesh;

// Movement
const MOVE_SPEED = 10;
const CAMERA_DISTANCE = 15;
const CAMERA_HEIGHT = 8;

// Initialize Three.js scene
function initScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb); // Sky blue
    scene.fog = new THREE.Fog(0x87ceeb, 50, 200);
    
    // Camera (third-person)
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, CAMERA_HEIGHT, CAMERA_DISTANCE);
    camera.lookAt(0, 0, 0);
    
    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.getElementById('game-container').appendChild(renderer.domElement);
    
    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(50, 100, 50);
    directionalLight.castShadow = true;
    directionalLight.shadow.camera.left = -100;
    directionalLight.shadow.camera.right = 100;
    directionalLight.shadow.camera.top = 100;
    directionalLight.shadow.camera.bottom = -100;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    scene.add(directionalLight);
    
    // Ground
    const groundGeometry = new THREE.PlaneGeometry(300, 300);
    const groundMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x228b22,
        roughness: 0.8
    });
    groundMesh = new THREE.Mesh(groundGeometry, groundMaterial);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);
    
    // Add some obstacles (buildings/walls)
    createObstacles();
    
    // Window resize handler
    window.addEventListener('resize', onWindowResize);
}

// Create obstacles/buildings
function createObstacles() {
    const obstacles = [
        { x: 30, z: 30, w: 10, h: 15, d: 10 },
        { x: -30, z: 30, w: 10, h: 12, d: 10 },
        { x: 30, z: -30, w: 15, h: 10, d: 8 },
        { x: -30, z: -30, w: 8, h: 20, d: 8 },
        { x: 0, z: 50, w: 20, h: 8, d: 5 },
        { x: 50, z: 0, w: 5, h: 10, d: 20 },
        { x: -50, z: 0, w: 5, h: 10, d: 20 },
    ];
    
    obstacles.forEach(obs => {
        const geometry = new THREE.BoxGeometry(obs.w, obs.h, obs.d);
        const material = new THREE.MeshStandardMaterial({ 
            color: 0x808080,
            roughness: 0.7
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(obs.x, obs.h / 2, obs.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);
    });
}

// Create player mesh
function createPlayerMesh(player) {
    const group = new THREE.Group();
    
    // Body
    const bodyGeometry = new THREE.BoxGeometry(1, 2, 1);
    const bodyMaterial = new THREE.MeshStandardMaterial({ 
        color: player.id === myPlayerId ? 0x0000ff : 0xff0000 
    });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 1;
    body.castShadow = true;
    group.add(body);
    
    // Head
    const headGeometry = new THREE.SphereGeometry(0.5);
    const headMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xffdbac 
    });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.y = 2.5;
    head.castShadow = true;
    group.add(head);
    
    // Weapon indicator
    const weaponGeometry = new THREE.BoxGeometry(0.2, 0.2, 1);
    const weaponMaterial = new THREE.MeshStandardMaterial({ color: 0x333333 });
    const weapon = new THREE.Mesh(weaponGeometry, weaponMaterial);
    weapon.position.set(0.5, 1.5, 0.5);
    weapon.rotation.y = Math.PI / 4;
    group.add(weapon);
    
    group.position.set(player.x, player.y, player.z);
    scene.add(group);
    
    return group;
}

// Create zombie mesh
function createZombieMesh(zombie) {
    const group = new THREE.Group();
    
    // Body
    const bodyGeometry = new THREE.BoxGeometry(0.8, 1.8, 0.8);
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 0.9;
    body.castShadow = true;
    group.add(body);
    
    // Head
    const headGeometry = new THREE.BoxGeometry(0.6, 0.6, 0.6);
    const headMaterial = new THREE.MeshStandardMaterial({ color: 0x90ee90 });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.y = 2;
    head.castShadow = true;
    group.add(head);
    
    // Health bar background
    const healthBarBg = createHealthBar(0x333333, 1.2);
    healthBarBg.position.y = 2.8;
    group.add(healthBarBg);
    
    // Health bar fill
    const healthBarFill = createHealthBar(0xff0000, 1.2);
    healthBarFill.position.y = 2.81;
    healthBarFill.scale.x = zombie.health / zombie.maxHealth;
    group.add(healthBarFill);
    
    group.userData = { healthBarFill: healthBarFill };
    group.position.set(zombie.x, zombie.y, zombie.z);
    
    if (zombie.alive) {
        scene.add(group);
    }
    
    return group;
}

// Create health bar
function createHealthBar(color, width) {
    const geometry = new THREE.PlaneGeometry(width, 0.2);
    const material = new THREE.MeshBasicMaterial({ 
        color: color,
        side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geometry, material);
    return mesh;
}

// Initialize Socket.IO
function initSocket() {
    socket = io();
    
    socket.on('init', (data) => {
        console.log('Game initialized:', data);
        myPlayerId = data.playerId;
        weapons = data.weapons;
        
        // Create all players
        Object.values(data.players).forEach(player => {
            if (player.id === myPlayerId) {
                myPlayer = player;
            }
            playerMeshes[player.id] = createPlayerMesh(player);
        });
        
        // Create all zombies
        data.zombies.forEach(zombie => {
            zombieMeshes[zombie.id] = createZombieMesh(zombie);
        });
        
        updateHUD();
        createShopUI();
    });
    
    socket.on('playerJoined', (player) => {
        console.log('Player joined:', player.id);
        playerMeshes[player.id] = createPlayerMesh(player);
    });
    
    socket.on('playerLeft', (playerId) => {
        console.log('Player left:', playerId);
        if (playerMeshes[playerId]) {
            scene.remove(playerMeshes[playerId]);
            delete playerMeshes[playerId];
        }
    });
    
    socket.on('gameUpdate', (data) => {
        // Update players
        Object.values(data.players).forEach(player => {
            if (player.id === myPlayerId) {
                myPlayer = player;
                updateHUD();
            }
            
            if (playerMeshes[player.id]) {
                playerMeshes[player.id].position.set(player.x, player.y, player.z);
                playerMeshes[player.id].rotation.y = player.rotation;
            }
        });
        
        // Update zombies
        data.zombies.forEach(zombie => {
            if (zombieMeshes[zombie.id]) {
                if (zombie.alive && !zombieMeshes[zombie.id].parent) {
                    scene.add(zombieMeshes[zombie.id]);
                } else if (!zombie.alive && zombieMeshes[zombie.id].parent) {
                    scene.remove(zombieMeshes[zombie.id]);
                }
                
                zombieMeshes[zombie.id].position.set(zombie.x, zombie.y, zombie.z);
                
                // Update health bar
                if (zombieMeshes[zombie.id].userData.healthBarFill) {
                    zombieMeshes[zombie.id].userData.healthBarFill.scale.x = 
                        zombie.health / zombie.maxHealth;
                }
            }
        });
    });
    
    socket.on('zombieKilled', (data) => {
        if (data.playerId === myPlayerId) {
            myPlayer.coins = data.playerCoins;
            updateHUD();
        }
    });
    
    socket.on('zombieRespawn', (zombie) => {
        if (!zombieMeshes[zombie.id]) {
            zombieMeshes[zombie.id] = createZombieMesh(zombie);
        } else {
            scene.add(zombieMeshes[zombie.id]);
        }
    });
    
    socket.on('playerShot', (data) => {
        createBulletTracer(data.origin, data.direction);
    });
    
    socket.on('purchaseResult', (data) => {
        if (data.success) {
            myPlayer.weapon = data.weapon;
            myPlayer.coins = data.coins;
            updateHUD();
            createShopUI(); // Refresh shop
        }
    });
}

// Create bullet tracer effect
function createBulletTracer(origin, direction) {
    const points = [];
    points.push(new THREE.Vector3(origin.x, origin.y, origin.z));
    points.push(new THREE.Vector3(
        origin.x + direction.x * 50,
        origin.y + direction.y * 50,
        origin.z + direction.z * 50
    ));
    
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({ color: 0xffff00 });
    const line = new THREE.Line(geometry, material);
    scene.add(line);
    
    setTimeout(() => {
        scene.remove(line);
    }, 50);
}

// Update HUD
function updateHUD() {
    if (!myPlayer) return;
    
    const healthPercent = (myPlayer.health / myPlayer.maxHealth) * 100;
    document.getElementById('health-fill').style.width = healthPercent + '%';
    document.getElementById('health-text').textContent = 
        Math.round(myPlayer.health) + '/' + myPlayer.maxHealth;
    document.getElementById('coins').textContent = myPlayer.coins;
    
    const weaponName = weapons[myPlayer.weapon] ? weapons[myPlayer.weapon].name : 'Pistol';
    document.getElementById('current-weapon').textContent = weaponName;
    
    // Check for game over
    if (myPlayer.health <= 0) {
        document.getElementById('gameover').classList.remove('hidden');
    }
}

// Create shop UI
function createShopUI() {
    const weaponsList = document.getElementById('weapons-list');
    weaponsList.innerHTML = '';
    
    Object.keys(weapons).forEach(weaponKey => {
        const weapon = weapons[weaponKey];
        const owned = myPlayer && myPlayer.ownedWeapons && 
                      myPlayer.ownedWeapons.includes(weaponKey);
        const equipped = myPlayer && myPlayer.weapon === weaponKey;
        
        const weaponDiv = document.createElement('div');
        weaponDiv.className = 'weapon-item' + (owned ? ' owned' : '');
        
        weaponDiv.innerHTML = `
            <div class="weapon-info">
                <div class="weapon-name">${weapon.name}</div>
                <div class="weapon-stats">
                    <div>Damage: ${weapon.damage}</div>
                    <div>Fire Rate: ${1000 / weapon.fireRate} shots/sec</div>
                    <div>Range: ${weapon.range}</div>
                    <div>Cost: ${weapon.cost} coins</div>
                </div>
            </div>
            <div class="weapon-action">
                ${owned ? 
                    (equipped ? 
                        '<button class="btn btn-equip" disabled>Equipped</button>' :
                        '<button class="btn btn-equip" onclick="equipWeapon(\'' + weaponKey + '\')">Equip</button>'
                    ) :
                    '<button class="btn btn-buy" onclick="buyWeapon(\'' + weaponKey + '\')" ' +
                    (myPlayer && myPlayer.coins >= weapon.cost ? '' : 'disabled') + 
                    '>Buy</button>'
                }
            </div>
        `;
        
        weaponsList.appendChild(weaponDiv);
    });
}

// Buy weapon
function buyWeapon(weaponKey) {
    socket.emit('buyWeapon', weaponKey);
}

// Equip weapon
function equipWeapon(weaponKey) {
    socket.emit('switchWeapon', weaponKey);
    myPlayer.weapon = weaponKey;
    updateHUD();
    createShopUI();
}

// Handle player movement
function handleMovement(delta) {
    if (!myPlayer || !gameStarted || shopOpen) return;
    
    const moveSpeed = MOVE_SPEED * delta;
    let moved = false;
    
    if (keys['w'] || keys['W']) {
        myPlayer.x -= Math.sin(myPlayer.rotation) * moveSpeed;
        myPlayer.z -= Math.cos(myPlayer.rotation) * moveSpeed;
        moved = true;
    }
    if (keys['s'] || keys['S']) {
        myPlayer.x += Math.sin(myPlayer.rotation) * moveSpeed;
        myPlayer.z += Math.cos(myPlayer.rotation) * moveSpeed;
        moved = true;
    }
    if (keys['a'] || keys['A']) {
        myPlayer.x -= Math.cos(myPlayer.rotation) * moveSpeed;
        myPlayer.z += Math.sin(myPlayer.rotation) * moveSpeed;
        moved = true;
    }
    if (keys['d'] || keys['D']) {
        myPlayer.x += Math.cos(myPlayer.rotation) * moveSpeed;
        myPlayer.z -= Math.sin(myPlayer.rotation) * moveSpeed;
        moved = true;
    }
    
    if (moved) {
        socket.emit('playerMove', {
            x: myPlayer.x,
            y: myPlayer.y,
            z: myPlayer.z,
            rotation: myPlayer.rotation
        });
    }
}

// Update camera to follow player
function updateCamera() {
    if (!myPlayer) return;
    
    const offsetX = Math.sin(myPlayer.rotation) * CAMERA_DISTANCE;
    const offsetZ = Math.cos(myPlayer.rotation) * CAMERA_DISTANCE;
    
    camera.position.x = myPlayer.x + offsetX;
    camera.position.y = myPlayer.y + CAMERA_HEIGHT;
    camera.position.z = myPlayer.z + offsetZ;
    
    camera.lookAt(myPlayer.x, myPlayer.y + 1, myPlayer.z);
}

// Shoot weapon
function shoot() {
    if (!myPlayer || !gameStarted || shopOpen) return;
    
    const currentWeapon = weapons[myPlayer.weapon];
    const currentTime = Date.now();
    
    if (currentTime - lastShootTime < currentWeapon.fireRate) return;
    
    lastShootTime = currentTime;
    
    // Calculate shoot direction from camera
    const direction = new THREE.Vector3(0, 0, -1);
    direction.applyQuaternion(camera.quaternion);
    direction.normalize();
    
    const origin = {
        x: camera.position.x,
        y: camera.position.y,
        z: camera.position.z
    };
    
    socket.emit('shoot', {
        origin: origin,
        direction: {
            x: direction.x,
            y: direction.y,
            z: direction.z
        }
    });
}

// Window resize handler
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// Animation loop
let lastTime = Date.now();
function animate() {
    requestAnimationFrame(animate);
    
    const currentTime = Date.now();
    const delta = (currentTime - lastTime) / 1000;
    lastTime = currentTime;
    
    handleMovement(delta);
    updateCamera();
    
    // Make health bars face camera
    Object.values(zombieMeshes).forEach(zombie => {
        zombie.children.forEach(child => {
            if (child.geometry && child.geometry.type === 'PlaneGeometry') {
                child.lookAt(camera.position);
            }
        });
    });
    
    renderer.render(scene, camera);
}

// Event listeners
document.addEventListener('keydown', (e) => {
    keys[e.key] = true;
    
    // Toggle shop with B key
    if (e.key === 'b' || e.key === 'B') {
        shopOpen = !shopOpen;
        document.getElementById('shop').classList.toggle('hidden');
        document.getElementById('shop-coins').textContent = myPlayer ? myPlayer.coins : 0;
        if (!shopOpen) {
            createShopUI(); // Refresh when closing
        }
    }
});

document.addEventListener('keyup', (e) => {
    keys[e.key] = false;
});

document.addEventListener('mousemove', (e) => {
    if (!gameStarted || shopOpen) return;
    
    mouse.x = (e.movementX || 0) * 0.002;
    
    if (myPlayer) {
        myPlayer.rotation -= mouse.x;
    }
});

document.addEventListener('click', (e) => {
    if (!gameStarted) {
        // Start game
        gameStarted = true;
        document.getElementById('loading').style.display = 'none';
        
        // Request pointer lock
        document.body.requestPointerLock = document.body.requestPointerLock ||
                                           document.body.mozRequestPointerLock;
        document.body.requestPointerLock();
        
        return;
    }
    
    if (shopOpen) return;
    
    shoot();
});

// Close shop button
document.getElementById('close-shop').addEventListener('click', () => {
    shopOpen = false;
    document.getElementById('shop').classList.add('hidden');
});

// Respawn button
document.getElementById('respawn-btn').addEventListener('click', () => {
    location.reload();
});

// Initialize game
initScene();
initSocket();
animate();

console.log('Game initialized - ready to play!');
