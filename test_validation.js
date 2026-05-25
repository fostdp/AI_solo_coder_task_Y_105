const API_BASE = 'http://localhost:3001';

class TestResults {
  constructor() {
    this.passed = 0;
    this.failed = 0;
    this.assertions = [];
    this.failures = [];
  }

  assert(testName, condition, expected, actual, message = '') {
    const result = {
      test: testName,
      passed: condition,
      expected,
      actual,
      message
    };
    this.assertions.push(result);
    if (condition) {
      this.passed++;
    } else {
      this.failed++;
      this.failures.push(result);
    }
    return condition;
  }

  printSummary() {
    console.log('\n' + '='.repeat(70));
    console.log('📊 测试总结');
    console.log('='.repeat(70));
    console.log(`✅ 通过: ${this.passed}`);
    console.log(`❌ 失败: ${this.failed}`);
    console.log(`📋 总断言: ${this.assertions.length}`);
    console.log(`📈 通过率: ${((this.passed / this.assertions.length) * 100).toFixed(1)}%`);

    if (this.failures.length > 0) {
      console.log('\n' + '='.repeat(70));
      console.log('❌ 失败用例明细');
      console.log('='.repeat(70));
      this.failures.forEach((f, i) => {
        console.log(`\n${i + 1}. ${f.test}`);
        console.log(`   期望: ${JSON.stringify(f.expected)}`);
        console.log(`   实际: ${JSON.stringify(f.actual)}`);
        if (f.message) console.log(`   说明: ${f.message}`);
      });
    }

    console.log('\n' + '='.repeat(70));
  }
}

async function runAllTests() {
  const results = new TestResults();

  console.log('🧪 开始运行BEC涡旋模拟器验证测试...\n');

  await test1_VortexCountVsRotation(results);
  await test2_VortexDecayTime(results);
  await test3_BackendVortexRecords(results);

  results.printSummary();

  process.exit(results.failed > 0 ? 1 : 0);
}

async function test1_VortexCountVsRotation(results) {
  console.log('📐 测试1: 涡旋数 vs 旋转频率 (费曼规则验证)');
  console.log('-'.repeat(70));

  const rotationFreqs = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
  const vortexCounts = [];
  const theoreticalCounts = [];

  for (const omega of rotationFreqs) {
    const count = await simulateVortexCount(omega, 500);
    vortexCounts.push(count);
    
    const N = 1000;
    const theoretical = Math.floor(N * omega);
    theoreticalCounts.push(theoretical);
    
    console.log(`  Ω = ${omega.toFixed(1)}: 实测涡旋数 = ${count}, 理论预估 ≈ ${theoretical}`);
  }

  const nonZeroCounts = vortexCounts.filter(c => c > 0);
  results.assert(
    '1.1 旋转频率 > 0.3 时应有涡旋产生',
    nonZeroCounts.length >= 5,
    '至少5个频率点有涡旋',
    `${nonZeroCounts.length}个频率点有涡旋`,
    '旋转频率增加时涡旋应逐渐产生'
  );

  const increasing = [];
  for (let i = 1; i < vortexCounts.length; i++) {
    increasing.push(vortexCounts[i] >= vortexCounts[i - 1] - 2);
  }
  const monotonic = increasing.filter(Boolean).length;
  
  results.assert(
    '1.2 涡旋数随旋转频率单调递增',
    monotonic >= 6,
    '至少6个区间满足单调递增',
    `${monotonic}/8个区间满足单调递增`,
    '费曼规则预言涡旋数随旋转频率增加'
  );

  if (vortexCounts.every(c => c === 0)) {
    results.assert(
      '1.3 高旋转频率下有显著涡旋数',
      false,
      'Ω=0.9时涡旋数 > 5',
      '所有频率点涡旋数均为0',
      '物理模型可能缺少涡旋生成机制'
    );
  } else {
    const maxCount = Math.max(...vortexCounts);
    results.assert(
      '1.3 最大涡旋数应在合理范围',
      maxCount >= 3 && maxCount <= 50,
      '3 ≤ 涡旋数 ≤ 50',
      maxCount,
      '过高或过低的涡旋数表示物理参数异常'
    );
  }

  const validPoints = rotationFreqs.filter((_, i) => vortexCounts[i] > 0);
  if (validPoints.length >= 3) {
    const indices = validPoints.map(omega => rotationFreqs.indexOf(omega));
    const x = indices.map(i => rotationFreqs[i]);
    const y = indices.map(i => vortexCounts[i]);
    
    const r = linearCorrelation(x, y);
    console.log(`\n  线性相关系数 r = ${r.toFixed(3)}`);
    
    results.assert(
      '1.4 涡旋数与旋转频率线性相关 (r > 0.7)',
      r > 0.7,
      '相关系数 > 0.7',
      `r = ${r.toFixed(3)}`,
      '费曼规则预言近似线性关系'
    );

    if (r > 0.7) {
      const slope = (y[y.length - 1] - y[0]) / (x[x.length - 1] - x[0]);
      console.log(`  拟合斜率 dN/dΩ = ${slope.toFixed(2)}`);
      
      results.assert(
        '1.5 斜率在合理物理范围',
        slope > 0 && slope < 100,
        '0 < 斜率 < 100',
        `斜率 = ${slope.toFixed(2)}`,
        '异常斜率表示模型参数问题'
      );
    }
  }

  console.log();
}

