class Vortex {
  constructor(x, y, charge = 1, id = null) {
    this.id = id || Math.random().toString(36).substr(2, 9);
    this.x = x;
    this.y = y;
    this.charge = charge;
    this.vx = 0;
    this.vy = 0;
    this.age = 0;
    this.coreRadius = 0.8;
    this.trajectory = [];
    this.maxTrajectoryLength = 50;
    this.reconnecting = false;
    this.reconnectPartner = null;
    this.reconnectTimer = 0;
  }

  updatePosition(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.age += dt;
    
    this.trajectory.push({ x: this.x, y: this.y });
    if (this.trajectory.length > this.maxTrajectoryLength) {
      this.trajectory.shift();
    }
  }

  distanceTo(other) {
    const dx = this.x - other.x;
    const dy = this.y - other.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  getPhase(x, y) {
    const dx = x - this.x;
    const dy = y - this.y;
    return this.charge * Math.atan2(dy, dx);
  }

  getDensityProfile(x, y, backgroundDensity = 1) {
    const dx = x - this.x;
    const dy = y - this.y;
    const r = Math.sqrt(dx * dx + dy * dy);
    const xi = this.coreRadius;
    return backgroundDensity * (r * r) / (r * r + xi * xi);
  }

  serialize() {
    return {
      id: this.id,
      x: this.x,
      y: this.y,
      charge: this.charge,
      vx: this.vx,
      vy: this.vy,
      age: this.age
    };
  }
}

class VortexInteraction {
  constructor(systemSize = 20, healingLength = 0.8) {
    this.L = systemSize;
    this.xi = healingLength;
    this.hbar = 1;
    this.m = 1;
    this.rho0 = 1;
    this.g = 100;
    
    this.minDistance = 1.5 * this.xi;
    this.reconnectionThreshold = 1.2 * this.xi;
    this.annihilationThreshold = 1.0 * this.xi;
  }

  calculateForce(vortex1, vortex2) {
    const dx = vortex2.x - vortex1.x;
    const dy = vortex2.y - vortex1.y;
    const r = Math.sqrt(dx * dx + dy * dy);
    
    if (r < this.minDistance) return { fx: 0, fy: 0 };
    
    const q1 = vortex1.charge;
    const q2 = vortex2.charge;
    
    const quantumCirculation = this.hbar / this.m;
    const prefactor = (this.rho0 * quantumCirculation * quantumCirculation * q1 * q2) / (2 * Math.PI * r);
    
    const shortRangeCutoff = 1 - Math.exp(-r * r / (2 * this.xi * this.xi));
    
    const fx = -prefactor * (dy / r) * shortRangeCutoff;
    const fy = prefactor * (dx / r) * shortRangeCutoff;
    
    return { fx, fy };
  }

  calculateMagnusForce(vortex, superfluidVelocity = { vx: 0, vy: 0 }) {
    const quantumCirculation = this.hbar / this.m;
    const fx = this.rho0 * quantumCirculation * vortex.charge * (superfluidVelocity.vy - vortex.vy);
    const fy = -this.rho0 * quantumCirculation * vortex.charge * (superfluidVelocity.vx - vortex.vx);
    return { fx, fy };
  }

  calculatePotentialEnergy(vortices) {
    let energy = 0;
    const quantumCirculation = this.hbar / this.m;
    
    for (let i = 0; i < vortices.length; i++) {
      for (let j = i + 1; j < vortices.length; j++) {
        const v1 = vortices[i];
        const v2 = vortices[j];
        const r = v1.distanceTo(v2);
        
        if (r > this.minDistance) {
          const interaction = (this.rho0 * quantumCirculation * quantumCirculation * v1.charge * v2.charge) / (4 * Math.PI);
          energy += interaction * Math.log(r / this.xi);
        }
      }
    }
    
    return energy;
  }

  checkReconnection(vortex1, vortex2) {
    const r = vortex1.distanceTo(vortex2);
    const isClose = r < this.reconnectionThreshold;
    const oppositeCharge = vortex1.charge * vortex2.charge < 0;
    const notAlreadyReconnecting = !vortex1.reconnecting && !vortex2.reconnecting;
    
    return isClose && oppositeCharge && notAlreadyReconnecting;
  }

  checkAnnihilation(vortex1, vortex2) {
    const r = vortex1.distanceTo(vortex2);
    const oppositeCharge = vortex1.charge * vortex2.charge < 0;
    return r < this.annihilationThreshold && oppositeCharge;
  }

