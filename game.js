const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const $ = id => document.getElementById(id);

let W, H, groundY;
let running = false;
let paused = false;
let animation;
let camera = 0;
let distance = 0;
let coins = 0;
let totalCoins = Number(localStorage.getItem("offroadCoins") || 0);

let upgrades = JSON.parse(
  localStorage.getItem("offroadUpgrades") ||
  '{"engine":0,"tyres":0,"fuel":0}'
);

const input = {
  gas: false,
  brake: false,
  nitro: false
};

const car = {
  x: 160,
  y: 0,
  vy: 0,
  speed: 0,
  angle: 0,
  fuel: 100,
  nitro: 100,
  wheelRotation: 0,
  grounded: false
};

let objects = [];
let particles = [];
let collected = new Set();

function resize() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio || 1, 2);

  W = rect.width;
  H = rect.height;

  canvas.width = W * dpr;
  canvas.height = H * dpr;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  groundY = H * 0.73;
}

window.addEventListener("resize", resize);
resize();

function showScreen(name) {
  document.querySelectorAll(".screen").forEach(s => {
    s.classList.remove("active");
  });
  $(name).classList.add("active");
}

function terrain(x) {
  return groundY
    + Math.sin(x * 0.004) * 38
    + Math.sin(x * 0.009) * 17
    + Math.sin(x * 0.0015) * 55
    + Math.sin(x * 0.018) * 5;
}

function slope(x) {
  return (terrain(x + 2) - terrain(x - 2)) / 4;
}

function makeObjects() {
  objects = [];
  collected.clear();

  for (let i = 0; i < 100; i++) {
    const x = 450 + i * 290 + Math.sin(i * 12.3) * 80;
    const type = i % 7 === 0
      ? "fuel"
      : i % 4 === 0
      ? "rock"
      : i % 5 === 0
      ? "ramp"
      : "coin";

    objects.push({ x, type });
  }
}

function resetGame() {
  distance = 0;
  coins = 0;
  camera = 0;

  car.x = 160;
  car.y = terrain(160) - 45;
  car.vy = 0;
  car.speed = 0;
  car.angle = 0;
  car.fuel = Math.min(100 + upgrades.fuel * 15, 160);
  car.nitro = 100;
  car.grounded = false;

  particles = [];
  makeObjects();

  $("pauseOverlay").classList.remove("show");
  $("resultOverlay").classList.remove("show");

  running = true;
  paused = false;

  cancelAnimationFrame(animation);
  loop();
}

function startGame() {
  showScreen("game");
  resize();
  resetGame();
}

function drawBackground() {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#6bc4e8");
  sky.addColorStop(0.65, "#d0e6c6");
  sky.addColorStop(1, "#e7b56c");

  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#fff4bf";
  ctx.beginPath();
  ctx.arc(W * 0.8, H * 0.19, 36, 0, Math.PI * 2);
  ctx.fill();

  drawMountainLayer("#799c9b", 0.15, 65);
  drawMountainLayer("#547a6c", 0.28, 95);
  drawMountainLayer("#365d4b", 0.42, 125);
}

function drawMountainLayer(color, speed, height) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, H);

  for (let x = 0; x <= W + 10; x += 10) {
    const worldX = x + camera * speed;
    const y = H * 0.57
      - Math.sin(worldX * 0.003) * height
      - Math.sin(worldX * 0.009) * height * 0.3;

    ctx.lineTo(x, y);
  }

  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
}