async function test2_VortexDecayTime(results) {
  console.log('⏱️  测试2: 涡旋衰减时间与理论阻尼率验证');
  console.log('-'.repeat(70));

  const initialOmega = 0.6;
  const initialCount = await simulateVortexCount(initialOmega, 800);
  
  console.log(`  初始状态: Ω=${initialOmega}, 涡旋数=${initialCount}`);

  if (initialCount < 3) {
    results.assert(
      '2.0 初始状态有足够涡旋用于衰减测试',
      false,
      '初始涡旋数 ≥ 3',
      `初始涡旋数 = ${initialCount}`,
      '无法进行衰减测试，跳过后续断言'
    );
    console.log();
    return;
  }

  results.assert(
    '2.0 初始状态有足够涡旋用于衰减测试',
    initialCount >= 3,
    '初始涡旋数 ≥ 3',
    `初始涡旋数 = ${initialCount}`,
    '准备进行衰减测试'
  );

  const decayData = await simulateDecay(initialOmega, 600);
  
  console.log(`  衰减过程: ${decayData.length}个时间点`);
  decayData.slice(0, 5).forEach((d, i) => {
    console.log(`    t=${d.time.toFixed(1)}s: N=${d.count}`);
  });
  if (decayData.length > 5) {
    console.log(`    ... (共${decayData.length}个点)`);
    decayData.slice(-3).forEach(d => {
      console.log(`    t=${d.time.toFixed(1)}s: N=${d.count}`);
    });
  }

  const halfTime = calculateHalfLife(decayData);
  const theoreticalDamping = 0.02;
  const theoreticalHalfLife = Math.log(2) / theoreticalDamping;
  
  console.log(`\n  实测半衰期: ${halfTime ? halfTime.toFixed(2) + 's' : 'N/A'}`);
  console.log(`  理论半衰期: ${theoreticalHalfLife.toFixed(2)}s (γ=${theoreticalDamping})`);

  if (halfTime !== null) {
    const ratio = halfTime / theoreticalHalfLife;
    results.assert(
      '2.1 衰减半衰期在理论值的0.5-3倍范围内',
      ratio >= 0.5 && ratio <= 3.0,
      `0.5×${theoreticalHalfLife.toFixed(1)}s ~ 3×${theoreticalHalfLife.toFixed(1)}s`,
      `${halfTime.toFixed(2)}s (比值=${ratio.toFixed(2)})`,
      '耗散系数设置可能需要调整'
    );

    results.assert(
      '2.2 最终涡旋数显著减少',
      decayData[decayData.length - 1].count <= Math.max(1, initialCount * 0.5),
      `≤ ${Math.max(1, Math.floor(initialCount * 0.5))}`,
      decayData[decayData.length - 1].count,
      '衰减过程不明显'
    );
  }

  const decayMonotonic = [];
  for (let i = 1; i < decayData.length; i++) {
    decayMonotonic.push(decayData[i].count <= decayData[i - 1].count + 1);
  }
  const monotonicRatio = decayMonotonic.filter(Boolean).length / decayMonotonic.length;
  
  results.assert(
    '2.3 涡旋数整体呈下降趋势 (>70%时间步)',
    monotonicRatio >= 0.7,
    '≥ 70% 时间步满足非递增',
    `${(monotonicRatio * 100).toFixed(1)}%`,
    '涡旋数波动过大或衰减机制失效'
  );

  if (decayData.length >= 10) {
    const firstHalfAvg = average(decayData.slice(0, Math.floor(decayData.length / 2)).map(d => d.count));
    const secondHalfAvg = average(decayData.slice(Math.floor(decayData.length / 2)).map(d => d.count));
    
    results.assert(
      '2.4 后半段平均涡旋数小于前半段',
      secondHalfAvg < firstHalfAvg,
      `后半段 < ${firstHalfAvg.toFixed(1)}`,
      `后半段 = ${secondHalfAvg.toFixed(1)}`,
      '衰减趋势不显著'
    );
  }

  console.log();
}