  performReconnection(vortex1, vortex2) {
    const midX = (vortex1.x + vortex2.x) / 2;
    const midY = (vortex1.y + vortex2.y) / 2;
    
    const dx = vortex2.x - vortex1.x;
    const dy = vortex2.y - vortex1.y;
    const r = Math.sqrt(dx * dx + dy * dy);
    
    const perpX = -dy / r;
    const perpY = dx / r;
    
    const newVortex1 = new Vortex(
      midX + perpX * this.xi,
      midY + perpY * this.xi,
      vortex1.charge
    );
    const newVortex2 = new Vortex(
      midX - perpX * this.xi,
      midY - perpY * this.xi,
      vortex2.charge
    );
    
    const kineticEnergy = 0.5 * (vortex1.vx * vortex1.vx + vortex1.vy * vortex1.vy +
                                vortex2.vx * vortex2.vx + vortex2.vy * vortex2.vy);
    const separationVelocity = Math.sqrt(kineticEnergy) * 0.5;
    
    newVortex1.vx = perpX * separationVelocity;
    newVortex1.vy = perpY * separationVelocity;
    newVortex2.vx = -perpX * separationVelocity;
    newVortex2.vy = -perpY * separationVelocity;
    
    return [newVortex1, newVortex2];
  }

  performAnnihilation(vortex1, vortex2) {
    const midX = (vortex1.x + vortex2.x) / 2;
    const midY = (vortex1.y + vortex2.y) / 2;
    
    const energyReleased = Math.abs(this.calculatePairEnergy(vortex1, vortex2));
    const soundPulse = {
      x: midX,
      y: midY,
      amplitude: Math.max(0.001, energyReleased * 0.1),
      width: this.xi * 2,
      lifetime: 0
    };
    
    return { annihilated: true, soundPulse };
  }

  calculatePairEnergy(vortex1, vortex2) {
    const r = vortex1.distanceTo(vortex2);
    const quantumCirculation = this.hbar / this.m;
    return (this.rho0 * quantumCirculation * quantumCirculation / (2 * Math.PI)) * Math.log(r / this.xi);
  }
}

class VortexTracker {
  constructor(gridSize = 128, physicalSize = 20) {
    this.N = gridSize;
    this.L = physicalSize;
    this.dx = physicalSize / gridSize;
    
    this.vortices = [];
    this.interaction = new VortexInteraction(physicalSize);
    this.soundPulses = [];
    
    this.damping = 0.1;
    this.backgroundVelocity = { vx: 0, vy: 0 };
    this.rotationFrequency = 0;
    
    this.detectionThreshold = 0.15;
    this.phaseJumpThreshold = Math.PI * 0.6;
    this.minVortexSeparation = 2;
    
    this.totalReconnections = 0;
    this.totalAnnihilations = 0;
    this.totalNucleations = 0;
  }

  detectFromWavefunction(psiReal, psiImag, density, phase) {
    const detectedVortices = [];
    
    for (let j = 2; j < this.N - 2; j++) {
      for (let i = 2; i < this.N - 2; i++) {
        const idx = j * this.N + i;
        
        if (density[idx] > this.detectionThreshold) continue;
        
        const charge = this.calculateWindingNumber(phase, i, j);
        
        if (Math.abs(charge) >= 1) {
          const subPixel = this.refineVortexPosition(density, phase, i, j);
          const x = subPixel.x * this.dx;
          const y = subPixel.y * this.dx;
          
          let tooClose = false;
          for (const v of detectedVortices) {
            const dx = v.x - x;
            const dy = v.y - y;
            if (dx * dx + dy * dy < this.minVortexSeparation * this.minVortexSeparation) {
              tooClose = true;
              break;
            }
          }
          
          if (!tooClose) {
            detectedVortices.push({
              x,
              y,
              charge: Math.sign(charge),
              i: Math.round(subPixel.x),
              j: Math.round(subPixel.y)
            });
          }
        }
      }
    }
    
    return detectedVortices;
  }

