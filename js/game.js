// ========== 飞机大战游戏 (HTML5 Canvas) ==========

import { getCurrentUser, addGameHistory } from './storage.js';
import { deductGameTime, getGameTime, formatGameTime } from './points.js';
import { showToast } from './ui.js';

let canvas, ctx;
let gameRunning = false;
let animationId;
let difficulty = 'easy'; // easy | normal | hard
let score = 0;
let gameTimeLeft = 0;
let initialGameTime = 0;
let lastTime = 0;

// Player
let player = {
  x: 0, y: 0,
  width: 40, height: 48,
  speed: 5,
  invincible: false,
  invincibleTimer: 0
};

// Game objects
let bullets = [];
let enemies = [];
let particles = [];
let stars = [];

// Input state
const keys = {};
let touchX = null;
let touchY = null;

// Difficulty settings
const DIFFICULTY = {
  easy: { enemySpeed: 1.5, spawnRate: 60, bulletSpeed: 8 },
  normal: { enemySpeed: 2.5, spawnRate: 40, bulletSpeed: 10 },
  hard: { enemySpeed: 3.5, spawnRate: 25, bulletSpeed: 12 }
};

// Colors
const COLORS = {
  player: '#4ECDC4',
  playerEngine: '#FFE66D',
  bullet: '#FFE66D',
  enemy: ['#FF6B6B', '#FB923C', '#A78BFA', '#F97316'],
  particle: '#FFE66D',
  star: ['#FFFFFF', '#FFE66D', '#4ECDC4'],
  text: '#FFFFFF',
  hud: 'rgba(0,0,0,0.6)'
};

export function initGame(container) {
  canvas = document.getElementById('gameCanvas');
  if (!canvas) return;

  ctx = canvas.getContext('2d');

  // Set canvas size
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  // Input listeners (only active during game)
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);

  canvas.addEventListener('touchstart', handleTouch);
  canvas.addEventListener('touchmove', handleTouch);
  canvas.addEventListener('touchend', e => { touchX = null; touchY = null; keys[' '] = false; });

  // Generate stars
  for (let i = 0; i < 50; i++) {
    stars.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      size: Math.random() * 2 + 1,
      speed: Math.random() * 1 + 0.3,
      color: COLORS.star[Math.floor(Math.random() * COLORS.star.length)]
    });
  }
}

function resizeCanvas() {
  if (!canvas) return;
  const parent = canvas.parentElement;
  canvas.width = parent.clientWidth;
  canvas.height = Math.min(parent.clientWidth * 1.6, window.innerHeight - 200);
}

export function startGame(diff) {
  const user = getCurrentUser();
  if (!user || (user.gameTime || 0) <= 0) {
    showToast('没有游戏时间了，先去兑换吧', 'error');
    return false;
  }

  difficulty = diff;
  resizeCanvas();
  gameTimeLeft = getGameTime();
  initialGameTime = gameTimeLeft;
  score = 0;
  bullets = [];
  enemies = [];
  particles = [];
  gameRunning = true;

  // Cancel any existing game loop
  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }

  // Reset player
  player.x = canvas.width / 2 - player.width / 2;
  player.y = canvas.height - player.height - 30;
  player.invincible = false;
  player.invincibleTimer = 0;
  player.speed = 5;

  document.getElementById('gameOverlay').style.display = 'none';

  lastTime = performance.now();
  gameLoop(lastTime);
  return true;
}

function stopGame() {
  gameRunning = false;
  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }

  // Calculate time used before updating storage
  const timeUsed = Math.max(0, Math.ceil(initialGameTime - gameTimeLeft));

  // Save remaining game time
  deductGameTime(timeUsed);

  // Save game history
  addGameHistory({ score, date: new Date().toISOString().slice(0, 10), timeUsed });
  initialGameTime = 0;

  // Show overlay
  const overlay = document.getElementById('gameOverlay');
  if (overlay) {
    overlay.style.display = 'flex';
    overlay.classList.remove('hidden');
    overlay.querySelector('.final-score').textContent = score;
  }
}

function gameLoop(timestamp) {
  if (!gameRunning) return;

  const dt = (timestamp - lastTime) / 1000;
  lastTime = timestamp;

  // Update game time
  gameTimeLeft -= dt;
  if (gameTimeLeft <= 0) {
    gameTimeLeft = 0;
    stopGame();
    return;
  }

  update(dt);
  render();
  updateHUD();

  animationId = requestAnimationFrame(gameLoop);
}