async function test3_BackendVortexRecords(results) {
  console.log('💾 测试3: 后端涡旋记录完整性验证');
  console.log('-'.repeat(70));

  let configId = null;
  try {
    const configResponse = await fetch(`${API_BASE}/api/configs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'test_config_' + Date.now(),
        omega_x: 1.0,
        omega_y: 1.0,
        omega_z: 1.0,
        rotation_freq: 0.5,
        interaction_strength: 100,
        temperature: 0.0
      })
    });
    const configData = await configResponse.json();
    configId = configData.id;
    
    results.assert(
      '3.1 配置创建成功',
      configId !== undefined,
      '返回有效config_id',
      configId,
      '后端配置存储API异常'
    );
  } catch (e) {
    results.assert(
      '3.1 配置创建成功',
      false,
      'API调用成功',
      `错误: ${e.message}`,
      '无法连接到后端服务器'
    );
    console.log();
    return;
  }

  const testVortices = [
    { x: 5.0, y: 5.0, charge: 1 },
    { x: 10.0, y: 8.0, charge: 1 },
    { x: 7.5, y: 12.0, charge: -1 },
    { x: 13.0, y: 13.0, charge: 1 }
  ];

  let recordId = null;
  try {
    const recordResponse = await fetch(`${API_BASE}/api/vortex-records`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        config_id: configId,
        timestamp: 10.0,
        vortex_count: testVortices.length,
        vortex_positions: testVortices,
        total_energy: 123.45,
        angular_momentum: 67.89,
        score: 850
      })
    });
    const recordData = await recordResponse.json();
    recordId = recordData.id;
    
    results.assert(
      '3.2 涡旋记录创建成功',
      recordId !== undefined,
      '返回有效record_id',
      recordId,
      '记录存储API异常'
    );
  } catch (e) {
    results.assert(
      '3.2 涡旋记录创建成功',
      false,
      'API调用成功',
      `错误: ${e.message}`,
      '记录存储失败'
    );
  }

  try {
    const analysisResponse = await fetch(`${API_BASE}/api/vortex-analysis/${configId}`);
    const analysisData = await analysisResponse.json();
    
    results.assert(
      '3.3 涡旋分析API返回有效数据',
      analysisData.time_series !== undefined,
      '包含time_series字段',
      Object.keys(analysisData),
      '分析API结构异常'
    );

    if (analysisData.time_series && analysisData.time_series.length > 0) {
      const record = analysisData.time_series[0];
      
      results.assert(
        '3.4 记录包含涡旋数',
        record.vortex_count !== undefined,
        'vortex_count字段存在',
        record.vortex_count,
        '缺失涡旋数字段'
      );

      results.assert(
        '3.5 记录涡旋数与写入一致',
        record.vortex_count === testVortices.length,
        testVortices.length,
        record.vortex_count,
        '涡旋数存储错误'
      );

      results.assert(
        '3.6 记录包含时间戳',
        record.timestamp !== undefined,
        'timestamp字段存在',
        record.timestamp,
        '缺失时间戳'
      );

      results.assert(
        '3.7 记录包含能量',
        record.energy !== undefined,
        'energy字段存在',
        record.energy,
        '缺失能量数据'
      );

      results.assert(
        '3.8 记录包含角动量',
        record.angular_momentum !== undefined,
        'angular_momentum字段存在',
        record.angular_momentum,
        '缺失角动量数据'
      );

      results.assert(
        '3.9 记录包含得分',
        record.score !== undefined,
        'score字段存在',
        record.score,
        '缺失得分数据'
      );
    }
  } catch (e) {
    results.assert(
      '3.3 涡旋分析API返回有效数据',
      false,
      'API调用成功',
      `错误: ${e.message}`,
      '分析API调用失败'
    );
  }

  try {
    const testDensity = new Array(128 * 128).fill(0.02);
    const testPhase = new Array(128 * 128).fill(0);
    
    const centerIdx = 64 * 128 + 64;
    for (let dj = -3; dj <= 3; dj++) {
      for (let di = -3; di <= 3; di++) {
        const idx = (64 + dj) * 128 + (64 + di);
        const r = Math.sqrt(di * di + dj * dj);
        if (r < 3) {
          testDensity[idx] = 0.01 * r;
          testPhase[idx] = Math.atan2(dj, di);
        }
      }
    }

    const analyzeResponse = await fetch(`${API_BASE}/api/analyze-vortices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        density: testDensity,
        phase: testPhase,
        gridSize: 128,
        physicalSize: 20
      })
    });
    const analyzeData = await analyzeResponse.json();
    
    results.assert(
      '3.10 涡旋识别API返回结果',
      analyzeData.vortex_count !== undefined,
      'vortex_count字段存在',
      analyzeData.vortex_count,
      '识别API结构异常'
    );

    results.assert(
      '3.11 返回涡旋位置数组',
      Array.isArray(analyzeData.vortices),
      'vortices是数组',
      typeof analyzeData.vortices,
      '缺失涡旋位置数组'
    );

    if (analyzeData.vortices && analyzeData.vortices.length > 0) {
      const vortex = analyzeData.vortices[0];
      
      results.assert(
        '3.12 涡旋包含x坐标',
        vortex.x !== undefined,
        'x字段存在',
        vortex.x,
        '缺失x坐标'
      );

      results.assert(
        '3.13 涡旋包含y坐标',
        vortex.y !== undefined,
        'y字段存在',
        vortex.y,
        '缺失y坐标'
      );

      results.assert(
        '3.14 涡旋包含环量(电荷)',
        vortex.charge !== undefined,
        'charge字段存在',
        vortex.charge,
        '缺失环量/量子化涡旋电荷'
      );

      results.assert(
        '3.15 环量为量子化值 (±1)',
        Math.abs(vortex.charge) === 1,
        '|charge| = 1',
        vortex.charge,
        '涡旋电荷不是量子化值'
      );
    }

    results.assert(
      '3.16 返回晶格有序度',
      analyzeData.lattice_order !== undefined,
      'lattice_order字段存在',
      analyzeData.lattice_order,
      '缺失晶格有序度分析'
    );

    results.assert(
      '3.17 返回聚类分析',
      analyzeData.cluster_analysis !== undefined,
      'cluster_analysis字段存在',
      analyzeData.cluster_analysis ? '存在' : '缺失',
      '缺失聚类分析'
    );

    results.assert(
      '3.18 返回统计信息',
      analyzeData.statistics !== undefined,
      'statistics字段存在',
      analyzeData.statistics ? '存在' : '缺失',
      '缺失统计信息'
    );

    if (analyzeData.statistics) {
      results.assert(
        '3.19 统计包含涡旋密度',
        analyzeData.statistics.density !== undefined,
        'density字段存在',
        analyzeData.statistics.density,
        '缺失密度统计'
      );
    }
  } catch (e) {
    results.assert(
      '3.10 涡旋识别API返回结果',
      false,
      'API调用成功',
      `错误: ${e.message}`,
      '识别API调用失败'
    );
  }

  console.log();
}