  refineVortexPosition(density, phase, i, j) {
    let bestI = i;
    let bestJ = j;
    let minDensity = density[j * this.N + i];
    
    for (let dj = -1; dj <= 1; dj += 0.5) {
      for (let di = -1; di <= 1; di += 0.5) {
        const ni = i + di;
        const nj = j + dj;
        
        if (ni < 1 || ni > this.N - 2 || nj < 1 || nj > this.N - 2) continue;
        
        const i0 = Math.floor(ni);
        const j0 = Math.floor(nj);
        const fx = ni - i0;
        const fy = nj - j0;
        
        const d00 = density[j0 * this.N + i0];
        const d10 = density[j0 * this.N + (i0 + 1)];
        const d01 = density[(j0 + 1) * this.N + i0];
        const d11 = density[(j0 + 1) * this.N + (i0 + 1)];
        
        const interpDensity = (1 - fx) * (1 - fy) * d00 + fx * (1 - fy) * d10 + 
                               (1 - fx) * fy * d01 + fx * fy * d11;
        
        if (interpDensity < minDensity) {
          minDensity = interpDensity;
          bestI = ni;
          bestJ = nj;
        }
      }
    }
    
    return { x: bestI, y: bestJ };
  }

  calculateWindingNumber(phase, i, j) {
    let winding = 0;
    const corners = [
      [1, 0], [1, 1], [0, 1], [-1, 1],
      [-1, 0], [-1, -1], [0, -1], [1, -1]
    ];
    
    for (let k = 0; k < corners.length; k++) {
      const [dx1, dy1] = corners[k];
      const [dx2, dy2] = corners[(k + 1) % corners.length];
      
      const p1 = phase[(j + dy1) * this.N + (i + dx1)];
      const p2 = phase[(j + dy2) * this.N + (i + dx2)];
      
      let dp = p2 - p1;
      if (dp > Math.PI) dp -= 2 * Math.PI;
      if (dp < -Math.PI) dp += 2 * Math.PI;
      
      winding += dp;
    }
    
    return Math.round(winding / (2 * Math.PI));
  }

  updateTracking(detectedVortices, dt) {
    const matched = new Set();
    const newVortices = [];
    
    for (const detected of detectedVortices) {
      let bestMatch = null;
      let bestDistance = Infinity;
      
      for (const existing of this.vortices) {
        if (matched.has(existing.id)) continue;
        
        const dx = existing.x - detected.x;
        const dy = existing.y - detected.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < bestDistance && dist < 3 * this.dx) {
          bestDistance = dist;
          bestMatch = existing;
        }
      }
      
      if (bestMatch) {
        matched.add(bestMatch.id);
        
        const alpha = 0.5;
        bestMatch.x = alpha * detected.x + (1 - alpha) * bestMatch.x;
        bestMatch.y = alpha * detected.y + (1 - alpha) * bestMatch.y;
        bestMatch.charge = detected.charge;
        
        newVortices.push(bestMatch);
      } else {
        const newVortex = new Vortex(detected.x, detected.y, detected.charge);
        newVortices.push(newVortex);
        this.totalNucleations++;
      }
    }
    
    this.vortices = newVortices;
  }

  updateDynamics(dt) {
    const center = this.L / 2;
    
    for (let i = 0; i < this.vortices.length; i++) {
      const vortex = this.vortices[i];
      let totalFx = 0;
      let totalFy = 0;
      
      for (let j = 0; j < this.vortices.length; j++) {
        if (i === j) continue;
        const force = this.interaction.calculateForce(vortex, this.vortices[j]);
        totalFx += force.fx;
        totalFy += force.fy;
      }
      
      const magnusForce = this.interaction.calculateMagnusForce(vortex, this.backgroundVelocity);
      totalFx += magnusForce.fx;
      totalFy += magnusForce.fy;
      
      if (this.rotationFrequency > 0) {
        const rx = vortex.x - center;
        const ry = vortex.y - center;
        const centrifugal = this.rotationFrequency * this.rotationFrequency * 0.5;
        totalFx += centrifugal * rx;
        totalFy += centrifugal * ry;
        
        const coriolis = 2 * this.rotationFrequency;
        totalFx += coriolis * vortex.vy;
        totalFy -= coriolis * vortex.vx;
      }
      
      const drag = this.damping;
      totalFx -= drag * vortex.vx;
      totalFy -= drag * vortex.vy;
      
      vortex.vx += totalFx * dt;
      vortex.vy += totalFy * dt;
      
      const maxVelocity = 5;
      const speed = Math.sqrt(vortex.vx * vortex.vx + vortex.vy * vortex.vy);
      if (speed > maxVelocity) {
        vortex.vx = vortex.vx / speed * maxVelocity;
        vortex.vy = vortex.vy / speed * maxVelocity;
      }
      
      vortex.updatePosition(dt);
      
      const margin = 1;
      if (vortex.x < margin) { vortex.x = margin; vortex.vx *= -0.5; }
      if (vortex.x > this.L - margin) { vortex.x = this.L - margin; vortex.vx *= -0.5; }
      if (vortex.y < margin) { vortex.y = margin; vortex.vy *= -0.5; }
      if (vortex.y > this.L - margin) { vortex.y = this.L - margin; vortex.vy *= -0.5; }
    }
    
    this.checkReconnectionsAndAnnihilations(dt);
    this.updateSoundPulses(dt);
  }

