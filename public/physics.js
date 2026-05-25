class BECSimulator {
  constructor(gridSize = 128, physicalSize = 20) {
    this.N = gridSize;
    this.L = physicalSize;
    this.dx = this.L / this.N;
    this.dk = 2 * Math.PI / this.L;

    this.psiReal = new Float32Array(this.N * this.N);
    this.psiImag = new Float32Array(this.N * this.N);
    this.density = new Float32Array(this.N * this.N);
    this.phase = new Float32Array(this.N * this.N);

    this.kx = new Float32Array(this.N);
    this.ky = new Float32Array(this.N);
    this.kSq = new Float32Array(this.N * this.N);
    this.laplacianK = new Float32Array(this.N * this.N);

    this.trapPotential = new Float32Array(this.N * this.N);
    this.stirPotential = new Float32Array(this.N * this.N);
    this.vortexPotential = new Float32Array(this.N * this.N);

    this.omegaX = 1.0;
    this.omegaY = 1.0;
    this.rotationFreq = 0.0;
    this.interactionStrength = 100;
    this.dt = 0.01;

    this.stirPos = { x: 0, y: 0 };
    this.stirStrength = 0;
    this.stirRadius = 2;

    this.vortexTracker = new VortexTracker(this.N, this.L);
    
    this.damping = 0.02;
    this.temperature = 0.0;
    
    this.time = 0;
    this.totalEnergy = 0;
    this.angularMomentum = 0;
    this.condensateFraction = 1.0;

    this.stepsSinceVortexUpdate = 0;
    this.vortexUpdateInterval = 5;

    this.initKSpace();
    this.initGroundState();
  }

  initKSpace() {
    for (let i = 0; i < this.N; i++) {
      this.kx[i] = (i < this.N / 2) ? i * this.dk : (i - this.N) * this.dk;
      this.ky[i] = (i < this.N / 2) ? i * this.dk : (i - this.N) * this.dk;
    }

    for (let j = 0; j < this.N; j++) {
      for (let i = 0; i < this.N; i++) {
        const idx = j * this.N + i;
        const kSq = this.kx[i] * this.kx[i] + this.ky[j] * this.ky[j];
        this.kSq[idx] = kSq;
        this.laplacianK[idx] = -0.5 * kSq;
      }
    }
  }

  initGroundState() {
    const center = this.L / 2;
    const sigma = 3.0;

    for (let j = 0; j < this.N; j++) {
      for (let i = 0; i < this.N; i++) {
        const idx = j * this.N + i;
        const x = i * this.dx - center;
        const y = j * this.dx - center;
        const rSq = x * x + y * y;
        
        const gaussian = Math.exp(-rSq / (2 * sigma * sigma));
        this.psiReal[idx] = gaussian;
        this.psiImag[idx] = 0;
      }
    }

    this.normalize();
    this.calculateTrapPotential();
    this.updateDensityAndPhase();
  }

  calculateTrapPotential() {
    const center = this.L / 2;
    for (let j = 0; j < this.N; j++) {
      for (let i = 0; i < this.N; i++) {
        const idx = j * this.N + i;
        const x = i * this.dx - center;
        const y = j * this.dx - center;
        this.trapPotential[idx] = 0.5 * (this.omegaX * this.omegaX * x * x + 
                                        this.omegaY * this.omegaY * y * y);
      }
    }
  }

  setStirPosition(x, y, strength) {
    this.stirPos.x = x;
    this.stirPos.y = y;
    this.stirStrength = strength;
  }

  updateStirPotential() {
    const center = this.L / 2;
    const sx = this.stirPos.x - center;
    const sy = this.stirPos.y - center;
    const strength = this.stirStrength * 0.01;

    for (let j = 0; j < this.N; j++) {
      for (let i = 0; i < this.N; i++) {
        const idx = j * this.N + i;
        const x = i * this.dx - center;
        const y = j * this.dx - center;
        const dx = x - sx;
        const dy = y - sy;
        const distSq = dx * dx + dy * dy;
        this.stirPotential[idx] = -strength * Math.exp(-distSq / (2 * this.stirRadius * this.stirRadius));
      }
    }
  }

  updateVortexPotential() {
    this.vortexPotential.fill(0);
    
    for (const vortex of this.vortexTracker.vortices) {
      const center = this.L / 2;
      const vx = vortex.x - center;
      const vy = vortex.y - center;
      const xi = this.vortexTracker.interaction.xi;
      
      for (let j = 0; j < this.N; j++) {
        for (let i = 0; i < this.N; i++) {
          const idx = j * this.N + i;
          const x = i * this.dx - center;
          const y = j * this.dx - center;
          const dx = x - vx;
          const dy = y - vy;
          const r = Math.sqrt(dx * dx + dy * dy);
          
          const corePotential = -0.5 * Math.exp(-r * r / (2 * xi * xi));
          this.vortexPotential[idx] += corePotential;
        }
      }
    }
  }

  normalize() {
    let norm = 0;
    for (let i = 0; i < this.psiReal.length; i++) {
      norm += this.psiReal[i] * this.psiReal[i] + this.psiImag[i] * this.psiImag[i];
    }
    norm = Math.sqrt(norm * this.dx * this.dx);
    const invNorm = 1 / norm;
    for (let i = 0; i < this.psiReal.length; i++) {
      this.psiReal[i] *= invNorm;
      this.psiImag[i] *= invNorm;
    }
  }

  updateDensityAndPhase() {
    for (let i = 0; i < this.psiReal.length; i++) {
      this.density[i] = this.psiReal[i] * this.psiReal[i] + this.psiImag[i] * this.psiImag[i];
      this.phase[i] = Math.atan2(this.psiImag[i], this.psiReal[i]);
    }
  }

  fft(dataReal, dataImag, inverse) {
    const n = this.N;
    const power = Math.log2(n);
    
    const real = new Float32Array(n);
    const imag = new Float32Array(n);

    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        real[col] = dataReal[row * n + col];
        imag[col] = dataImag[row * n + col];
      }
      this._fft1D(real, imag, power, inverse);
      for (let col = 0; col < n; col++) {
        dataReal[row * n + col] = real[col];
        dataImag[row * n + col] = imag[col];
      }
    }

    for (let col = 0; col < n; col++) {
      for (let row = 0; row < n; row++) {
        real[row] = dataReal[row * n + col];
        imag[row] = dataImag[row * n + col];
      }
      this._fft1D(real, imag, power, inverse);
      for (let row = 0; row < n; row++) {
        dataReal[row * n + col] = real[row];
        dataImag[row * n + col] = imag[row];
      }
    }

    if (inverse) {
      const scale = 1 / (n * n);
      for (let i = 0; i < dataReal.length; i++) {
        dataReal[i] *= scale;
        dataImag[i] *= scale;
      }
    }
  }

  _fft1D(real, imag, power, inverse) {
    const n = real.length;
    
    for (let i = 0; i < n; i++) {
      let j = 0;
      for (let k = 0; k < power; k++) {
        j = (j << 1) | ((i >> k) & 1);
      }
      if (j > i) {
        [real[i], real[j]] = [real[j], real[i]];
        [imag[i], imag[j]] = [imag[j], imag[i]];
      }
    }

    for (let size = 2; size <= n; size <<= 1) {
      const halfSize = size >> 1;
      const angleSign = inverse ? 1 : -1;
      const wAngle = angleSign * 2 * Math.PI / size;
      const wReal0 = Math.cos(wAngle);
      const wImag0 = Math.sin(wAngle);

      for (let i = 0; i < n; i += size) {
        let wReal = 1;
        let wImag = 0;

        for (let j = 0; j < halfSize; j++) {
          const idx1 = i + j;
          const idx2 = i + j + halfSize;

          const tReal = wReal * real[idx2] - wImag * imag[idx2];
          const tImag = wReal * imag[idx2] + wImag * real[idx2];

          real[idx2] = real[idx1] - tReal;
          imag[idx2] = imag[idx1] - tImag;
          real[idx1] += tReal;
          imag[idx1] += tImag;

          const newWReal = wReal * wReal0 - wImag * wImag0;
          const newWImag = wReal * wImag0 + wImag * wReal0;
          wReal = newWReal;
          wImag = newWImag;
        }
      }
    }
  }

  step() {
    this.updateStirPotential();
    this.updateTemperatureAndDamping();
    
    this.stepsSinceVortexUpdate++;
    if (this.stepsSinceVortexUpdate >= this.vortexUpdateInterval) {
      this.updateVortexTracking();
      this.stepsSinceVortexUpdate = 0;
    }
    
    this.vortexTracker.rotationFrequency = this.rotationFreq;
    this.vortexTracker.updateDynamics(this.dt);
    this.applyVortexFeedback();

    const halfDt = this.dt * 0.5;

    for (let i = 0; i < this.psiReal.length; i++) {
      const V = this.trapPotential[i] + this.interactionStrength * this.density[i] + 
                this.stirPotential[i] + this.vortexPotential[i];
      const cosTerm = Math.cos(-V * halfDt);
      const sinTerm = Math.sin(-V * halfDt);
      
      const newReal = this.psiReal[i] * cosTerm - this.psiImag[i] * sinTerm;
      const newImag = this.psiReal[i] * sinTerm + this.psiImag[i] * cosTerm;
      this.psiReal[i] = newReal;
      this.psiImag[i] = newImag;
    }

    this.fft(this.psiReal, this.psiImag, false);

    for (let i = 0; i < this.psiReal.length; i++) {
      const Hk = this.laplacianK[i];
      const cosTerm = Math.cos(-Hk * this.dt);
      const sinTerm = Math.sin(-Hk * this.dt);
      
      const newReal = this.psiReal[i] * cosTerm - this.psiImag[i] * sinTerm;
      const newImag = this.psiReal[i] * sinTerm + this.psiImag[i] * cosTerm;
      this.psiReal[i] = newReal;
      this.psiImag[i] = newImag;
    }

    this.fft(this.psiReal, this.psiImag, true);

    for (let i = 0; i < this.psiReal.length; i++) {
      const V = this.trapPotential[i] + this.interactionStrength * this.density[i] + 
                this.stirPotential[i] + this.vortexPotential[i];
      const cosTerm = Math.cos(-V * halfDt);
      const sinTerm = Math.sin(-V * halfDt);
      
      const newReal = this.psiReal[i] * cosTerm - this.psiImag[i] * sinTerm;
      const newImag = this.psiReal[i] * sinTerm + this.psiImag[i] * cosTerm;
      this.psiReal[i] = newReal;
      this.psiImag[i] = newImag;
    }

    if (this.rotationFreq > 0) {
      this.applyRotation();
    }

    this.applyDissipation();
    this.applyThermalNoise();
    this.applySoundPulseEffects();

    this.normalize();
    this.updateDensityAndPhase();
    this.calculateObservables();
    this.time += this.dt;
  }

  updateVortexTracking() {
    const detected = this.vortexTracker.detectFromWavefunction(
      this.psiReal, this.psiImag, this.density, this.phase
    );
    this.vortexTracker.updateTracking(detected, this.dt * this.vortexUpdateInterval);
    this.updateVortexPotential();
  }

  applyVortexFeedback() {
    const center = this.L / 2;
    
    for (const vortex of this.vortexTracker.vortices) {
      const vx = vortex.x - center;
      const vy = vortex.y - center;
      const xi = this.vortexTracker.interaction.xi;
      
      const i = Math.floor(vortex.x / this.dx);
      const j = Math.floor(vortex.y / this.dx);
      
      for (let dj = -2; dj <= 2; dj++) {
        for (let di = -2; di <= 2; di++) {
          const ni = i + di;
          const nj = j + dj;
          
          if (ni >= 0 && ni < this.N && nj >= 0 && nj < this.N) {
            const idx = nj * this.N + ni;
            const x = ni * this.dx - center;
            const y = nj * this.dx - center;
            const dx = x - vx;
            const dy = y - vy;
            const r = Math.sqrt(dx * dx + dy * dy);
            
            if (r < 3 * xi && this.density[idx] < 0.01) {
              const phaseChange = vortex.charge * this.dt * 0.1;
              const cosT = Math.cos(phaseChange);
              const sinT = Math.sin(phaseChange);
              
              const newReal = this.psiReal[idx] * cosT - this.psiImag[idx] * sinT;
              const newImag = this.psiReal[idx] * sinT + this.psiImag[idx] * cosT;
              this.psiReal[idx] = newReal;
              this.psiImag[idx] = newImag;
            }
          }
        }
      }
    }
  }

  applySoundPulseEffects() {
    const center = this.L / 2;
    
    for (const pulse of this.vortexTracker.soundPulses) {
      const px = pulse.x - center;
      const py = pulse.y - center;
      
      for (let j = 0; j < this.N; j++) {
        for (let i = 0; i < this.N; i++) {
          const idx = j * this.N + i;
          const x = i * this.dx - center;
          const y = j * this.dx - center;
          const dx = x - px;
          const dy = y - py;
          const r = Math.sqrt(dx * dx + dy * dy);
          
          const pulseEffect = pulse.amplitude * Math.exp(-r * r / (2 * pulse.width * pulse.width));
          
          this.psiReal[idx] *= (1 + pulseEffect);
          this.psiImag[idx] *= (1 + pulseEffect);
        }
      }
    }
  }

  updateTemperatureAndDamping() {
    const stirIntensity = this.stirStrength * 0.01;
    const rotationDrive = Math.abs(this.rotationFreq);
    const vortexDensity = this.vortexTracker.vortices.length / (this.L * this.L);
    
    this.temperature = 0.02 * stirIntensity + 0.01 * rotationDrive + 0.005 * vortexDensity;
    
    const baseDamping = 0.005;
    const rotationSuppression = Math.max(0, 0.7 - rotationDrive) * 0.03;
    const vortexEnhancement = vortexDensity * 0.5;
    
    this.damping = baseDamping + rotationSuppression + vortexEnhancement;
    this.vortexTracker.damping = this.damping * 2;
  }

  applyDissipation() {
    const gamma = this.damping * this.dt;
    const decayFactor = Math.exp(-gamma);
    
    for (let i = 0; i < this.psiReal.length; i++) {
      const n = this.density[i];
      const localDamping = decayFactor * (1 + 0.5 * Math.exp(-n * 50));
      this.psiReal[i] *= localDamping;
      this.psiImag[i] *= localDamping;
    }
  }

  applyThermalNoise() {
    if (this.temperature < 0.001) return;
    
    const noiseAmplitude = Math.sqrt(this.temperature * this.dt) * 0.1;
    
    for (let i = 0; i < this.psiReal.length; i++) {
      const noiseReal = (Math.random() - 0.5) * noiseAmplitude;
      const noiseImag = (Math.random() - 0.5) * noiseAmplitude;
      
      this.psiReal[i] += noiseReal;
      this.psiImag[i] += noiseImag;
    }
  }

  applyRotation() {
    const center = this.L / 2;
    const dTheta = this.rotationFreq * this.dt;
    const cosT = Math.cos(dTheta);
    const sinT = Math.sin(dTheta);

    const newReal = new Float32Array(this.N * this.N);
    const newImag = new Float32Array(this.N * this.N);

    for (let j = 0; j < this.N; j++) {
      for (let i = 0; i < this.N; i++) {
        const x = i * this.dx - center;
        const y = j * this.dx - center;
        
        const xr = x * cosT + y * sinT + center;
        const yr = -x * sinT + y * cosT + center;
        
        const ir = Math.floor(xr / this.dx);
        const jr = Math.floor(yr / this.dx);
        
        if (ir >= 0 && ir < this.N - 1 && jr >= 0 && jr < this.N - 1) {
          const idx = j * this.N + i;
          const idxr = jr * this.N + ir;
          newReal[idx] = this.psiReal[idxr];
          newImag[idx] = this.psiImag[idxr];
        }
      }
    }

    this.psiReal.set(newReal);
    this.psiImag.set(newImag);
  }

  calculateObservables() {
    let energy = 0;
    let angMom = 0;
    const center = this.L / 2;

    for (let j = 1; j < this.N - 1; j++) {
      for (let i = 1; i < this.N - 1; i++) {
        const idx = j * this.N + i;
        const n = this.density[idx];
        
        const dIdx = (j * this.N + (i + 1)) % (this.N * this.N);
        const dIidx = (j * this.N + (i - 1) + this.N) % (this.N * this.N);
        const dJdx = ((j + 1) * this.N + i) % (this.N * this.N);
        const dJmIdx = ((j - 1 + this.N) * this.N + i) % (this.N * this.N);
        
        const gradX = (this.psiReal[dIdx] - this.psiReal[dIidx]) / (2 * this.dx);
        const gradY = (this.psiReal[dJdx] - this.psiReal[dJmIdx]) / (2 * this.dx);
        
        const kinetic = 0.5 * (gradX * gradX + gradY * gradY);
        const potential = this.trapPotential[idx] * n;
        const interaction = 0.5 * this.interactionStrength * n * n;
        
        energy += (kinetic + potential + interaction) * this.dx * this.dx;
        
        const x = i * this.dx - center;
        const y = j * this.dx - center;
        const phaseX = (this.phase[dIdx] - this.phase[dIidx]) / (2 * this.dx);
        const phaseY = (this.phase[dJdx] - this.phase[dJmIdx]) / (2 * this.dx);
        angMom += n * (x * phaseY - y * phaseX) * this.dx * this.dx;
      }
    }

    energy += this.vortexTracker.getTotalEnergy();
    angMom += this.vortexTracker.getAngularMomentum();

    this.totalEnergy = energy;
    this.angularMomentum = angMom;
    
    const totalParticles = this.density.reduce((a, b) => a + b, 0);
    this.condensateFraction = Math.min(1, totalParticles / (this.N * this.N * 0.02));
  }

  getVortexCount() {
    return this.vortexTracker.vortices.length;
  }

  getVortexPositions() {
    return this.vortexTracker.vortices.map(v => ({ 
      x: v.x, 
      y: v.y, 
      charge: v.charge,
      vx: v.vx,
      vy: v.vy
    }));
  }

  getVortexStatistics() {
    return this.vortexTracker.getStatistics();
  }
}
