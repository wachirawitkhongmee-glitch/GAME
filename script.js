/**
 * AI Gesture-Controlled Fitness Runner
 * Technlogy: MediaPipe Pose, Canvas API
 */

// --- Configuration ---
const CONFIG = {
    gravity: 0.6,
    jumpForce: -12,
    flyForce: -1.2,
    obstacleSpeedBase: 5,
    spawnInterval: 2000,
    repTarget: 10
};

// --- State ---
let state = {
    isPlaying: false,
    score: 0,
    startTime: 0,
    timeElapsed: 0,
    reps: 0,
    isArmRaised: false, // For debouncing reps
    canJump: true,
    speedMultiplier: 1,
    gameOver: false
};

// --- Elements ---
const videoElement = document.getElementById('input-video');
const cameraCanvas = document.getElementById('output-canvas');
const cameraCtx = cameraCanvas.getContext('2d');
const gameCanvas = document.getElementById('game-canvas');
const gameCtx = gameCanvas.getContext('2d');

const timeDisplay = document.getElementById('time-val');
const scoreDisplay = document.getElementById('score-val');
const repsDisplay = document.getElementById('reps-val');
const overlayPoseMsg = document.getElementById('pose-msg');
const startOverlay = document.getElementById('start-overlay');
const gameOverOverlay = document.getElementById('game-over');
const jumpSound = document.getElementById('jump-sound');

// --- Classes ---

class Player {
    constructor() {
        this.width = 50;
        this.height = 60;
        this.x = 100;
        this.y = gameCanvas.height - this.height - 40;
        this.vy = 0;
        this.maxVy = 15;
        this.rotation = 0;
    }

    update(control) {
        if (control === 2) {
            this.vy += CONFIG.flyForce;
        } else if (control === 1 && state.canJump) {
            this.vy = CONFIG.jumpForce;
            state.canJump = false;
            jumpSound.currentTime = 0;
            jumpSound.play().catch(() => { });
        }

        this.vy += CONFIG.gravity;
        if (this.vy > this.maxVy) this.vy = this.maxVy;
        this.y += this.vy;

        // Ground collision (offset for visual floor)
        const groundY = gameCanvas.height - 40;
        if (this.y > groundY - this.height) {
            this.y = groundY - this.height;
            this.vy = 0;
            state.canJump = true;
        }

        if (this.y < 0) {
            this.y = 0;
            this.vy = 0;
        }

        // Tilt based on velocity
        this.rotation = this.vy * 0.05;
    }

    draw() {
        gameCtx.save();
        gameCtx.translate(this.x + this.width / 2, this.y + this.height / 2);
        gameCtx.rotate(this.rotation);

        // Character shadow/glow
        gameCtx.shadowBlur = 15;
        gameCtx.shadowColor = 'rgba(255, 167, 38, 0.5)';

        // Fox Body (Simplified cartoon silhouette)
        gameCtx.fillStyle = '#ff9800'; // Fox Orange

        // Body
        this.drawRoundedRect(gameCtx, -this.width / 2, -this.height / 2, this.width, this.height, 15);

        // Ears
        gameCtx.fillStyle = '#e65100';
        gameCtx.beginPath();
        gameCtx.moveTo(-20, -30);
        gameCtx.lineTo(-10, -50);
        gameCtx.lineTo(0, -30);
        gameCtx.fill();

        gameCtx.beginPath();
        gameCtx.moveTo(0, -30);
        gameCtx.lineTo(10, -50);
        gameCtx.lineTo(20, -30);
        gameCtx.fill();

        // Tail (White tip)
        gameCtx.fillStyle = '#ff9800';
        gameCtx.beginPath();
        gameCtx.ellipse(-this.width / 2 - 5, 10, 20, 10, -0.5, 0, Math.PI * 2);
        gameCtx.fill();
        gameCtx.fillStyle = '#fff';
        gameCtx.beginPath();
        gameCtx.ellipse(-this.width / 2 - 15, 5, 8, 8, 0, 0, Math.PI * 2);
        gameCtx.fill();

        // Eyes
        gameCtx.fillStyle = '#000';
        gameCtx.beginPath();
        gameCtx.arc(10, -5, 4, 0, Math.PI * 2);
        gameCtx.fill();

        gameCtx.restore();

        // Ground shadow
        if (state.isPlaying) {
            const groundY = gameCanvas.height - 40;
            const dist = groundY - (this.y + this.height);
            const shadowOpacity = Math.max(0, 0.3 - (dist / 200));
            gameCtx.fillStyle = `rgba(0,0,0,${shadowOpacity})`;
            gameCtx.beginPath();
            gameCtx.ellipse(this.x + this.width / 2, groundY, 20 + (dist * 0.1), 5, 0, 0, Math.PI * 2);
            gameCtx.fill();
        }
    }

    drawRoundedRect(ctx, x, y, width, height, radius) {
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.lineTo(x + width - radius, y);
        ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
        ctx.lineTo(x + width, y + height - radius);
        ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
        ctx.lineTo(x + radius, y + height);
        ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.fill();
    }
}