  checkReconnectionsAndAnnihilations(dt) {
    const toRemove = new Set();
    const toAdd = [];
    
    for (let i = 0; i < this.vortices.length; i++) {
      for (let j = i + 1; j < this.vortices.length; j++) {
        const v1 = this.vortices[i];
        const v2 = this.vortices[j];
        
        if (toRemove.has(v1.id) || toRemove.has(v2.id)) continue;
        
        if (this.interaction.checkAnnihilation(v1, v2)) {
          const result = this.interaction.performAnnihilation(v1, v2);
          if (result.annihilated) {
            toRemove.add(v1.id);
            toRemove.add(v2.id);
            this.soundPulses.push(result.soundPulse);
            this.totalAnnihilations++;
          }
        } else if (this.interaction.checkReconnection(v1, v2)) {
          const newVortices = this.interaction.performReconnection(v1, v2);
          toRemove.add(v1.id);
          toRemove.add(v2.id);
          toAdd.push(...newVortices);
          this.totalReconnections++;
        }
      }
    }
    
    this.vortices = this.vortices.filter(v => !toRemove.has(v.id));
    this.vortices.push(...toAdd);
  }

  updateSoundPulses(dt) {
    for (let i = this.soundPulses.length - 1; i >= 0; i--) {
      const pulse = this.soundPulses[i];
      pulse.lifetime += dt;
      pulse.width += dt * 2;
      pulse.amplitude *= Math.exp(-dt * 2);
      
      if (pulse.lifetime > 2 || pulse.amplitude < 0.001) {
        this.soundPulses.splice(i, 1);
      }
    }
  }

  getTotalEnergy() {
    return this.interaction.calculatePotentialEnergy(this.vortices);
  }

  getAngularMomentum() {
    const center = this.L / 2;
    let Lz = 0;
    
    for (const vortex of this.vortices) {
      const rx = vortex.x - center;
      const ry = vortex.y - center;
      Lz += vortex.charge * (rx * rx + ry * ry);
    }
    
    return Lz * (this.hbar / this.m);
  }

  getVortexDensityField() {
    const field = new Float32Array(this.N * this.N);
    
    for (const vortex of this.vortices) {
      const i = Math.floor(vortex.x / this.dx);
      const j = Math.floor(vortex.y / this.dx);
      
      for (let dj = -3; dj <= 3; dj++) {
        for (let di = -3; di <= 3; di++) {
          const ni = i + di;
          const nj = j + dj;
          
          if (ni >= 0 && ni < this.N && nj >= 0 && nj < this.N) {
            const x = ni * this.dx;
            const y = nj * this.dx;
            const dx = x - vortex.x;
            const dy = y - vortex.y;
            const r = Math.sqrt(dx * dx + dy * dy);
            
            field[nj * this.N + ni] += Math.exp(-r * r / (2 * this.interaction.xi * this.interaction.xi));
          }
        }
      }
    }
    
    return field;
  }

  getStatistics() {
    const positive = this.vortices.filter(v => v.charge > 0).length;
    const negative = this.vortices.filter(v => v.charge < 0).length;
    
    let avgSpeed = 0;
    if (this.vortices.length > 0) {
      avgSpeed = this.vortices.reduce((sum, v) => sum + Math.sqrt(v.vx * v.vx + v.vy * v.vy), 0) / this.vortices.length;
    }
    
    return {
      count: this.vortices.length,
      positive,
      negative,
      netCharge: positive - negative,
      avgSpeed,
      totalReconnections: this.totalReconnections,
      totalAnnihilations: this.totalAnnihilations,
      totalNucleations: this.totalNucleations,
      soundPulseCount: this.soundPulses.length,
      energy: this.getTotalEnergy(),
      angularMomentum: this.getAngularMomentum()
    };
  }

  serialize() {
    return {
      vortices: this.vortices.map(v => v.serialize()),
      soundPulses: this.soundPulses,
      statistics: this.getStatistics()
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { Vortex, VortexInteraction, VortexTracker };
}