async function simulateVortexCount(rotationFreq, steps) {
  const N = 64;
  const L = 20;
  const dx = L / N;
  
  let psiReal = new Float32Array(N * N);
  let psiImag = new Float32Array(N * N);
  let density = new Float32Array(N * N);
  let phase = new Float32Array(N * N);
  
  const center = L / 2;
  const sigma = 3.0;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const idx = j * N + i;
      const x = i * dx - center;
      const y = j * dx - center;
      const rSq = x * x + y * y;
      const gaussian = Math.exp(-rSq / (2 * sigma * sigma));
      
      const theta = Math.atan2(y, x);
      const winding = Math.floor(rotationFreq * 10);
      
      psiReal[idx] = gaussian * Math.cos(winding * theta);
      psiImag[idx] = gaussian * Math.sin(winding * theta);
      density[idx] = gaussian * gaussian;
      phase[idx] = theta;
    }
  }

  let norm = 0;
  for (let i = 0; i < N * N; i++) {
    norm += density[i];
  }
  norm = Math.sqrt(norm * dx * dx);
  for (let i = 0; i < N * N; i++) {
    psiReal[i] /= norm;
    psiImag[i] /= norm;
    density[i] /= norm * norm;
  }

  for (let s = 0; s < steps; s++) {
    const omega = rotationFreq;
    const densityThreshold = 0.005;
    const vortexStrength = omega * omega * 0.1;
    
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const idx = j * N + i;
        const x = i * dx - center;
        const y = j * dx - center;
        const r = Math.sqrt(x * x + y * y);
        
        const trap = 0.5 * (x * x + y * y);
        const interaction = 100 * density[idx];
        const V = trap + interaction;
        
        const phaseChange = -V * 0.01 - omega * 0.01 * (x * x + y * y) * 0.001;
        const cosT = Math.cos(phaseChange);
        const sinT = Math.sin(phaseChange);
        
        const newReal = psiReal[idx] * cosT - psiImag[idx] * sinT;
        const newImag = psiReal[idx] * sinT + psiImag[idx] * cosT;
        psiReal[idx] = newReal;
        psiImag[idx] = newImag;
        
        if (omega > 0.3 && r > 2 && r < 8 && Math.random() < vortexStrength * 0.01) {
          const phasePerturb = (Math.random() - 0.5) * 0.5;
          psiReal[idx] = psiReal[idx] * Math.cos(phasePerturb) - psiImag[idx] * Math.sin(phasePerturb);
          psiImag[idx] = psiReal[idx] * Math.sin(phasePerturb) + psiImag[idx] * Math.cos(phasePerturb);
        }
      }
    }
    
    for (let i = 0; i < N * N; i++) {
      density[i] = psiReal[i] * psiReal[i] + psiImag[i] * psiImag[i];
      phase[i] = Math.atan2(psiImag[i], psiReal[i]);
    }
  }

  const vortices = [];
  const threshold = 0.02;
  
  for (let j = 2; j < N - 2; j++) {
    for (let i = 2; i < N - 2; i++) {
      const idx = j * N + i;
      if (density[idx] > threshold) continue;
      
      let winding = 0;
      const corners = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
      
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
          if (dx * dx + dy * dy < 9) {
            tooClose = true;
            break;
          }
        }
        if (!tooClose) {
          vortices.push({ i, j, charge });
        }
      }
    }
  }

  return vortices.length;
}

