# 3D Multiplayer Zombie Shooter

A fully functional 3D online multiplayer shooter game with zombies, weapons, and an in-game shop system.

## Features

- **3D Graphics**: Built with Three.js for immersive WebGL rendering
- **Multiplayer**: Real-time multiplayer using Socket.IO
- **Zombies**: AI-controlled zombies that chase and attack players
- **Weapons System**: Multiple weapons with different stats (Pistol, Rifle, Shotgun, Sniper)
- **Shop System**: Buy weapons using coins earned from killing zombies
- **Third-Person Camera**: Smooth camera that follows the player
- **Real-time Combat**: Raycasting-based shooting system

## Controls

- **WASD** - Move your character
- **Mouse** - Aim and rotate
- **Left Click** - Shoot
- **B** - Open/Close shop

## Local Setup

1. Install dependencies:
```bash
npm install
```

2. Start the server:
```bash
npm start
```

3. Open your browser and go to:
```
http://localhost:3000
```

## Deploy to Render.com

This game is ready to deploy to Render.com without any code changes!

### Deployment Steps:

1. Push this code to a GitHub repository

2. Go to [Render.com](https://render.com) and sign in

3. Click "New +" and select "Web Service"

4. Connect your GitHub repository

5. Configure the service:
   - **Name**: Choose a name for your game
   - **Environment**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`

6. Click "Create Web Service"

7. Your game will be live at: `https://your-service-name.onrender.com`

## Game Features

### Multiplayer System
- Players sync in real-time through Socket.IO
- See other players move, shoot, and interact
- Player health, position, and rotation are synchronized

### Zombie AI
- Zombies spawn randomly around the map
- They find and chase the nearest player
- Deal damage when close to players
- Respawn 5 seconds after being killed
- Each kill rewards 10 coins

### Weapons

| Weapon  | Damage | Fire Rate | Range | Cost  |
|---------|--------|-----------|-------|-------|
| Pistol  | 20     | 2/sec     | 100   | Free  |
| Rifle   | 30     | 5/sec     | 150   | 100   |
| Shotgun | 50     | 1.25/sec  | 50    | 150   |
| Sniper  | 100    | 0.67/sec  | 300   | 200   |

### Map
- Large 300x300 ground plane
- Multiple obstacles and buildings for cover
- Dynamic lighting and shadows
- Fog for atmospheric depth

## Technical Stack

- **Backend**: Node.js + Express + Socket.IO
- **Frontend**: HTML5 + CSS3 + JavaScript
- **3D Engine**: Three.js (r128)
- **Real-time Communication**: Socket.IO
- **Deployment**: Works on any Node.js hosting (Render, Heroku, etc.)

## Architecture

### Server-side (`server.js`)
- Handles player connections and disconnections
- Manages game state (players, zombies)
- Processes shooting and hit detection
- Runs zombie AI (server-authoritative)
- Broadcasts game updates 20 times per second

### Client-side (`public/game.js`)
- Renders 3D scene with Three.js
- Handles player input (keyboard + mouse)
- Displays HUD (health, coins, weapon)
- Manages shop UI
- Syncs with server via Socket.IO events

## Port Configuration

The server automatically detects the port:
```javascript
const PORT = process.env.PORT || 3000;
```

This ensures it works both:
- **Locally**: Uses port 3000
- **On Render**: Uses the PORT environment variable

## Files Structure

```
/
├── server.js           # Node.js server with game logic
├── package.json        # Dependencies and scripts
├── README.md          # This file
└── public/            # Client files
    ├── index.html     # Main HTML structure
    ├── style.css      # UI styling
    └── game.js        # Three.js game logic
```

## Performance

- Server update rate: 20 updates/second
- Supports multiple concurrent players
- Efficient zombie AI with distance calculations
- Client-side rendering optimized with Three.js

## Browser Compatibility

- Chrome (recommended)
- Firefox
- Safari
- Edge
- Any modern browser with WebGL support

## Credits

Built as a complete 3D multiplayer game with modern web technologies.

---

Enjoy the game! 🎮🧟‍♂️
