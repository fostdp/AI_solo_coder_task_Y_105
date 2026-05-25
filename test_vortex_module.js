const fs = require('fs');

const VortexTracker = require('./public/vortex_tracker.js').VortexTracker;
const Vortex = require('./public/vortex_tracker.js').Vortex;
const VortexInteraction = require('./public/vortex_tracker.js').VortexInteraction;

console.log('🧪 涡旋追踪模块物理正确性验证测试\n');

let passed = 0;
let failed = 0;
const failures = [];

function assert(testName, condition, expected, actual, message = '') {
  if (condition) {
    passed++;
    console.log(`✅ ${testName}`);
  } else {
    failed++;
    failures.push({ test: testName, expected, actual, message });
    console.log(`❌ ${testName}`);
    console.log(`   期望: ${expected}`);
    console.log(`   实际: ${actual}`);
    if (message) console.log(`   说明: ${message}`);
  }
}

console.log('📐 测试1: 涡旋类基本功能');
console.log('-'.repeat(50));

const v1 = new Vortex(5, 5, 1);
assert('1.1 涡旋创建成功', v1.x === 5 && v1.y === 5, 'x=5, y=5', `x=${v1.x}, y=${v1.y}`);
assert('1.2 电荷正确设置', v1.charge === 1, 'charge=1', `charge=${v1.charge}`);
assert('1.3 初始速度为零', v1.vx === 0 && v1.vy === 0, 'vx=0, vy=0', `vx=${v1.vx}, vy=${v1.vy}`);
assert('1.4 有唯一ID', v1.id !== undefined && v1.id.length > 0, 'id存在', `id=${v1.id}`);

v1.updatePosition(0.1);
assert('1.5 位置更新正确', v1.x === 5 && v1.y === 5, 'x=5, y=5 (静止)', `x=${v1.x}, y=${v1.y}`);

v1.vx = 1;
v1.vy = 2;
v1.updatePosition(0.5);
assert('1.6 速度影响位置', Math.abs(v1.x - 5.5) < 0.001 && Math.abs(v1.y - 6) < 0.001, 
  'x=5.5, y=6', `x=${v1.x.toFixed(2)}, y=${v1.y.toFixed(2)}`);

const v2 = new Vortex(8, 9, -1);
const dist = v1.distanceTo(v2);
const expectedDist = Math.sqrt((5.5 - 8) ** 2 + (6 - 9) ** 2);
assert('1.7 距离计算正确', Math.abs(dist - expectedDist) < 0.001, 
  `dist=${expectedDist.toFixed(3)}`, `dist=${dist.toFixed(3)}`);

const phase = v1.getPhase(6, 6);
const expectedPhase = Math.atan2(0, 0.5);
assert('1.8 相位计算正确', Math.abs(phase - expectedPhase) < 0.001,
  `phase=${expectedPhase.toFixed(3)}`, `phase=${phase.toFixed(3)}`);

console.log();
console.log('⚡ 测试2: 涡旋相互作用势');
console.log('-'.repeat(50));

const interaction = new VortexInteraction(20, 0.8);

const v3 = new Vortex(5, 5, 1);
const v4 = new Vortex(8, 5, 1);
const forceSame = interaction.calculateForce(v3, v4);
assert('2.1 同号涡旋相互排斥', forceSame.fy > 0, 'fy > 0 (向上排斥)', `fy=${forceSame.fy.toFixed(4)}`);

const v5 = new Vortex(5, 5, 1);
const v6 = new Vortex(8, 5, -1);
const forceOpp = interaction.calculateForce(v5, v6);
assert('2.2 异号涡旋相互吸引', forceOpp.fy < 0, 'fy < 0 (向下吸引)', `fy=${forceOpp.fy.toFixed(4)}`);