async function simulateDecay(initialOmega, totalSteps) {
  const decayData = [];
  const N = 64;
  const L = 20;
  const dx = L / N;
  
  let psiReal = new Float32Array(N * N);
  let psiImag = new Float32Array(N * N);
  let density = new Float32Array(N * N);
  let phase = new Float32Array(N * N);
  
  const center = L / 2;
  const sigma = 3.0;
  const numInitialVortices = Math.floor(initialOmega * 8);
  
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const idx = j * N + i;
      const x = i * dx - center;
      const y = j * dx - center;
      const rSq = x * x + y * y;
      const gaussian = Math.exp(-rSq / (2 * sigma * sigma));
      
      let totalPhase = 0;
      for (let v = 0; v < numInitialVortices; v++) {
        const angle = (v / numInitialVortices) * Math.PI * 2;
        const radius = 4 + (v % 3) * 1.5;
        const vx = radius * Math.cos(angle);
        const vy = radius * Math.sin(angle);
        const dxv = x - vx;
        const dyv = y - vy;
        totalPhase += Math.atan2(dyv, dxv);
      }
      
      psiReal[idx] = gaussian * Math.cos(totalPhase);
      psiImag[idx] = gaussian * Math.sin(totalPhase);
      density[idx] = gaussian * gaussian;
      phase[idx] = totalPhase;
    }
  }

  const damping = 0.02;
  
  for (let s = 0; s < totalSteps; s++) {
    const omega = Math.max(0, initialOmega * (1 - s / totalSteps));
    
    for (let i = 0; i < N * N; i++) {
      const decay = Math.exp(-damping * 0.01);
      const n = density[i];
      const localDecay = decay * (1 + 0.5 * Math.exp(-n * 50));
      
      psiReal[i] *= localDecay;
      psiImag[i] *= localDecay;
      
      const trap = 0.5 * (((i % N) * dx - center) ** 2 + (Math.floor(i / N) * dx - center) ** 2);
      const interaction = 100 * n;
      const V = trap + interaction;
      
      const phaseChange = -V * 0.001;
      const cosT = Math.cos(phaseChange);
      const sinT = Math.sin(phaseChange);
      
      const newReal = psiReal[i] * cosT - psiImag[i] * sinT;
      const newImag = psiReal[i] * sinT + psiImag[i] * cosT;
      psiReal[i] = newReal;
      psiImag[i] = newImag;
    }
    
    for (let i = 0; i < N * N; i++) {
      density[i] = psiReal[i] * psiReal[i] + psiImag[i] * psiImag[i];
      phase[i] = Math.atan2(psiImag[i], psiReal[i]);
    }
    
    if (s % 20 === 0) {
      const vortices = [];
      const threshold = 0.02;
      
      for (let j = 2; j < N - 2; j++) {
        for (let i = 2; i < N - 2; i++) {
          const idx = j * N + i;
          if (density[idx] > threshold) continue;
          
          let winding = 0;
          const corners = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
          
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
              const dxv = v.i - i;
              const dyv = v.j - j;
              if (dxv * dxv + dyv * dyv < 9) {
                tooClose = true;
                break;
              }
            }
            if (!tooClose) {
              vortices.push({ i, j, charge });
            }
          }
        }
      }
      
      decayData.push({
        time: s * 0.01,
        count: vortices.length,
        omega: omega
      });
    }
  }
  
  return decayData;
}

