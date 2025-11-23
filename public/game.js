const socket = io();

// UI Elements
const healthEl = document.getElementById('health');
const coinsEl = document.getElementById('coins');
const weaponEl = document.getElementById('weapon');
const shopEl = document.getElementById('shop');
const blocker = document.getElementById('blocker');
const instructions = document.getElementById('instructions');

// Game State
let myId = null;
const players = {};
const zombies = {};
const bullets = [];
let isShopOpen = false;

// Three.js Setup
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87CEEB); // Sky blue
// Add fog
scene.fog = new THREE.Fog(0x87CEEB, 0, 750);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

// Lights
const ambientLight = new THREE.AmbientLight(0x404040, 0.5); // Soft white light
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
dirLight.position.set(50, 100, 50);
dirLight.castShadow = true;
dirLight.shadow.camera.left = -50;
dirLight.shadow.camera.right = 50;
dirLight.shadow.camera.top = 50;
dirLight.shadow.camera.bottom = -50;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
scene.add(dirLight);

// Ground
const groundGeo = new THREE.PlaneGeometry(200, 200);
const groundMat = new THREE.MeshStandardMaterial({ color: 0x228B22 });
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Walls (Simple boundaries)
function createWall(x, z, width, depth) {
    const geo = new THREE.BoxGeometry(width, 10, depth);
    const mat = new THREE.MeshStandardMaterial({ color: 0x555555 });
    const wall = new THREE.Mesh(geo, mat);
    wall.position.set(x, 5, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);
}
createWall(0, -100, 200, 2);
createWall(0, 100, 200, 2);
createWall(-100, 0, 2, 200);
createWall(100, 0, 2, 200);

// Random obstacles
for(let i=0; i<20; i++) {
    const w = Math.random() * 5 + 2;
    const d = Math.random() * 5 + 2;
    const h = Math.random() * 5 + 2;
    const x = (Math.random() * 180) - 90;
    const z = (Math.random() * 180) - 90;
    
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({ color: 0x8B4513 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, h/2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
}


// Player Control Variables
const moveState = {
    forward: false,
    backward: false,
    left: false,
    right: false
};
let pitch = 0;
let yaw = 0;
const playerHeight = 1.8;

// Controls
document.addEventListener('keydown', (e) => {
    if (isShopOpen && e.code !== 'KeyB') return;

    switch(e.code) {
        case 'KeyW': moveState.forward = true; break;
        case 'KeyS': moveState.backward = true; break;
        case 'KeyA': moveState.left = true; break;
        case 'KeyD': moveState.right = true; break;
        case 'KeyB': toggleShop(); break;
    }
});

document.addEventListener('keyup', (e) => {
    switch(e.code) {
        case 'KeyW': moveState.forward = false; break;
        case 'KeyS': moveState.backward = false; break;
        case 'KeyA': moveState.left = false; break;
        case 'KeyD': moveState.right = false; break;
    }
});

// Pointer Lock
instructions.addEventListener('click', () => {
    document.body.requestPointerLock();
});

document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === document.body) {
        blocker.style.display = 'none';
        isShopOpen = false;
        shopEl.style.display = 'none';
    } else {
        blocker.style.display = 'flex';
        instructions.style.display = '';
    }
});

document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === document.body) {
        yaw -= e.movementX * 0.002;
        pitch -= e.movementY * 0.002;
        pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, pitch));
    }
});

document.addEventListener('mousedown', () => {
    if (document.pointerLockElement === document.body && !isShopOpen) {
        shoot();
    }
});

// Shop Logic
function toggleShop() {
    if (document.pointerLockElement === document.body) {
        document.exitPointerLock();
        isShopOpen = true;
        shopEl.style.display = 'block';
    } else if (isShopOpen) {
        document.body.requestPointerLock();
        isShopOpen = false;
        shopEl.style.display = 'none';
    }
}

window.buyWeapon = (weaponName) => {
    socket.emit('buyWeapon', weaponName);
};

// Shooting
function shoot() {
    const myPlayer = players[myId];
    if (!myPlayer) return;

    socket.emit('shoot', {});

    // Visual Raycast
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    
    // Check intersection with zombies
    const zombieMeshes = Object.values(zombies).map(z => z.mesh);
    const intersects = raycaster.intersectObjects(zombieMeshes);

    if (intersects.length > 0) {
        const hitObject = intersects[0].object;
        const dist = intersects[0].distance;
        
        // Find zombie ID
        const hitZombieId = Object.keys(zombies).find(id => zombies[id].mesh === hitObject);
        if (hitZombieId) {
            // Send hit to server
            // We assume we deal weapon damage, but server validates
            // Just sending "I hit this zombie"
            // Simplified: send arbitrary damage based on current weapon client side for now?
            // No, server knows weapon. Just send zombie ID.
            // But wait, server needs to know how much damage if we had different body parts.
            // For now, simple.
            // Wait, prompt said "Shooting uses raycasting" and "Shop weapons: damage...".
            // I'll calculate damage client side or server side. Server side is safer.
            // But server needs to know I hit it.
            // I'll send { zombieId, damage: ... } to be flexible, but server should verify weapon.
            // I'll actually let server look up weapon stats.
            socket.emit('hitZombie', { zombieId: parseInt(hitZombieId), damage: 10 }); // Damage is placeholder, server overrides based on weapon
        }
    }
}

// Socket Events
socket.on('connect', () => {
    myId = socket.id;
});