const forceMagnitude1 = Math.sqrt(forceSame.fx ** 2 + forceSame.fy ** 2);
const v7 = new Vortex(5, 5, 1);
const v8 = new Vortex(12, 5, 1);
const forceFar = interaction.calculateForce(v7, v8);
const forceMagnitude2 = Math.sqrt(forceFar.fx ** 2 + forceFar.fy ** 2);
assert('2.3 力随距离衰减', forceMagnitude2 < forceMagnitude1, 
  '远距离力 < 近距离力', `${forceMagnitude2.toFixed(4)} < ${forceMagnitude1.toFixed(4)}`);

const magnus = interaction.calculateMagnusForce(v3, { vx: 1, vy: 0 });
assert('2.4 马格努斯力存在', Math.abs(magnus.fx) + Math.abs(magnus.fy) > 0, 
  '力不为零', `fx=${magnus.fx.toFixed(4)}, fy=${magnus.fy.toFixed(4)}`);

console.log();
console.log('🔗 测试3: 再连接与湮灭');
console.log('-'.repeat(50));

const v9 = new Vortex(5, 5, 1);
const v10 = new Vortex(5.5, 5, -1);
assert('3.1 异号涡旋可湮灭', interaction.checkAnnihilation(v9, v10), true, 
  interaction.checkAnnihilation(v9, v10), '距离 < 湮灭阈值');

const v11 = new Vortex(5, 5, 1);
const v12 = new Vortex(10, 5, -1);
assert('3.2 远距离不湮灭', !interaction.checkAnnihilation(v11, v12), false,
  interaction.checkAnnihilation(v11, v12), '距离 > 湮灭阈值');

const result = interaction.performAnnihilation(v9, v10);
assert('3.3 湮灭产生声脉冲', result.annihilated && result.soundPulse, 
  'annihilated=true, 有soundPulse', `annihilated=${result.annihilated}, pulse=${!!result.soundPulse}`);
assert('3.4 声脉冲有能量', result.soundPulse.amplitude > 0,
  'amplitude > 0', `amplitude=${result.soundPulse.amplitude.toFixed(4)}`);

const v13 = new Vortex(5, 5, 1);
const v14 = new Vortex(5.8, 5, -1);
assert('3.5 可再连接检测', interaction.checkReconnection(v13, v14), true,
  interaction.checkReconnection(v13, v14), '距离 < 再连接阈值');

const reconnected = interaction.performReconnection(v13, v14);
assert('3.6 再连接产生2个新涡旋', reconnected.length === 2, '2个涡旋', `${reconnected.length}个涡旋`);
assert('3.7 新涡旋电荷守恒', reconnected[0].charge + reconnected[1].charge === 0,
  '总电荷=0', `总电荷=${reconnected[0].charge + reconnected[1].charge}`);

console.log();
console.log('🎯 测试4: 涡旋追踪器');
console.log('-'.repeat(50));

const tracker = new VortexTracker(64, 20);
tracker.detectionThreshold = 0.01;
assert('4.1 追踪器创建成功', tracker.N === 64 && tracker.L === 20,
  'N=64, L=20', `N=${tracker.N}, L=${tracker.L}`);
assert('4.2 初始无涡旋', tracker.vortices.length === 0, '0个涡旋', `${tracker.vortices.length}个涡旋`);

const testDensity = new Float32Array(64 * 64).fill(0.02);
const testPhase = new Float32Array(64 * 64).fill(0);

const cx = 32, cy = 32;
for (let dj = -8; dj <= 8; dj++) {
  for (let di = -8; di <= 8; di++) {
    const r = Math.sqrt(di * di + dj * dj);
    if (r < 8 && r > 0.5) {
      testDensity[(cy + dj) * 64 + (cx + di)] = 0.002 * r;
      testPhase[(cy + dj) * 64 + (cx + di)] = Math.atan2(dj, di);
    } else if (r <= 0.5) {
      testDensity[(cy + dj) * 64 + (cx + di)] = 0;
      testPhase[(cy + dj) * 64 + (cx + di)] = 0;
    }
  }
}