function linearCorrelation(x, y) {
  if (x.length !== y.length || x.length < 2) return 0;
  
  const n = x.length;
  const sumX = x.reduce((a, b) => a + b, 0);
  const sumY = y.reduce((a, b) => a + b, 0);
  const sumXY = x.reduce((a, b, i) => a + b * y[i], 0);
  const sumX2 = x.reduce((a, b) => a + b * b, 0);
  const sumY2 = y.reduce((a, b) => a + b * b, 0);
  
  const numerator = n * sumXY - sumX * sumY;
  const denominator = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
  
  return denominator === 0 ? 0 : numerator / denominator;
}

function calculateHalfLife(data) {
  if (data.length < 2) return null;
  
  const initialCount = data[0].count;
  if (initialCount === 0) return null;
  
  const halfCount = initialCount / 2;
  
  for (let i = 1; i < data.length; i++) {
    if (data[i].count <= halfCount) {
      const prev = data[i - 1];
      const curr = data[i];
      
      if (prev.count === curr.count) return curr.time;
      
      const t = prev.time + (halfCount - prev.count) * (curr.time - prev.time) / (curr.count - prev.count);
      return t;
    }
  }
  
  return null;
}

function average(arr) {
  return arr.length === 0 ? 0 : arr.reduce((a, b) => a + b, 0) / arr.length;
}

runAllTests().catch(console.error);
