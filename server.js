const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const DATA_FILE = path.join(__dirname, 'bec_data.json');

let dataStore = {
  configs: [],
  vortexRecords: [],
  highScores: [],
  vortexTrajectories: {}
};

function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      dataStore = JSON.parse(raw);
    }
  } catch (err) {
    console.log('Using default data store');
  }
}

function saveData() {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(dataStore, null, 2));
  } catch (err) {
    console.error('Error saving data:', err);
  }
}

loadData();

app.post('/api/configs', (req, res) => {
  const { name, omega_x, omega_y, omega_z, rotation_freq, interaction_strength, temperature } = req.body;
  const config = {
    id: Date.now(),
    name: name || 'default',
    omega_x,
    omega_y,
    omega_z,
    rotation_freq,
    interaction_strength,
    temperature,
    created_at: new Date().toISOString()
  };
  dataStore.configs.unshift(config);
  saveData();
  res.json({ id: config.id });
});

app.get('/api/configs', (req, res) => {
  res.json(dataStore.configs.slice(0, 20));
});

app.post('/api/vortex-records', (req, res) => {
  const { config_id, timestamp, vortex_count, vortex_positions, total_energy, angular_momentum, score, vortices } = req.body;
  const record = {
    id: Date.now() + Math.random(),
    config_id,
    timestamp,
    vortex_count,
    vortex_positions,
    total_energy,
    angular_momentum,
    score,
    vortices: vortices || [],
    created_at: new Date().toISOString()
  };
  dataStore.vortexRecords.push(record);
  
  if (vortices && vortices.length > 0) {
    updateVortexTrajectories(config_id, timestamp, vortices);
  }
  
  if (dataStore.vortexRecords.length > 10000) {
    dataStore.vortexRecords = dataStore.vortexRecords.slice(-5000);
  }
  saveData();
  res.json({ id: record.id });
});

app.get('/api/vortex-records/:configId', (req, res) => {
  const configId = parseInt(req.params.configId);
  const records = dataStore.vortexRecords
    .filter(r => r.config_id === configId)
    .sort((a, b) => a.timestamp - b.timestamp);
  res.json(records);
});

app.get('/api/vortex-trajectories/:configId', (req, res) => {
  const configId = req.params.configId;
  const trajectories = dataStore.vortexTrajectories[configId] || {};
  res.json({ config_id: configId, trajectories });
});

app.get('/api/circulation-time-series/:configId', (req, res) => {
  const configId = parseInt(req.params.configId);
  const records = dataStore.vortexRecords
    .filter(r => r.config_id === configId)
    .sort((a, b) => a.timestamp - b.timestamp);
  
  const timeSeries = records.map(r => ({
    timestamp: r.timestamp,
    total_circulation: r.vortices ? r.vortices.reduce((sum, v) => sum + (v.charge || 0), 0) : 0,
    positive_vortices: r.vortices ? r.vortices.filter(v => (v.charge || 0) > 0).length : 0,
    negative_vortices: r.vortices ? r.vortices.filter(v => (v.charge || 0) < 0).length : 0,
    net_charge: r.vortices ? r.vortices.reduce((sum, v) => sum + (v.charge || 0), 0) : 0
  }));
  
  res.json({ config_id: configId, time_series: timeSeries });
});