const detected = tracker.detectFromWavefunction(null, null, testDensity, testPhase);
assert('4.3 能检测涡旋', detected.length >= 1, '≥1个涡旋', `${detected.length}个涡旋`);
if (detected.length > 0) {
  assert('4.4 涡旋位置正确', Math.abs(detected[0].i - cx) <= 2 && Math.abs(detected[0].j - cy) <= 2,
    `i≈${cx}, j≈${cy}`, `i=${detected[0].i}, j=${detected[0].j}`);
  assert('4.5 涡旋电荷正确', Math.abs(detected[0].charge) === 1,
    '|charge|=1', `charge=${detected[0].charge}`);
}

tracker.updateTracking(detected, 0.01);
assert('4.6 追踪更新成功', tracker.vortices.length === detected.length,
  `${detected.length}个涡旋`, `${tracker.vortices.length}个涡旋`);

for (let i = 0; i < 100; i++) {
  tracker.updateDynamics(0.01);
}
assert('4.7 动力学更新不崩溃', true, '无错误', '执行成功');

const stats = tracker.getStatistics();
assert('4.8 统计信息完整', 
  stats.count !== undefined && stats.positive !== undefined && stats.energy !== undefined,
  'count, positive, energy 存在',
  `keys=${Object.keys(stats).join(', ')}`);

console.log();
console.log('📊 测试5: 物理量计算');
console.log('-'.repeat(50));

const tracker2 = new VortexTracker(64, 20);
const v15 = new Vortex(8, 10, 1);
const v16 = new Vortex(12, 10, -1);
tracker2.vortices.push(v15, v16);

const energy = tracker2.getTotalEnergy();
assert('5.1 异号涡旋对能量为负', energy < 0, 'E < 0', `E=${energy.toFixed(4)}`);

const tracker3 = new VortexTracker(64, 20);
const v17 = new Vortex(8, 10, 1);
const v18 = new Vortex(12, 10, 1);
tracker3.vortices.push(v17, v18);
const energySame = tracker3.getTotalEnergy();
assert('5.2 同号涡旋对能量为正', energySame > 0, 'E > 0', `E=${energySame.toFixed(4)}`);

const Lz = tracker2.getAngularMomentum();
assert('5.3 角动量计算', true, '计算成功', `Lz=${Lz.toFixed(4)}`);

console.log();
console.log('🌡️ 测试6: 声脉冲传播');
console.log('-'.repeat(50));

const tracker4 = new VortexTracker(64, 20);
tracker4.soundPulses.push({
  x: 10, y: 10, amplitude: 0.1, width: 1, lifetime: 0
});

const initialAmplitude = tracker4.soundPulses[0].amplitude;
for (let i = 0; i < 10; i++) {
  tracker4.updateSoundPulses(0.1);
}
assert('6.1 声脉冲衰减', tracker4.soundPulses[0].amplitude < initialAmplitude,
  'amplitude减小', `${tracker4.soundPulses[0].amplitude.toFixed(4)} < ${initialAmplitude.toFixed(4)}`);
assert('6.2 声脉冲扩散', tracker4.soundPulses[0].width > 1,
  'width增大', `width=${tracker4.soundPulses[0].width.toFixed(4)}`);
assert('6.3 寿命增加', tracker4.soundPulses[0].lifetime > 0,
  'lifetime > 0', `lifetime=${tracker4.soundPulses[0].lifetime.toFixed(1)}`);

for (let i = 0; i < 100; i++) {
  tracker4.updateSoundPulses(0.1);
}
assert('6.4 声脉冲最终消失', tracker4.soundPulses.length === 0,
  '0个脉冲', `${tracker4.soundPulses.length}个脉冲`);

console.log();
console.log('='.repeat(50));
console.log('📊 测试总结');
console.log('='.repeat(50));
console.log(`✅ 通过: ${passed}`);
console.log(`❌ 失败: ${failed}`);
console.log(`📈 通过率: ${((passed / (passed + failed)) * 100).toFixed(1)}%`);

if (failures.length > 0) {
  console.log('\n❌ 失败用例:');
  failures.forEach((f, i) => {
    console.log(`${i + 1}. ${f.test}`);
  });
  process.exit(1);
} else {
  console.log('\n🎉 所有测试通过!');
  process.exit(0);
}
