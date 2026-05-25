# 玻色-爱因斯坦凝聚涡旋模拟器 (BEC Vortex Simulator)

一个基于Web的交互式玻色-爱因斯坦凝聚（BEC）涡旋动力学模拟器，使用Gross-Pitaevskii方程（GPE）进行数值求解。

## ✨ 功能特性

- **实时物理模拟**：基于Gross-Pitaevskii方程的二维BEC演化
- **涡旋动力学**：量子化涡旋的成核、运动、相互作用和湮灭
- **交互式控制**：鼠标搅拌凝聚体，调节旋转阱频率
- **可视化**：密度+相位彩色映射，涡旋位置实时标记
- **双重缓冲渲染**：无闪烁流畅动画
- **数据持久化**：后端存储阱参数、涡旋分布和轨迹记录
- **Docker部署**：一键容器化部署

## 🚀 快速开始

### 本地运行

```bash
# 安装依赖
npm install

# 启动开发服务器
npm start
```

访问 http://localhost:3001

### Docker 部署

```bash
# 构建并启动容器
docker-compose up -d

# 查看日志
docker-compose logs -f

# 停止服务
docker-compose down
```

## 🧪 物理模型

### Gross-Pitaevskii 方程

系统使用无量纲化的GPE方程描述BEC波函数 $\psi(\mathbf{r}, t)$ 的演化：

$$
i\hbar\frac{\partial\psi}{\partial t} = \left[-\frac{\hbar^2}{2m}\nabla^2 + V(\mathbf{r}) + g|\psi|^2\right]\psi
$$

其中：
- $V(\mathbf{r}) = \frac{1}{2}m\omega_\perp^2(x^2 + y^2)$ - 谐振子阱势
- $g = \frac{4\pi\hbar^2 a_s}{m}$ - 接触相互作用耦合常数
- $a_s$ - s波散射长度

### 数值方法

使用**分裂步傅里叶方法**（Split-Step Fourier Method）求解：

1. **实空间演化**（半个时间步）：应用势和相互作用项
2. **动量空间演化**（完整时间步）：应用动能项
3. **实空间演化**（半个时间步）：再次应用势和相互作用项

时间步长：$\Delta t = 0.005$（无量纲单位）

### 旋转参考系

在旋转参考系中，哈密顿量包含科里奥利项：

$$
H' = H - \Omega L_z
$$

其中 $\Omega$ 是旋转角速度，$L_z = x p_y - y p_x$ 是角动量算符。

## 🔧 物理参数

### 阱参数

| 参数 | 符号 | 默认值 | 范围 | 描述 |
|------|------|--------|------|------|
| 阱频率 | $\omega_\perp$ | 1.0 | 0.1-3.0 | 谐振子阱的角频率 |
| 相互作用强度 | $g$ | 100 | 10-500 | 原子间接触相互作用 |
| 旋转频率 | $\Omega$ | 0.0 | 0-0.9 | 旋转阱的角速度（以 $\omega_\perp$ 为单位） |

### 涡旋物理

#### 量子化环量

超流体中速度场满足Onsager-Feynman量子化条件：

$$
\oint \mathbf{v}\cdot d\mathbf{l} = \frac{h}{m}n = \kappa n
$$

其中：
- $\kappa = h/m \approx 9.97 \times 10^{-8} \, \text{m}^2/\text{s}$（$^87\text{Rb}$）
- $n = \pm1, \pm2, \ldots$ - 拓扑荷数（本模拟器中 $n=\pm1$）

#### 费曼规则

旋转BEC中涡旋数量 $N_v$ 与旋转频率 $\Omega$ 的关系：

$$
N_v \approx \frac{2\pi m \Omega R^2}{h}
$$

其中 $R$ 是凝聚体半径。

#### 涡旋相互作用势

两涡旋间的相互作用能（对数势）：

$$
U(r) = \frac{\rho_0 \hbar^2}{2m} \ln\left(\frac{r}{\xi}\right)
$$

其中：
- $\xi = \frac{\hbar}{\sqrt{2 m \mu}}$ - 相干长度（愈合长度）
- $\mu$ - 化学势
- $\rho_0$ - 均匀数密度

### 耗散机制

引入与旋转驱动相关的耗散项：

$$
\gamma = \gamma_0 + \gamma_1 \max(0, 0.7 - \Omega/\omega_\perp)
$$

- 静止时耗散增强，促进涡旋衰减
- 旋转时耗散降低，维持涡旋稳定

## 🎮 游戏玩法

1. **开始模拟**：点击"开始模拟"按钮初始化凝聚体
2. **旋转控制**：拖动"旋转频率"滑块产生涡旋
3. **搅拌凝聚体**：在画布上按住鼠标拖动来搅拌
4. **目标**：控制涡旋数量接近目标值（默认5个）获得高分

### 显示模式

- **组合显示**：颜色表示相位，亮度表示密度
- **仅密度**：灰度显示密度分布
- **仅相位**：彩色显示相位场