function updateVortexTrajectories(configId, timestamp, vortices) {
  if (!dataStore.vortexTrajectories[configId]) {
    dataStore.vortexTrajectories[configId] = {};
  }
  
  const trajectories = dataStore.vortexTrajectories[configId];
  
  for (const vortex of vortices) {
    const vortexId = vortex.id || `${vortex.x.toFixed(2)}_${vortex.y.toFixed(2)}`;
    
    if (!trajectories[vortexId]) {
      trajectories[vortexId] = {
        id: vortexId,
        charge: vortex.charge || 0,
        positions: []
      };
    }
    
    trajectories[vortexId].positions.push({
      timestamp,
      x: vortex.x,
      y: vortex.y,
      vx: vortex.vx || 0,
      vy: vortex.vy || 0
    });
    
    if (trajectories[vortexId].positions.length > 1000) {
      trajectories[vortexId].positions = trajectories[vortexId].positions.slice(-500);
    }
  }
  
  const maxTrajectories = 100;
  const allIds = Object.keys(trajectories);
  if (allIds.length > maxTrajectories) {
    const sortedIds = allIds.sort((a, b) => {
      const aLast = trajectories[a].positions[trajectories[a].positions.length - 1]?.timestamp || 0;
      const bLast = trajectories[b].positions[trajectories[b].positions.length - 1]?.timestamp || 0;
      return bLast - aLast;
    });
    for (let i = maxTrajectories; i < sortedIds.length; i++) {
      delete trajectories[sortedIds[i]];
    }
  }
}

app.post('/api/high-scores', (req, res) => {
  const { player_name, score, vortex_count, duration } = req.body;
  const highScore = {
    id: Date.now(),
    player_name,
    score,
    vortex_count,
    duration,
    created_at: new Date().toISOString()
  };
  dataStore.highScores.push(highScore);
  dataStore.highScores.sort((a, b) => b.score - a.score);
  dataStore.highScores = dataStore.highScores.slice(0, 100);
  saveData();
  res.json({ id: highScore.id });
});

app.get('/api/high-scores', (req, res) => {
  res.json(dataStore.highScores.slice(0, 10));
});

app.post('/api/analyze-vortices', (req, res) => {
  const { density, phase, gridSize, physicalSize } = req.body;
  
  if (!density || !phase || !gridSize) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  
  const N = gridSize;
  const vortices = detectVortices(density, phase, N);
  
  const analysis = {
    vortex_count: vortices.length,
    vortices: vortices,
    lattice_order: calculateLatticeOrder(vortices),
    cluster_analysis: analyzeVortexClusters(vortices),
    statistics: calculateVortexStatistics(vortices, N, physicalSize || 20)
  };
  
  res.json(analysis);
});

app.get('/api/vortex-analysis/:configId', (req, res) => {
  const configId = parseInt(req.params.configId);
  const records = dataStore.vortexRecords
    .filter(r => r.config_id === configId)
    .sort((a, b) => a.timestamp - b.timestamp);
  
  if (records.length === 0) {
    return res.json({ analysis: [] });
  }
  
  const timeSeries = records.map(r => ({
    timestamp: r.timestamp,
    vortex_count: r.vortex_count,
    score: r.score,
    energy: r.total_energy,
    angular_momentum: r.angular_momentum
  }));
  
  const stats = {
    avg_vortices: timeSeries.reduce((s, r) => s + r.vortex_count, 0) / timeSeries.length,
    max_vortices: Math.max(...timeSeries.map(r => r.vortex_count)),
    min_vortices: Math.min(...timeSeries.map(r => r.vortex_count)),
    total_duration: records[records.length - 1].timestamp - records[0].timestamp,
    data_points: timeSeries.length
  };
  
  res.json({ time_series: timeSeries, statistics: stats });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', configs: dataStore.configs.length, records: dataStore.vortexRecords.length });
});

