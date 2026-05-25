class BECRenderer {
  constructor(canvas, simulator) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.simulator = simulator;
    
    this.width = canvas.width;
    this.height = canvas.height;
    this.scale = this.width / simulator.L;
    
    this.showDensity = true;
    this.showPhase = true;
    this.showVortices = true;
    this.showTrajectories = false;
    
    this.backBuffer = document.createElement('canvas');
    this.backBuffer.width = this.width;
    this.backBuffer.height = this.height;
    this.backCtx = this.backBuffer.getContext('2d', { alpha: false });
    
    this.imageData = this.backCtx.createImageData(this.width, this.height);
    
    this.colorCache = this.buildColorCache();
    
    this.frameCount = 0;
    this.lastFrameTime = 0;
    this.fps = 0;
  }

  buildColorCache() {
    const cache = new Uint8ClampedArray(256 * 256 * 4);
    
    for (let density = 0; density < 256; density++) {
      for (let phase = 0; phase < 256; phase++) {
        const idx = (density * 256 + phase) * 4;
        
        const d = density / 255;
        const p = phase / 255 * Math.PI * 2;
        
        let r, g, b;
        
        const hue = (p / (Math.PI * 2)) * 360;
        const sat = 0.7;
        const val = d * 0.9 + 0.1;
        
        const c = val * sat;
        const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
        const m = val - c;
        
        if (hue < 60) { r = c; g = x; b = 0; }
        else if (hue < 120) { r = x; g = c; b = 0; }
        else if (hue < 180) { r = 0; g = c; b = x; }
        else if (hue < 240) { r = 0; g = x; b = c; }
        else if (hue < 300) { r = x; g = 0; b = c; }
        else { r = c; g = 0; b = x; }
        
        cache[idx] = Math.floor((r + m) * 255);
        cache[idx + 1] = Math.floor((g + m) * 255);
        cache[idx + 2] = Math.floor((b + m) * 255);
        cache[idx + 3] = 255;
      }
    }
    
    return cache;
  }

  hslToRgb(h, s, l) {
    let r, g, b;

    if (s === 0) {
      r = g = b = l;
    } else {
      const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1/6) return p + (q - p) * 6 * t;
        if (t < 1/2) return q;
        if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
        return p;
      };

      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1/3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1/3);
    }

    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }

  render() {
    const now = performance.now();
    this.frameCount++;
    if (now - this.lastFrameTime >= 1000) {
      this.fps = this.frameCount;
      this.frameCount = 0;
      this.lastFrameTime = now;
    }

    const { N, density, phase } = this.simulator;
    const data = this.imageData.data;
    const scale = N / this.width;

    for (let y = 0; y < this.height; y++) {
      const rowOffset = y * this.width * 4;
      const py = Math.floor(y * scale) * N;
      
      for (let x = 0; x < this.width; x++) {
        const px = Math.floor(x * scale);
        const idx = py + px;
        const pixelIdx = rowOffset + x * 4;

        let d = density[idx];
        let p = phase[idx];

        d = Math.min(d, 0.05) / 0.05;
        p = (p + Math.PI) / (2 * Math.PI);

        const dIdx = Math.floor(d * 255);
        const pIdx = Math.floor(p * 255);
        const cacheIdx = (dIdx * 256 + pIdx) * 4;

        if (this.showDensity && this.showPhase) {
          data[pixelIdx] = this.colorCache[cacheIdx];
          data[pixelIdx + 1] = this.colorCache[cacheIdx + 1];
          data[pixelIdx + 2] = this.colorCache[cacheIdx + 2];
        } else if (this.showDensity) {
          const gray = Math.floor(d * 255);
          data[pixelIdx] = gray;
          data[pixelIdx + 1] = gray;
          data[pixelIdx + 2] = gray;
        } else if (this.showPhase) {
          const [r, g, b] = this.hslToRgb(p, 0.8, 0.5);
          data[pixelIdx] = r;
          data[pixelIdx + 1] = g;
          data[pixelIdx + 2] = b;
        } else {
          data[pixelIdx] = 0;
          data[pixelIdx + 1] = 0;
          data[pixelIdx + 2] = 0;
        }
        data[pixelIdx + 3] = 255;
      }
    }

    this.backCtx.putImageData(this.imageData, 0, 0);

    this.drawOverlay(this.backCtx);

    this.ctx.drawImage(this.backBuffer, 0, 0);
  }

  drawOverlay(ctx) {
    const { vortexTracker } = this.simulator;
    const vortices = vortexTracker.vortices;
    const scale = this.width / this.simulator.L;

    if (this.showTrajectories) {
      this.drawTrajectories(ctx, vortices, scale);
    }

    if (this.showVortices && vortices.length > 0) {
      this.drawVortices(ctx, vortices, scale);
    }

    this.drawGrid(ctx);
    this.drawSoundPulses(ctx, vortexTracker.soundPulses, scale);
    this.drawFPS(ctx);
  }

  drawTrajectories(ctx, vortices, scale) {
    ctx.save();
    ctx.lineWidth = 1.5;
    
    for (const vortex of vortices) {
      if (!vortex.trajectory || vortex.trajectory.length < 2) continue;
      
      const color = vortex.charge > 0 ? 'rgba(110, 231, 255, 0.3)' : 'rgba(255, 107, 107, 0.3)';
      ctx.strokeStyle = color;
      
      ctx.beginPath();
      ctx.moveTo(
        vortex.trajectory[0].x * scale,
        vortex.trajectory[0].y * scale
      );
      
      for (let i = 1; i < vortex.trajectory.length; i++) {
        ctx.lineTo(
          vortex.trajectory[i].x * scale,
          vortex.trajectory[i].y * scale
        );
      }
      ctx.stroke();
    }
    
    ctx.restore();
  }

  drawVortices(ctx, vortices, scale) {
    ctx.save();
    ctx.lineWidth = 2;

    for (const vortex of vortices) {
      const x = vortex.x * scale;
      const y = vortex.y * scale;

      const color = vortex.charge > 0 ? '#6ee7ff' : '#ff6b6b';
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;

      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.stroke();

      if (vortex.charge > 0) {
        ctx.beginPath();
        ctx.moveTo(x - 5, y);
        ctx.lineTo(x + 5, y);
        ctx.moveTo(x, y - 5);
        ctx.lineTo(x, y + 5);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(x - 5, y);
        ctx.lineTo(x + 5, y);
        ctx.stroke();
      }

      if (Math.abs(vortex.vx) > 0.1 || Math.abs(vortex.vy) > 0.1) {
        ctx.strokeStyle = '#ffff0080';
        ctx.shadowBlur = 5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + vortex.vx * 8, y + vortex.vy * 8);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  drawGrid(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;

    const numLines = 5;
    const spacing = this.width / numLines;

    for (let i = 1; i < numLines; i++) {
      ctx.beginPath();
      ctx.moveTo(i * spacing, 0);
      ctx.lineTo(i * spacing, this.height);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i * spacing);
      ctx.lineTo(this.width, i * spacing);
      ctx.stroke();
    }

    ctx.restore();
  }

  drawSoundPulses(ctx, pulses, scale) {
    if (!pulses || pulses.length === 0) return;
    
    ctx.save();
    
    for (const pulse of pulses) {
      const x = pulse.x * scale;
      const y = pulse.y * scale;
      const radius = pulse.width * scale * (1 + pulse.lifetime * 2);
      const alpha = Math.max(0, 0.5 - pulse.lifetime * 0.2);
      
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, `rgba(255, 255, 200, ${alpha})`);
      gradient.addColorStop(1, 'rgba(255, 255, 200, 0)');
      
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    
    ctx.restore();
  }

  drawFPS(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(this.width - 70, this.height - 25, 65, 20);
    ctx.fillStyle = '#6ee7ff';
    ctx.font = '12px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${this.fps} FPS`, this.width - 8, this.height - 10);
    ctx.restore();
  }

  drawStirrer(x, y) {
    const scale = this.width / this.simulator.L;
    const px = x * scale;
    const py = y * scale;

    this.ctx.save();
    this.ctx.strokeStyle = 'rgba(255, 200, 100, 0.8)';
    this.ctx.lineWidth = 3;
    this.ctx.setLineDash([5, 5]);

    this.ctx.beginPath();
    this.ctx.arc(px, py, 20, 0, Math.PI * 2);
    this.ctx.stroke();

    this.ctx.fillStyle = 'rgba(255, 200, 100, 0.3)';
    this.ctx.beginPath();
    this.ctx.arc(px, py, 20, 0, Math.PI * 2);
    this.ctx.fill();

    this.ctx.restore();
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.canvas.width = width;
    this.canvas.height = height;
    this.backBuffer.width = width;
    this.backBuffer.height = height;
    this.scale = width / this.simulator.L;
    this.imageData = this.backCtx.createImageData(width, height);
  }
}