### 计分规则

$$
\text{分数} = \max(0, 1000 - |N_v - N_{\text{target}}| \times 50)
$$

其中 $N_v$ 是当前涡旋数，$N_{\text{target}}$ 是目标涡旋数（默认5）。

## 📡 API 接口

### 配置管理

```bash
# 创建配置
POST /api/configs
{
  "trapping_frequency": 1.0,
  "interaction_strength": 100,
  "rotation_frequency": 0.0,
  "target_vortices": 5
}

# 获取所有配置
GET /api/configs

# 获取单个配置
GET /api/configs/:id

# 更新配置
PUT /api/configs/:id

# 删除配置
DELETE /api/configs/:id
```

### 涡旋记录

```bash
# 保存涡旋记录
POST /api/vortex-records
{
  "config_id": 123,
  "timestamp": 100.0,
  "vortex_count": 5,
  "vortex_positions": [[x1,y1], [x2,y2], ...],
  "total_energy": -50.0,
  "angular_momentum": 10.0,
  "score": 950,
  "vortices": [
    {"id": "v1", "x": 5.0, "y": 5.0, "charge": 1, "vx": 0.1, "vy": 0.2}
  ]
}

# 获取配置的所有记录
GET /api/vortex-records/:configId

# 获取涡旋轨迹
GET /api/vortex-trajectories/:configId

# 获取环量时间序列
GET /api/circulation-time-series/:configId
```

### 涡旋分析

```bash
# 实时涡旋分析
POST /api/analyze-vortices
{
  "density": [...],
  "phase": [...],
  "N": 128
}
```

### 排行榜

```bash
# 添加分数
POST /api/high-scores
{ "player_name": "Alice", "score": 950, "config_id": 123 }

# 获取排行榜
GET /api/high-scores?limit=10
```

### 健康检查

```bash
GET /api/health
```

## 📁 项目结构

```
Y_105/
├── server.js              # Express后端服务器
├── package.json           # 项目配置
├── Dockerfile            # Docker镜像配置
├── docker-compose.yml    # Docker Compose配置
├── bec_data.json         # 数据持久化文件
└── public/
    ├── index.html        # 游戏主页面
    ├── style.css         # 界面样式
    ├── physics.js        # GPE物理求解器
    ├── renderer.js       # Canvas渲染引擎（双重缓冲）
    └── game.js           # 游戏逻辑和交互
```

## 🛠️ 技术栈

- **前端**：原生JavaScript + HTML5 Canvas
- **数值计算**：2D FFT（Cooley-Tukey算法）
- **后端**：Node.js + Express
- **数据存储**：JSON文件（可扩展到PostgreSQL/MongoDB）
- **容器化**：Docker + Docker Compose

## 📊 数据格式

### 涡旋记录格式

```javascript
{
  "id": 1234567890,
  "config_id": 1,
  "timestamp": 100.5,
  "vortex_count": 7,
  "vortices": [
    {
      "id": "v_5.23_3.14",
      "x": 5.23,
      "y": 3.14,
      "charge": 1,
      "vx": 0.15,
      "vy": -0.08,
      "core_width": 1.2
    }
  ],
  "total_energy": -45.32,
  "angular_momentum": 12.45,
  "score": 850,
  "created_at": "2026-05-18T10:30:00.000Z"
}
```

### 轨迹数据格式

```javascript
{
  "vortex_id": {
    "id": "v1",
    "charge": 1,
    "positions": [
      {"timestamp": 0, "x": 5.0, "y": 5.0, "vx": 0.1, "vy": 0.0},
      {"timestamp": 0.5, "x": 5.05, "y": 5.0, "vx": 0.1, "vy": 0.0}
    ]
  }
}
```

## 🧪 验证测试

```bash
# 运行验证测试
node test_validation.js
```

测试内容：
1. **费曼规则验证**：涡旋数 vs 旋转频率的线性关系
2. **涡旋衰减测试**：搅拌停止后的耗散动力学
3. **数据完整性验证**：后端存储的涡旋记录格式

## 📚 参考文献

1. Pethick, C. J., & Smith, H. (2008). *Bose-Einstein Condensation in Dilute Gases* (2nd ed.). Cambridge University Press.

2. Fetter, A. L., & Svidzinsky, A. A. (2001). *Vortices in a trapped dilute Bose-Einstein condensate*. Journal of Physics: Condensed Matter, 13(12), R135.

3. Tsubota, M., Kasamatsu, K., & Ueda, M. (2002). *Vortex lattice formation in a rotating Bose-Einstein condensate*. Physical Review A, 65(2), 023603.

4. Bao, W., & Du, Q. (2004). *A mass and magnetization conservative and energy-diminishing numerical method for computing the ground state of spin-1 Bose-Einstein condensates*. SIAM Journal on Scientific Computing, 25(5), 1674-1698.

## 📄 开源协议

MIT License

## 🤝 贡献

欢迎提交Issue和Pull Request！