function detectVortices(density, phase, N) {
  const vortices = [];
  const threshold = 0.1;
  const minDist = 3;

  for (let j = 2; j < N - 2; j++) {
    for (let i = 2; i < N - 2; i++) {
      const idx = j * N + i;
      
      if (density[idx] > threshold) continue;

      let winding = 0;
      const corners = [
        [1, 0], [1, 1], [0, 1], [-1, 1],
        [-1, 0], [-1, -1], [0, -1], [1, -1]
      ];
      
      for (let k = 0; k < corners.length; k++) {
        const [dx1, dy1] = corners[k];
        const [dx2, dy2] = corners[(k + 1) % corners.length];
        
        const p1 = phase[(j + dy1) * N + (i + dx1)];
        const p2 = phase[(j + dy2) * N + (i + dx2)];
        
        let dp = p2 - p1;
        if (dp > Math.PI) dp -= 2 * Math.PI;
        if (dp < -Math.PI) dp += 2 * Math.PI;
        
        winding += dp;
      }
      
      const charge = Math.round(winding / (2 * Math.PI));
      
      if (Math.abs(charge) >= 1) {
        let tooClose = false;
        for (const v of vortices) {
          const dx = v.i - i;
          const dy = v.j - j;
          if (dx * dx + dy * dy < minDist * minDist) {
            tooClose = true;
            break;
          }
        }
        
        if (!tooClose) {
          vortices.push({
            i: i,
            j: j,
            x: i,
            y: j,
            charge: charge
          });
        }
      }
    }
  }
  
  return vortices;
}

function calculateLatticeOrder(vortices) {
  if (vortices.length < 4) return 1.0;
  
  let orderSum = 0;
  let count = 0;
  
  for (let i = 0; i < vortices.length; i++) {
    const v1 = vortices[i];
    const distances = [];
    
    for (let j = 0; j < vortices.length; j++) {
      if (i === j) continue;
      const v2 = vortices[j];
      const dx = v1.x - v2.x;
      const dy = v1.y - v2.y;
      distances.push({ dist: Math.sqrt(dx * dx + dy * dy), dx, dy });
    }
    
    distances.sort((a, b) => a.dist - b.dist);
    
    if (distances.length >= 6) {
      let angleSum = 0;
      for (let k = 0; k < 6; k++) {
        const angle = Math.atan2(distances[k].dy, distances[k].dx);
        angleSum += Math.cos(6 * angle);
      }
      orderSum += angleSum / 6;
      count++;
    }
  }
  
  return count > 0 ? Math.abs(orderSum / count) : 0;
}

function analyzeVortexClusters(vortices) {
  if (vortices.length === 0) return { clusters: [], max_cluster_size: 0 };
  
  const visited = new Set();
  const clusters = [];
  const clusterRadius = 5;
  
  for (let i = 0; i < vortices.length; i++) {
    if (visited.has(i)) continue;
    
    const cluster = [];
    const queue = [i];
    visited.add(i);
    
    while (queue.length > 0) {
      const idx = queue.shift();
      cluster.push(vortices[idx]);
      
      for (let j = 0; j < vortices.length; j++) {
        if (visited.has(j)) continue;
        
        const dx = vortices[idx].x - vortices[j].x;
        const dy = vortices[idx].y - vortices[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < clusterRadius) {
          visited.add(j);
          queue.push(j);
        }
      }
    }
    
    clusters.push(cluster);
  }
  
  return {
    clusters: clusters,
    cluster_count: clusters.length,
    max_cluster_size: Math.max(...clusters.map(c => c.length)),
    avg_cluster_size: clusters.reduce((s, c) => s + c.length, 0) / clusters.length
  };
}

function calculateVortexStatistics(vortices, N, L) {
  if (vortices.length === 0) {
    return { density: 0, spacing: 0, area_per_vortex: 0 };
  }
  
  const area = L * L;
  const density = vortices.length / area;
  
  let minDistSum = 0;
  for (let i = 0; i < vortices.length; i++) {
    let minDist = Infinity;
    for (let j = 0; j < vortices.length; j++) {
      if (i === j) continue;
      const dx = vortices[i].x - vortices[j].x;
      const dy = vortices[i].y - vortices[j].y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      minDist = Math.min(minDist, dist);
    }
    minDistSum += minDist;
  }
  
  return {
    density: density,
    avg_min_spacing: minDistSum / vortices.length,
    area_per_vortex: area / vortices.length,
    positive_charge: vortices.filter(v => v.charge > 0).length,
    negative_charge: vortices.filter(v => v.charge < 0).length
  };
}

app.listen(PORT, () => {
  console.log(`BEC Vortex Simulator server running on http://localhost:${PORT}`);
});
