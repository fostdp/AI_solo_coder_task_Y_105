class BECGame {
  constructor() {
    this.canvas = document.getElementById('becCanvas');
    this.simulator = new BECSimulator(128, 20);
    this.renderer = new BECRenderer(this.canvas, this.simulator);

    this.isRunning = false;
    this.isPaused = false;
    this.animationId = null;
    this.lastSaveTime = 0;
    this.saveInterval = 5000;

    this.score = 0;
    this.targetVortices = 5;
    this.startTime = 0;

    this.isDragging = false;
    this.mousePos = { x: 0, y: 0 };
    this.lastMousePos = { x: 0, y: 0 };

    this.configId = null;

    this.initUI();
    this.initEventListeners();
    this.loadHighScores();
  }

  initUI() {
    document.getElementById('targetVortices').textContent = this.targetVortices;
    this.updateDisplay();
  }

  initEventListeners() {
    document.getElementById('startBtn').addEventListener('click', () => this.start());
    document.getElementById('pauseBtn').addEventListener('click', () => this.togglePause());
    document.getElementById('resetBtn').addEventListener('click', () => this.reset());
    document.getElementById('saveBtn').addEventListener('click', () => this.saveRecord());

    document.getElementById('omegaX').addEventListener('input', (e) => {
      this.simulator.omegaX = parseFloat(e.target.value);
      document.getElementById('omegaXVal').textContent = e.target.value;
      this.simulator.calculateTrapPotential();
    });

    document.getElementById('omegaY').addEventListener('input', (e) => {
      this.simulator.omegaY = parseFloat(e.target.value);
      document.getElementById('omegaYVal').textContent = e.target.value;
      this.simulator.calculateTrapPotential();
    });

    document.getElementById('interaction').addEventListener('input', (e) => {
      this.simulator.interactionStrength = parseFloat(e.target.value);
      document.getElementById('interactionVal').textContent = e.target.value;
    });

    document.getElementById('rotationFreq').addEventListener('input', (e) => {
      this.simulator.rotationFreq = parseFloat(e.target.value);
      document.getElementById('rotationFreqVal').textContent = parseFloat(e.target.value).toFixed(2);
    });

    document.getElementById('stirStrength').addEventListener('input', (e) => {
      document.getElementById('stirStrengthVal').textContent = e.target.value;
    });

    document.getElementById('showPhase').addEventListener('change', (e) => {
      this.renderer.showPhase = e.target.checked;
    });

    document.getElementById('showVortices').addEventListener('change', (e) => {
      this.renderer.showVortices = e.target.checked;
    });

    document.getElementById('showDensity').addEventListener('change', (e) => {
      this.renderer.showDensity = e.target.checked;
    });

    this.canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
    this.canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
    this.canvas.addEventListener('mouseup', () => this.onMouseUp());
    this.canvas.addEventListener('mouseleave', () => this.onMouseUp());

    this.canvas.addEventListener('touchstart', (e) => this.onTouchStart(e));
    this.canvas.addEventListener('touchmove', (e) => this.onTouchMove(e));
    this.canvas.addEventListener('touchend', () => this.onMouseUp());
  }

  getCanvasCoords(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    
    const canvasX = (e.clientX - rect.left) * scaleX;
    const canvasY = (e.clientY - rect.top) * scaleY;
    
    const physX = canvasX / this.renderer.scale;
    const physY = canvasY / this.renderer.scale;
    
    return { x: physX, y: physY };
  }

  onMouseDown(e) {
    if (!this.isRunning || this.isPaused) return;
    this.isDragging = true;
    const coords = this.getCanvasCoords(e);
    this.mousePos = { ...coords };
    this.lastMousePos = { ...coords };
  }

  onMouseMove(e) {
    const coords = this.getCanvasCoords(e);
    this.mousePos = { ...coords };

    if (this.isDragging) {
      const stirStrength = parseFloat(document.getElementById('stirStrength').value);
      this.simulator.setStirPosition(coords.x, coords.y, stirStrength);
    }
  }

  onMouseUp() {
    this.isDragging = false;
    this.simulator.setStirPosition(0, 0, 0);
  }

  onTouchStart(e) {
    e.preventDefault();
    if (!this.isRunning || this.isPaused) return;
    if (e.touches.length > 0) {
      this.isDragging = true;
      const touch = e.touches[0];
      const coords = this.getCanvasCoords(touch);
      this.mousePos = { ...coords };
      this.lastMousePos = { ...coords };
    }
  }

  onTouchMove(e) {
    e.preventDefault();
    if (e.touches.length > 0) {
      const touch = e.touches[0];
      const coords = this.getCanvasCoords(touch);
      this.mousePos = { ...coords };

      if (this.isDragging) {
        const stirStrength = parseFloat(document.getElementById('stirStrength').value);
        this.simulator.setStirPosition(coords.x, coords.y, stirStrength);
      }
    }
  }

  async start() {
    if (this.isRunning) return;

    try {
      const response = await fetch('/api/configs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'session_' + Date.now(),
          omega_x: this.simulator.omegaX,
          omega_y: this.simulator.omegaY,
          omega_z: 1.0,
          rotation_freq: this.simulator.rotationFreq,
          interaction_strength: this.simulator.interactionStrength,
          temperature: 0.0
        })
      });
      const data = await response.json();
      this.configId = data.id;
    } catch (err) {
      console.warn('Could not save config to server:', err);
    }

    this.isRunning = true;
    this.isPaused = false;
    this.startTime = Date.now();
    this.score = 0;
    this.animate();
  }

  togglePause() {
    if (!this.isRunning) return;
    this.isPaused = !this.isPaused;
    document.getElementById('pauseBtn').textContent = this.isPaused ? '继续' : '暂停';
    
    if (!this.isPaused) {
      this.animate();
    }
  }

  reset() {
    this.isRunning = false;
    this.isPaused = false;
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
    
    this.simulator = new BECSimulator(128, 20);
    this.renderer.simulator = this.simulator;
    
    this.score = 0;
    this.startTime = 0;
    this.configId = null;
    
    this.updateDisplay();
    this.renderer.render();
    
    document.getElementById('pauseBtn').textContent = '暂停';
  }

  animate() {
    if (!this.isRunning || this.isPaused) return;

    const stepsPerFrame = 2;
    for (let i = 0; i < stepsPerFrame; i++) {
      this.simulator.step();
    }

    this.calculateScore();
    this.updateDisplay();
    this.renderer.render();

    if (this.isDragging) {
      this.renderer.drawStirrer(this.mousePos.x, this.mousePos.y);
    }

    this.autoSave();

    this.animationId = requestAnimationFrame(() => this.animate());
  }

  calculateScore() {
    const vortexCount = this.simulator.getVortexCount();
    const diff = Math.abs(vortexCount - this.targetVortices);
    
    const timeBonus = Math.max(0, 1000 - this.simulator.time * 10);
    const accuracyBonus = Math.max(0, (10 - diff) * 100);
    
    this.score = Math.floor(timeBonus + accuracyBonus);
  }

  updateDisplay() {
    const vortexCount = this.simulator.getVortexCount();
    const stats = this.simulator.getVortexStatistics();
    
    document.getElementById('vortexCount').textContent = vortexCount;
    document.getElementById('currentScore').textContent = this.score;
    document.getElementById('simTime').textContent = this.simulator.time.toFixed(1) + 's';
    document.getElementById('totalEnergy').textContent = this.simulator.totalEnergy.toFixed(2);
    document.getElementById('angularMomentum').textContent = this.simulator.angularMomentum.toFixed(2);
    document.getElementById('condensateFraction').textContent = this.simulator.condensateFraction.toFixed(2);
    
    document.getElementById('positiveVortices').textContent = stats.positive;
    document.getElementById('negativeVortices').textContent = stats.negative;
    document.getElementById('reconnections').textContent = stats.totalReconnections;
    document.getElementById('annihilations').textContent = stats.totalAnnihilations;
  }

  autoSave() {
    const now = Date.now();
    if (now - this.lastSaveTime < this.saveInterval) return;
    
    this.lastSaveTime = now;
    this.saveRecord();
  }

  async saveRecord() {
    if (!this.configId) return;

    try {
      const vortexData = this.simulator.vortexTracker.serialize();
      
      await fetch('/api/vortex-records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config_id: this.configId,
          timestamp: this.simulator.time,
          vortex_count: this.simulator.getVortexCount(),
          vortex_positions: this.simulator.getVortexPositions(),
          total_energy: this.simulator.totalEnergy,
          angular_momentum: this.simulator.angularMomentum,
          score: this.score,
          vortices: vortexData.vortices,
          statistics: vortexData.statistics
        })
      });
    } catch (err) {
      console.warn('Could not save record:', err);
    }
  }

  async submitHighScore(playerName) {
    try {
      await fetch('/api/high-scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          player_name: playerName,
          score: this.score,
          vortex_count: this.simulator.getVortexCount(),
          duration: this.simulator.time
        })
      });
      this.loadHighScores();
    } catch (err) {
      console.warn('Could not submit high score:', err);
    }
  }

  async loadHighScores() {
    try {
      const response = await fetch('/api/high-scores');
      const scores = await response.json();
      this.renderHighScores(scores);
    } catch (err) {
      console.warn('Could not load high scores:', err);
      document.getElementById('highScoresList').innerHTML = 
        '<p class="loading">暂无记录</p>';
    }
  }

  renderHighScores(scores) {
    const container = document.getElementById('highScoresList');
    
    if (scores.length === 0) {
      container.innerHTML = '<p class="loading">暂无记录，成为第一个吧！</p>';
      return;
    }

    let html = '';
    scores.forEach((score, index) => {
      const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`;
      html += `
        <div class="score-card">
          <div class="rank">${medal}</div>
          <div class="name">${escapeHtml(score.player_name)}</div>
          <div class="score-val">${score.score} 分</div>
          <div class="details">涡旋: ${score.vortex_count} | 时长: ${score.duration.toFixed(1)}s</div>
        </div>
      `;
    });
    
    container.innerHTML = html;
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

window.addEventListener('DOMContentLoaded', () => {
  const game = new BECGame();
  
  window.game = game;
});