function update(dt) {
  const settings = DIFFICULTY[difficulty];

  // Update player position
  let dx = 0, dy = 0;
  if (keys['ArrowLeft'] || keys['a'] || keys['A']) dx = -1;
  if (keys['ArrowRight'] || keys['d'] || keys['D']) dx = 1;
  if (keys['ArrowUp'] || keys['w'] || keys['W']) dy = -1;
  if (keys['ArrowDown'] || keys['s'] || keys['S']) dy = 1;

  // Touch input
  if (touchX !== null && touchY !== null) {
    const targetX = touchX - player.width / 2;
    const targetY = touchY - player.height / 2;
    const diffX = targetX - player.x;
    const diffY = targetY - player.y;
    if (Math.abs(diffX) > 2) dx = Math.sign(diffX);
    if (Math.abs(diffY) > 2) dy = Math.sign(diffY);
  }

  if (dx !== 0 || dy !== 0) {
    const len = Math.sqrt(dx * dx + dy * dy);
    player.x += (dx / len) * player.speed;
    player.y += (dy / len) * player.speed;
  }

  // Clamp player
  player.x = Math.max(0, Math.min(canvas.width - player.width, player.x));
  player.y = Math.max(0, Math.min(canvas.height - player.height, player.y));

  // Shoot
  if (keys[' '] || keys['Space']) {
    if (!player._lastShot || performance.now() - player._lastShot > 200) {
      bullets.push({
        x: player.x + player.width / 2 - 2,
        y: player.y,
        width: 4, height: 14,
        speed: settings.bulletSpeed
      });
      player._lastShot = performance.now();
    }
  }

  // Update bullets
  for (let i = bullets.length - 1; i >= 0; i--) {
    bullets[i].y -= bullets[i].speed;
    if (bullets[i].y < -20) bullets.splice(i, 1);
  }

  // Spawn enemies
  if (Math.random() < 1 / settings.spawnRate) {
    const w = 36 + Math.random() * 14;
    enemies.push({
      x: Math.random() * (canvas.width - w),
      y: -50,
      width: w,
      height: w * 1.1,
      speed: settings.enemySpeed + Math.random() * 2,
      color: COLORS.enemy[Math.floor(Math.random() * COLORS.enemy.length)]
    });
  }

  // Update enemies
  for (let i = enemies.length - 1; i >= 0; i--) {
    enemies[i].y += enemies[i].speed;
    if (enemies[i].y > canvas.height + 50) {
      enemies.splice(i, 1);
    }
  }

  // Collision: bullets vs enemies
  for (let bi = bullets.length - 1; bi >= 0; bi--) {
    let hit = false;
    for (let ei = enemies.length - 1; ei >= 0; ei--) {
      if (rectCollide(bullets[bi], enemies[ei])) {
        // Explosion particles
        createExplosion(enemies[ei].x + enemies[ei].width / 2, enemies[ei].y + enemies[ei].height / 2);
        enemies.splice(ei, 1);
        hit = true;
        score += 100;
        break;
      }
    }
    if (hit) bullets.splice(bi, 1);
  }

  // Player invincibility timer
  if (player.invincible) {
    player.invincibleTimer -= dt;
    if (player.invincibleTimer <= 0) {
      player.invincible = false;
    }
  }

  // Collision: enemies vs player
  if (!player.invincible) {
    for (let i = enemies.length - 1; i >= 0; i--) {
      if (rectCollide(player, enemies[i])) {
        createExplosion(enemies[i].x + enemies[i].width / 2, enemies[i].y + enemies[i].height / 2);
        enemies.splice(i, 1);
        player.invincible = true;
        player.invincibleTimer = 2;
        // Penalty
        score = Math.max(0, score - 50);
        createExplosion(player.x + player.width / 2, player.y + player.height / 2);
        break;
      }
    }
  }

  // Update particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }

  // Update stars
  for (const star of stars) {
    star.y += star.speed;
    if (star.y > canvas.height) {
      star.y = 0;
      star.x = Math.random() * canvas.width;
    }
  }
}

function rectCollide(a, b) {
  return a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y;
}

