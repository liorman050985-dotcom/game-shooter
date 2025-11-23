# 🎮 DEPLOYMENT GUIDE - 3D Zombie Shooter

## ✅ Quick Start (Local)

```bash
npm install
npm start
```

Then open: **http://localhost:3000**

---

## 🚀 Deploy to Render.com (Zero Code Changes Required!)

### Prerequisites
- Git repository (GitHub, GitLab, or Bitbucket)
- Free Render.com account

### Step-by-Step Deployment

#### 1. Push to Git Repository
```bash
git init
git add .
git commit -m "Initial commit: 3D Zombie Shooter"
git remote add origin YOUR_REPO_URL
git push -u origin main
```

#### 2. Deploy on Render.com

1. Go to https://render.com and sign in
2. Click **"New +"** → **"Web Service"**
3. Connect your repository
4. Configure:
   - **Name**: `zombie-shooter` (or your choice)
   - **Environment**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: Free tier works fine!

5. Click **"Create Web Service"**

#### 3. Wait for Deployment
- Render will automatically:
  - Clone your repository
  - Run `npm install`
  - Start the server with `npm start`
  - Assign a public URL

#### 4. Play!
Your game will be live at:
```
https://your-service-name.onrender.com
```

---

## 🔧 Why It Works on Both Local & Render

The code uses dynamic port binding:

```javascript
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log("Server running"));
```

- **Locally**: Uses port 3000
- **Render**: Uses `process.env.PORT` (assigned by Render)

All Socket.IO connections use **relative paths**, so no hardcoded URLs!

---

## 🎯 Verifying Deployment

After deployment, test:

1. ✅ Page loads (you see "3D Zombie Shooter")
2. ✅ Click to start game
3. ✅ 3D scene renders
4. ✅ WASD movement works
5. ✅ Shooting works (click mouse)
6. ✅ Zombies appear and move
7. ✅ Shop opens with 'B' key
8. ✅ Multiple players can connect

---

## 📊 Game Stats

- **Players**: Unlimited (scales with server)
- **Zombies**: 10 simultaneous
- **Weapons**: 4 types
- **Update Rate**: 20 updates/second
- **Respawn Time**: 5 seconds for zombies

---

## 🐛 Troubleshooting

### "Cannot connect to server"
- Check browser console for errors
- Ensure WebSocket connections are allowed
- Verify Render service is running

### "Page loads but no 3D scene"
- Check if WebGL is supported in your browser
- Try Chrome/Firefox for best compatibility

### "Multiplayer not working"
- Ensure Socket.IO connections work through your firewall
- Check Render logs for connection errors

---

## 🎨 Customization Ideas

Want to modify the game? Here's what you can easily change:

### In `server.js`:
- **Line 10**: Change `ZOMBIE_COUNT` (default: 10)
- **Line 11**: Change `ZOMBIE_RESPAWN_TIME` (default: 5000ms)
- **Line 14-19**: Modify weapon stats

### In `public/game.js`:
- **Line 16**: Change `MOVE_SPEED` (default: 10)
- **Line 17**: Change `CAMERA_DISTANCE` (default: 15)
- **Line 22**: Change sky color (default: 0x87ceeb)

---

## 📁 Project Structure

```
/workspace/
├── server.js              # Game server (280 lines)
├── package.json           # Dependencies
├── README.md             # Documentation
├── DEPLOYMENT.md         # This file
└── public/               # Client files
    ├── index.html        # HTML structure (79 lines)
    ├── style.css         # UI styling (386 lines)
    └── game.js           # Game logic (563 lines)
```

**Total Code**: ~1,308 lines of fully functional game code!

---

## 🌐 Production Checklist

Before going live:

- [ ] Test with multiple players (open in multiple browsers)
- [ ] Verify zombie AI works correctly
- [ ] Test all weapons in shop
- [ ] Check mobile responsiveness (optional)
- [ ] Monitor Render logs for errors
- [ ] Set up custom domain (optional, in Render settings)

---

## 💡 Performance Tips

### For Render Free Tier:
- Expect ~15-30 players max
- Server may sleep after 15 min of inactivity
- First load after sleep takes ~30 seconds

### To Upgrade Performance:
- Upgrade to Render paid tier ($7/month)
- Add Redis for session management
- Enable CDN for static assets
- Implement player limits

---

## 🎮 Enjoy Your Game!

You now have a fully functional 3D multiplayer zombie shooter that:
- ✅ Runs locally
- ✅ Deploys to Render.com instantly
- ✅ Works without code changes
- ✅ Supports real-time multiplayer
- ✅ Has zombies with AI
- ✅ Includes weapon shop system
- ✅ Features 3D graphics with Three.js

**Share the URL with friends and start playing!** 🧟‍♂️🔫

---

Need help? Check the server logs on Render dashboard or inspect browser console.