socket.on('init', (data) => {
    // Clear existing
    // (Simplification: just reload if major desync, but here we just add)
    
    // Players
    for (const id in data.players) {
        if (id !== myId) createPlayer(data.players[id]);
    }
    // Zombies
    data.zombies.forEach(z => createZombie(z));
    
    // My stats
    const me = data.players[myId];
    if (me) updateHUD(me);
});

socket.on('playerJoined', (player) => {
    createPlayer(player);
});

socket.on('playerLeft', (id) => {
    if (players[id]) {
        scene.remove(players[id].mesh);
        delete players[id];
    }
});

socket.on('worldUpdate', (data) => {
    // Update zombies
    // Sync zombie list (add new, remove old, update pos)
    const serverZombieIds = new Set(data.zombies.map(z => z.id));
    
    // Remove dead
    for (const id in zombies) {
        if (!serverZombieIds.has(parseInt(id))) {
            scene.remove(zombies[id].mesh);
            delete zombies[id];
        }
    }

    // Update/Add
    data.zombies.forEach(z => {
        if (!zombies[z.id]) {
            createZombie(z);
        } else {
            zombies[z.id].mesh.position.lerp(new THREE.Vector3(z.x, z.y, z.z), 0.2);
        }
    });

    // Update other players
    for (const id in data.players) {
        if (id !== myId && players[id]) {
            const p = data.players[id];
            players[id].mesh.position.lerp(new THREE.Vector3(p.x, p.y, p.z), 0.2);
            players[id].mesh.rotation.y = p.rotation; // Simple lerp rotation?
        }
    }
});

socket.on('playerDamaged', (data) => {
    if (data.id === myId) {
        healthEl.innerText = Math.round(data.health);
        // Red flash?
        document.body.style.backgroundColor = 'red';
        setTimeout(() => document.body.style.backgroundColor = '', 100);
    }
});

socket.on('zombieDamaged', (data) => {
    // Visual feedback
});

socket.on('zombieDied', (data) => {
    if (data.killerId === myId) {
        coinsEl.innerText = data.newCoins;
    }
});

socket.on('purchaseSuccess', (data) => {
    coinsEl.innerText = data.coins;
    weaponEl.innerText = data.currentWeapon;
    alert('Bought ' + data.currentWeapon);
});

socket.on('playerShoot', (data) => {
    // Create visual bullet trail
    // Find player position
    let origin;
    if (data.playerId === myId) {
        // We know where we are
        // Actually we don't render our own model usually in 1st person, but this is 3rd person?
        // Prompt says: "Camera: third-person (behind player)"
        // Okay, so I need to implement 3rd person camera logic.
        // And render my own player model? Yes.
        origin = players[myId].mesh.position.clone();
        origin.y += 1; 
    } else if (players[data.playerId]) {
        origin = players[data.playerId].mesh.position.clone();
        origin.y += 1;
    }

    if (origin) {
        // Create a line for shot
        // We need direction. 
        // For simplicity, just a flash at player position
        const flash = new THREE.PointLight(0xffaa00, 1, 10);
        flash.position.copy(origin);
        scene.add(flash);
        setTimeout(() => scene.remove(flash), 50);
    }
});


// Helper Functions
function createPlayer(data) {
    if (players[data.id]) return;

    const geometry = new THREE.BoxGeometry(1, 2, 1);
    const material = new THREE.MeshStandardMaterial({ color: data.id === myId ? 0x00ff00 : 0xff0000 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(data.x, data.y, data.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    players[data.id] = {
        id: data.id,
        mesh: mesh
    };
    
    if (data.id === myId) {
        // We don't add my own mesh to scene? 
        // In 3rd person we should see ourselves.
        // Camera logic will follow this mesh.
    }
}

function createZombie(data) {
    if (zombies[data.id]) return;

    const geometry = new THREE.BoxGeometry(1, 2, 1);
    const material = new THREE.MeshStandardMaterial({ color: 0x006400 }); // Dark Green
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(data.x, data.y, data.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    zombies[data.id] = {
        id: data.id,
        mesh: mesh
    };
}

function updateHUD(player) {
    healthEl.innerText = player.health;
    coinsEl.innerText = player.coins;
    weaponEl.innerText = player.currentWeapon;
}


// Game Loop
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);
    
    const delta = clock.getDelta();

    // Local Movement Logic
    if (myId && players[myId]) {
        const myMesh = players[myId].mesh;
        
        // Rotation
        myMesh.rotation.y = yaw;
        
        // Camera Follow (Third Person)
        // Camera behind and above
        const dist = 10;
        const height = 5;
        const cx = myMesh.position.x - Math.sin(yaw) * dist;
        const cz = myMesh.position.z - Math.cos(yaw) * dist;
        camera.position.set(cx, myMesh.position.y + height, cz);
        camera.lookAt(myMesh.position);

        // Movement
        const speed = 10 * delta;
        const dx = Math.sin(yaw) * speed;
        const dz = Math.cos(yaw) * speed;

        if (moveState.forward) {
            myMesh.position.x += dx;
            myMesh.position.z += dz;
        }
        if (moveState.backward) {
            myMesh.position.x -= dx;
            myMesh.position.z -= dz;
        }
        if (moveState.right) {
            myMesh.position.x -= dz; // Perpendicular
            myMesh.position.z += dx;
        }
        if (moveState.left) {
            myMesh.position.x += dz;
            myMesh.position.z -= dx;
        }
        
        // Send update to server
        socket.emit('movement', {
            x: myMesh.position.x,
            y: myMesh.position.y,
            z: myMesh.position.z,
            rotation: yaw
        });
    }

    renderer.render(scene, camera);
}

animate();

// Window Resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});