class Obstacle {
    constructor() {
        this.types = ['TREE', 'ROCK', 'LOG'];
        this.type = this.types[Math.floor(Math.random() * this.types.length)];
        this.x = gameCanvas.width;
        this.shake = 0;

        switch (this.type) {
            case 'TREE':
                this.width = 60;
                this.height = 140;
                this.y = gameCanvas.height - this.height - 40;
                this.color = '#388e3c';
                break;
            case 'ROCK':
                this.width = 50;
                this.height = 40;
                this.y = gameCanvas.height - this.height - 40;
                this.color = '#78909c';
                break;
            case 'LOG':
                this.width = 80;
                this.height = 30;
                this.y = gameCanvas.height - this.height - 40;
                this.color = '#795548';
                break;
        }

        // Randomly place some on ceiling (hanging branches/stalactites)
        if (Math.random() > 0.7) {
            this.y = 20;
        }
    }

    update() {
        this.x -= CONFIG.obstacleSpeedBase * state.speedMultiplier;
        this.shake = Math.sin(Date.now() * 0.01) * 2;
    }

    draw() {
        gameCtx.save();
        gameCtx.translate(this.x, this.y);

        switch (this.type) {
            case 'TREE':
                // Trunk
                gameCtx.fillStyle = '#5d4037';
                gameCtx.fillRect(this.width / 2 - 10, this.height - 40, 20, 40);
                // Foliage
                gameCtx.fillStyle = this.color;
                gameCtx.beginPath();
                gameCtx.moveTo(this.width / 2, this.shake);
                gameCtx.lineTo(this.width, this.height - 30);
                gameCtx.lineTo(0, this.height - 30);
                gameCtx.fill();
                break;
            case 'ROCK':
                gameCtx.fillStyle = this.color;
                this.drawBlob(gameCtx, 0, 0, this.width, this.height);
                break;
            case 'LOG':
                gameCtx.fillStyle = this.color;
                gameCtx.fillRect(0, 0, this.width, this.height);
                gameCtx.fillStyle = '#5d4037';
                gameCtx.beginPath();
                gameCtx.arc(0, this.height / 2, this.height / 2, 0, Math.PI * 2);
                gameCtx.fill();
                break;
        }
        gameCtx.restore();
    }

    drawBlob(ctx, x, y, w, h) {
        ctx.beginPath();
        ctx.moveTo(x + w / 2, y);
        ctx.bezierCurveTo(x + w, y, x + w, y + h, x + w / 2, y + h);
        ctx.bezierCurveTo(x, y + h, x, y, x + w / 2, y);
        ctx.fill();
    }
}

class ParallaxLayer {
    constructor(color, speed, height, yOffset) {
        this.color = color;
        this.speed = speed;
        this.height = height;
        this.yOffset = yOffset;
        this.x = 0;
    }

    update() {
        this.x -= this.speed * state.speedMultiplier;
        if (this.x <= -gameCanvas.width) this.x = 0;
    }

    draw() {
        gameCtx.fillStyle = this.color;
        // Two rectangles for seamless scrolling
        gameCtx.fillRect(this.x, this.yOffset, gameCanvas.width + 1, this.height);
        gameCtx.fillRect(this.x + gameCanvas.width, this.yOffset, gameCanvas.width + 1, this.height);
    }
}

let player = new Player();
let obstacles = [];
let lastSpawnTime = 0;
let bgLayers = [];

function initBackground() {
    bgLayers = [
        new ParallaxLayer('rgba(255, 255, 255, 0.2)', 0.5, 100, 50), // Clouds
        new ParallaxLayer('rgba(45, 90, 39, 0.1)', 1, 150, gameCanvas.height - 200), // Far trees
        new ParallaxLayer('rgba(45, 90, 39, 0.2)', 2, 100, gameCanvas.height - 140)  // Mid trees
    ];
}

// --- Pose Selection Logic ---
// ... (detectGestures remains same)

function detectGestures(results) {
    if (!results.poseLandmarks) {
        overlayPoseMsg.textContent = "Body not detected...";
        return 0;
    }
    overlayPoseMsg.textContent = "AI Tracking Active ✓";

    const landmarks = results.poseLandmarks;
    const leftWrist = landmarks[15];
    const rightWrist = landmarks[16];
    const leftShoulder = landmarks[11];
    const rightShoulder = landmarks[12];

    const leftRaised = leftWrist.y < leftShoulder.y;
    const rightRaised = rightWrist.y < rightShoulder.y;

    const currentlyRaised = leftRaised || rightRaised;
    if (currentlyRaised && !state.isArmRaised) {
        state.reps++;
        state.isArmRaised = true;
        if (state.reps % CONFIG.repTarget === 0) {
            state.score += 50;
        }
        updateUI();
    } else if (!currentlyRaised) {
        state.isArmRaised = false;
    }

    if (leftRaised && rightRaised) return 2;
    if (leftRaised || rightRaised) return 1;
    return 0;
}

// --- Main Game Loop ---