function createExplosion(x, y) {
  for (let i = 0; i < 10; i++) {
    const angle = (Math.PI * 2 * i) / 10;
    const speed = 1 + Math.random() * 2;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.5 + Math.random() * 0.5,
      color: Math.random() > 0.5 ? '#FFE66D' : '#FF6B6B'
    });
  }
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Draw stars
  for (const star of stars) {
    ctx.fillStyle = star.color;
    ctx.globalAlpha = 0.3 + Math.random() * 0.5;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Draw player
  if (!player.invincible || Math.floor(performance.now() / 100) % 2 === 0) {
    drawPlayerPlane(player.x, player.y, player.width, player.height);
  }

  // Draw bullets
  ctx.fillStyle = COLORS.bullet;
  ctx.shadowColor = COLORS.bullet;
  ctx.shadowBlur = 8;
  for (const b of bullets) {
    ctx.fillRect(b.x, b.y, b.width, b.height);
  }
  ctx.shadowBlur = 0;

  // Draw enemies
  for (const e of enemies) {
    drawEnemyPlane(e.x, e.y, e.width, e.height, e.color);
  }

  // Draw particles
  for (const p of particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = p.life * 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPlayerPlane(x, y, w, h) {
  const cx = x + w / 2;
  const cy = y + h / 2;

  // Body
  ctx.fillStyle = COLORS.player;
  ctx.beginPath();
  ctx.moveTo(cx, y);                    // Nose
  ctx.lineTo(x + w * 0.85, y + h * 0.6);
  ctx.lineTo(x + w * 0.7, y + h);
  ctx.lineTo(x + w * 0.3, y + h);
  ctx.lineTo(x + w * 0.15, y + h * 0.6);
  ctx.closePath();
  ctx.fill();

  // Cockpit
  ctx.fillStyle = '#2DD4BF';
  ctx.beginPath();
  ctx.ellipse(cx, y + h * 0.35, w * 0.2, h * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wings
  ctx.fillStyle = COLORS.player;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.15, y + h * 0.5);
  ctx.lineTo(x, y + h * 0.7);
  ctx.lineTo(x + 2, y + h * 0.9);
  ctx.lineTo(x + w * 0.3, y + h * 0.65);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(x + w * 0.85, y + h * 0.5);
  ctx.lineTo(x + w, y + h * 0.7);
  ctx.lineTo(x + w - 2, y + h * 0.9);
  ctx.lineTo(x + w * 0.7, y + h * 0.65);
  ctx.closePath();
  ctx.fill();

  // Engine glow
  ctx.fillStyle = COLORS.playerEngine;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.35, y + h);
  ctx.lineTo(cx, y + h + 10 + Math.random() * 4);
  ctx.lineTo(x + w * 0.65, y + h);
  ctx.closePath();
  ctx.fill();
}

function drawEnemyPlane(x, y, w, h, color) {
  const cx = x + w / 2;
  const cy = y + h / 2;

  // Body (facing down - inverted)
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, y + h);
  ctx.lineTo(x + w * 0.85, y + h * 0.4);
  ctx.lineTo(x + w * 0.7, y);
  ctx.lineTo(x + w * 0.3, y);
  ctx.lineTo(x + w * 0.15, y + h * 0.4);
  ctx.closePath();
  ctx.fill();

  // Cockpit
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(cx, y + h * 0.65, w * 0.15, h * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wings
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.15, y + h * 0.5);
  ctx.lineTo(x - 2, y + h * 0.3);
  ctx.lineTo(x + 2, y + h * 0.15);
  ctx.lineTo(x + w * 0.3, y + h * 0.35);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(x + w * 0.85, y + h * 0.5);
  ctx.lineTo(x + w + 2, y + h * 0.3);
  ctx.lineTo(x + w - 2, y + h * 0.15);
  ctx.lineTo(x + w * 0.7, y + h * 0.35);
  ctx.closePath();
  ctx.fill();
}

function handleKeyDown(e) {
  if (!gameRunning) return;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Space'].includes(e.key) ||
      ['a', 'd', 'w', 's', 'A', 'D', 'W', 'S'].includes(e.key)) {
    e.preventDefault();
  }
  keys[e.key] = true;
}

function handleKeyUp(e) {
  if (!gameRunning) return;
  keys[e.key] = false;
}

function handleTouch(e) {
  if (!gameRunning) return;
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;

  if (e.touches.length > 0) {
    touchX = (e.touches[0].clientX - rect.left) * scaleX;
    touchY = (e.touches[0].clientY - rect.top) * scaleY;
    // Auto fire on touch
    keys[' '] = true;
  }
}

function updateHUD() {
  const timeEl = document.getElementById('gameTimeDisplay');
  const scoreEl = document.getElementById('gameScoreDisplay');
  if (timeEl) timeEl.textContent = formatGameTime(Math.max(0, Math.ceil(gameTimeLeft)));
  if (scoreEl) scoreEl.textContent = score;
}

export function getScore() {
  return score;
}

export function stopCurrentGame() {
  if (!gameRunning) return;
  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }
  // Save remaining time
  const timeUsed = Math.max(0, Math.ceil(initialGameTime - gameTimeLeft));
  deductGameTime(timeUsed);
  addGameHistory({ score, date: new Date().toISOString().slice(0, 10), timeUsed });
  gameRunning = false;
  initialGameTime = 0;
}