function drawTerrain() {
  ctx.beginPath();
  ctx.moveTo(0, H);

  for (let x = 0; x <= W + 5; x += 5) {
    ctx.lineTo(x, terrain(camera + x));
  }

  ctx.lineTo(W, H);
  ctx.closePath();

  const dirt = ctx.createLinearGradient(0, groundY, 0, H);
  dirt.addColorStop(0, "#8d5b32");
  dirt.addColorStop(1, "#422b20");

  ctx.fillStyle = dirt;
  ctx.fill();

  ctx.beginPath();
  for (let x = 0; x <= W + 5; x += 5) {
    const y = terrain(camera + x);
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }

  ctx.strokeStyle = "#64a84d";
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.strokeStyle = "#b5d66c";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawTree(x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = "#503522";
  ctx.fillRect(-4, -28, 8, 30);

  ctx.fillStyle = "#24563b";
  ctx.beginPath();
  ctx.arc(0, -39, 17, 0, Math.PI * 2);
  ctx.arc(-11, -29, 12, 0, Math.PI * 2);
  ctx.arc(11, -28, 12, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawScenery() {
  for (let i = 0; i < 12; i++) {
    const worldX = Math.floor(camera / 130) * 130 + i * 130;
    const screenX = worldX - camera;

    if (screenX < -50 || screenX > W + 50) continue;

    drawTree(
      screenX,
      terrain(worldX) - 5,
      0.7 + (i % 3) * 0.15
    );
  }
}

function drawCar() {
  const x = car.x - camera;
  const y = car.y;
  const angle = car.angle;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Shadow
  ctx.fillStyle = "#1119";
  ctx.beginPath();
  ctx.ellipse(0, 28, 58, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Suspension
  ctx.strokeStyle = "#252b2d";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-35, 8);
  ctx.lineTo(-27, 25);
  ctx.moveTo(35, 8);
  ctx.lineTo(27, 25);
  ctx.stroke();

  // Wheels
  for (const wx of [-34, 34]) {
    ctx.save();
    ctx.translate(wx, 19);
    ctx.rotate(car.wheelRotation);

    ctx.fillStyle = "#101316";
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#70787b";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = "#b8c3c4";
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#303b43";
    ctx.lineWidth = 3;

    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(14, 0);
      ctx.stroke();
    }

    ctx.restore();
  }

  // Main body
  ctx.fillStyle = "#d84b23";
  ctx.beginPath();
  ctx.moveTo(-54, 3);
  ctx.lineTo(-48, -14);
  ctx.lineTo(-29, -21);
  ctx.lineTo(-18, -40);
  ctx.lineTo(20, -40);
  ctx.lineTo(38, -18);
  ctx.lineTo(53, -12);
  ctx.lineTo(56, 5);
  ctx.lineTo(44, 12);
  ctx.lineTo(-45, 12);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "#752818";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Roof and windows
  ctx.fillStyle = "#263c4b";
  ctx.beginPath();
  ctx.moveTo(-24, -22);
  ctx.lineTo(-14, -37);
  ctx.lineTo(17, -37);
  ctx.lineTo(31, -19);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "#8bd5ed";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Window divider
  ctx.strokeStyle = "#b8eaff";
  ctx.beginPath();
  ctx.moveTo(2, -37);
  ctx.lineTo(2, -20);
  ctx.stroke();

  // Front bumper
  ctx.fillStyle = "#242d32";
  ctx.fillRect(43, -2, 15, 9);

  // Headlights
  ctx.fillStyle = "#fff5b2";
  ctx.fillRect(43, -13, 8, 6);

  // Roof lights
  ctx.fillStyle = "#ffe99a";
  ctx.fillRect(-5, -45, 10, 4);

  // Door detail
  ctx.strokeStyle = "#742e1e";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-4, -17);
  ctx.lineTo(-4, 7);
  ctx.stroke();

  // Stripe
  ctx.fillStyle = "#ffbd43";
  ctx.fillRect(-43, -9, 78, 5);

  ctx.restore();
}

function drawObjects() {
  objects.forEach((obj, index) => {
    const x = obj.x - camera;
    if (x < -60 || x > W + 60) return;
    if (collected.has(index)) return;

    const y = terrain(obj.x);

    if (obj.type === "coin") {
      ctx.fillStyle = "#ffc52f";
      ctx.beginPath();
      ctx.arc(x, y - 45, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#fff19b";
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = "#98610b";
      ctx.font = "bold 14px Arial";
      ctx.fillText("$", x - 4, y - 40);
    }

    if (obj.type === "fuel") {
      ctx.fillStyle = "#e73c32";
      ctx.fillRect(x - 11, y - 45, 22, 29);

      ctx.fillStyle = "#fff";
      ctx.fillRect(x - 3, y - 40, 6, 17);

      ctx.fillStyle = "#e73c32";
      ctx.fillRect(x + 4, y - 51, 7, 8);
    }

    if (obj.type === "rock") {
      ctx.fillStyle = "#59636a";
      ctx.beginPath();
      ctx.moveTo(x - 22, y);
      ctx.lineTo(x - 16, y - 25);
      ctx.lineTo(x + 2, y - 34);
      ctx.lineTo(x + 23, y - 17);
      ctx.lineTo(x + 27, y);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "#9ba5a8";
      ctx.stroke();
    }

    if (obj.type === "ramp") {
      ctx.fillStyle = "#b17a36";
      ctx.beginPath();
      ctx.moveTo(x - 30, y);
      ctx.lineTo(x + 28, y - 32);
      ctx.lineTo(x + 30, y);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "#f0bb60";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  });
}

function addParticles(x, y, color, amount = 5) {
  for (let i = 0; i < amount; i++) {
    particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 5,
      vy: -Math.random() * 4,
      life: 1,
      color
    });
  }
}

function drawParticles() {
  particles.forEach(p => {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.12;
    p.life -= 0.025;

    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x - camera, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.globalAlpha = 1;
  particles = particles.filter(p => p.life > 0);
}

function update() {
  const enginePower = 0.12 + upgrades.engine * 0.025;
  const maxSpeed = 8 + upgrades.engine * 0.7;

  if (input.gas && car.fuel > 0) {
    car.speed += enginePower;
  } else {
    car.speed *= 0.985;
  }

  if (input.brake) {
    car.speed -= 0.18;
  }

  if (input.nitro && car.nitro > 0 && car.fuel > 0) {
    car.speed += 0.2;
    car.nitro -= 0.8;
    addParticles(car.x - 45, car.y + 10, "#42dfff", 1);
  } else {
    car.nitro = Math.min(100, car.nitro + 0.12);
  }

  car.speed = Math.max(0, Math.min(maxSpeed, car.speed));

  if (car.speed > 0.2) {
    car.fuel -= 0.008 + car.speed * 0.001;
  }

  car.fuel = Math.max(0, car.fuel);

  car.x += car.speed;
  camera = Math.max(0, car.x - W * 0.32);

  const ground = terrain(car.x) - 36;
  const currentSlope = Math.atan(slope(car.x));

  car.vy += 0.48;
  car.y += car.vy;

  if (car.y >= ground) {
    car.y = ground;
    car.vy = 0;
    car.grounded = true;
    car.angle += (currentSlope - car.angle) * 0.14;
  } else {
    car.grounded = false;
    car.angle += (currentSlope - car.angle) * 0.015;
  }

  car.wheelRotation += car.speed * 0.08;

  // Object collection and collisions
  objects.forEach((obj, index) => {
    if (collected.has(index)) return;

    const dx = obj.x - car.x;
    if (Math.abs(dx) > 45) return;

    const dy = terrain(obj.x) - terrain(car.x);

    if (obj.type === "coin" && Math.abs(dy) < 75) {
      collected.add(index);
      coins++;
      addParticles(obj.x, terrain(obj.x) - 45, "#ffd447", 12);
    }

    if (obj.type === "fuel" && Math.abs(dy) < 75) {
      collected.add(index);
      car.fuel = Math.min(100 + upgrades.fuel * 15, car.fuel + 30);
      addParticles(obj.x, terrain(obj.x) - 45, "#ff5146", 12);
    }

    if (obj.type === "rock" && Math.abs(dy) < 38 && car.grounded) {
      collected.add(index);
      car.speed *= 0.45;
      car.vy = -4;
      addParticles(obj.x, terrain(obj.x) - 15, "#aaa", 12);
    }

    if (obj.type === "ramp" && Math.abs(dy) < 35 && car.grounded && car.speed > 2) {
      collected.add(index);
      car.vy = -10;
      car.grounded = false;
      addParticles(obj.x, terrain(obj.x) - 25, "#d9a04c", 12);
    }
  });

  if (car.fuel <= 0 || car.speed < 0.05 && distance > 20) {
    if (car.fuel <= 0) finishGame();
  }

  distance = Math.floor(car.x / 10);

  if (car.y > H + 100) finishGame();

  $("coins").textContent = coins;
  $("distance").textContent = distance;
  $("speed").textContent = Math.round(car.speed * 12);

  const maxFuel = 100 + upgrades.fuel * 15;
  $("fuelFill").style.width = (car.fuel / maxFuel * 100) + "%";
  $("nitroFill").style.width = car.nitro + "%";
}

function render() {
  drawBackground();
  drawScenery();
  drawTerrain();
  drawObjects();
  drawParticles();
  drawCar();
}

function loop() {
  if (!running || paused) return;

  update();
  render();

  animation = requestAnimationFrame(loop);
}

function finishGame() {
  if (!running) return;

  running = false;
  cancelAnimationFrame(animation);

  totalCoins += coins;
  localStorage.setItem("offroadCoins", totalCoins);

  $("finalDistance").textContent = distance;
  $("finalCoins").textContent = coins;
  $("resultOverlay").classList.add("show");
}

function pauseGame() {
  if (!running) return;

  paused = true;
  $("pauseOverlay").classList.add("show");
}

function resumeGame() {
  if (!running) return;

  paused = false;
  $("pauseOverlay").classList.remove("show");
  loop();
}

function updateGarage() {
  $("garageCoins").textContent = totalCoins;

  ["engine", "tyres", "fuel"].forEach(type => {
    const cost = 50 + upgrades[type] * 50;
    $(type + "Cost").textContent = cost;
  });
}

document.querySelectorAll("[data-upgrade]").forEach(button => {
  button.addEventListener("click", () => {
    const type = button.dataset.upgrade;
    const cost = 50 + upgrades[type] * 50;

    if (totalCoins < cost) {
      alert("Not enough coins!");
      return;
    }

    totalCoins -= cost;
    upgrades[type]++;

    localStorage.setItem("offroadCoins", totalCoins);
    localStorage.setItem("offroadUpgrades", JSON.stringify(upgrades));

    updateGarage();
  });
});

// Controls: work with mouse and touchscreen
function bindControl(id, key) {
  const button = $(id);

  button.addEventListener("pointerdown", e => {
    e.preventDefault();
    input[key] = true;
  });

  ["pointerup", "pointerleave", "pointercancel"].forEach(event => {
    button.addEventListener(event, () => {
      input[key] = false;
    });
  });
}

bindControl("gasBtn", "gas");
bindControl("brakeBtn", "brake");
bindControl("nitroBtn", "nitro");

$("playBtn").onclick = startGame;

$("garageBtn").onclick = () => {
  updateGarage();
  showScreen("garage");
};

$("garageBack").onclick = () => showScreen("home");

$("pauseBtn").onclick = pauseGame;
$("resumeBtn").onclick = resumeGame;
$("restartBtn").onclick = startGame;
$("againBtn").onclick = startGame;

$("homeBtn").onclick = () => {
  running = false;
  cancelAnimationFrame(animation);
  $("pauseOverlay").classList.remove("show");
  showScreen("home");
};

$("resultHomeBtn").onclick = () => {
  $("resultOverlay").classList.remove("show");
  showScreen("home");
};

updateGarage();