function gameLoop(poseResults) {
    if (!state.isPlaying || state.gameOver) return;

    // 1. Clear & Draw Parallax BG
    gameCtx.clearRect(0, 0, gameCanvas.width, gameCanvas.height);
    bgLayers.forEach(layer => {
        layer.update();
        layer.draw();
    });

    // 2. Draw Floor
    const groundY = gameCanvas.height - 40;
    gameCtx.fillStyle = '#2d5a27'; // Dark green grass
    gameCtx.fillRect(0, groundY, gameCanvas.width, 40);
    gameCtx.fillStyle = '#1b3a16'; // Grass texture
    for (let x = 0; x < gameCanvas.width; x += 40) {
        gameCtx.beginPath();
        gameCtx.moveTo(x, groundY);
        gameCtx.lineTo(x + 20, groundY - 10);
        gameCtx.lineTo(x + 40, groundY);
        gameCtx.fill();
    }

    // 3. Process Pose & Update Player
    const control = detectGestures(poseResults);
    player.update(control);
    player.draw();

    // 4. Update Difficulty & Time
    state.timeElapsed = Math.floor((Date.now() - state.startTime) / 1000);
    state.speedMultiplier = 1 + (state.timeElapsed / 30);
    state.score += 0.1;
    updateUI();

    // 5. Handle Obstacles
    if (Date.now() - lastSpawnTime > CONFIG.spawnInterval / state.speedMultiplier) {
        obstacles.push(new Obstacle());
        lastSpawnTime = Date.now();
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
        const obs = obstacles[i];
        obs.update();
        obs.draw();

        if (checkCollision(player, obs)) {
            endGame();
        }

        if (obs.x + obs.width < 0) {
            obstacles.splice(i, 1);
            state.score += 10;
        }
    }
}

function checkCollision(p, o) {
    return (
        p.x < o.x + o.width &&
        p.x + p.width > o.x &&
        p.y < o.y + o.height &&
        p.y + p.height > o.y
    );
}

function updateUI() {
    const mins = Math.floor(state.timeElapsed / 60);
    const secs = state.timeElapsed % 60;
    timeDisplay.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    scoreDisplay.textContent = Math.floor(state.score);
    repsDisplay.textContent = `${state.reps % CONFIG.repTarget}/${CONFIG.repTarget}`;
}

// --- MediaPipe Setup ---

const pose = new Pose({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`,
});

pose.setOptions({
    modelComplexity: 1,
    smoothLandmarks: true,
    enableSegmentation: false,
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5
});

pose.onResults((results) => {
    // A. Draw Skeleton on Camera Canvas
    cameraCtx.save();
    cameraCtx.clearRect(0, 0, cameraCanvas.width, cameraCanvas.height);

    // Draw flipped video
    cameraCtx.scale(-1, 1);
    cameraCtx.translate(-cameraCanvas.width, 0);
    cameraCtx.drawImage(results.image, 0, 0, cameraCanvas.width, cameraCanvas.height);

    // Draw landmarks
    if (results.poseLandmarks) {
        drawConnectors(cameraCtx, results.poseLandmarks, POSE_CONNECTIONS,
            { color: '#00f2ff', lineWidth: 2 });
        drawLandmarks(cameraCtx, results.poseLandmarks,
            { color: '#ff00c3', lineWidth: 1, radius: 3 });
    }
    cameraCtx.restore();

    // B. Run Game Frame
    if (state.isPlaying) {
        gameLoop(results);
    }
});

const camera = new Camera(videoElement, {
    onFrame: async () => {
        await pose.send({ image: videoElement });
    },
    width: 640,
    height: 480
});

// --- Lifecycle Functions ---

function initGame() {
    // Reset State
    state = {
        isPlaying: true,
        score: 0,
        startTime: Date.now(),
        timeElapsed: 0,
        reps: 0,
        isArmRaised: false,
        canJump: true,
        speedMultiplier: 1,
        gameOver: false
    };
    obstacles = [];
    player = new Player();
    initBackground(); // Initialize forest background layers

    // Resize canvases to fit container
    const gameContainer = document.querySelector('.game-container');
    gameCanvas.width = gameContainer.clientWidth;
    gameCanvas.height = gameContainer.clientHeight;

    const camContainer = document.querySelector('.camera-container');
    cameraCanvas.width = camContainer.clientWidth;
    cameraCanvas.height = camContainer.clientHeight;

    startOverlay.classList.add('hidden');
    gameOverOverlay.classList.add('hidden');
}

function endGame() {
    state.gameOver = true;
    state.isPlaying = false;
    gameOverOverlay.classList.remove('hidden');
    document.getElementById('final-time').textContent = state.timeElapsed;
    document.getElementById('final-score').textContent = Math.floor(state.score);
}

// --- Event Listeners ---

document.getElementById('start-btn').addEventListener('click', () => {
    initGame();
});

document.getElementById('restart-btn').addEventListener('click', () => {
    initGame();
});

// Start camera on load
camera.start().then(() => {
    console.log("Camera started");
}).catch(err => {
    overlayPoseMsg.textContent = "Camera error: Please allow access";
    console.error(err);
});
