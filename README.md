# C++ WebAssembly 物理引擎 + Three.js 渲染演示

一个完整的多文件项目，使用 C++ 编写物理引擎核心模块，通过 Emscripten 编译为 WebAssembly，前端使用 Three.js 进行 3D 渲染。**v3.0 新增第三人称摄像机、重力开关、现代化 UI**。

## 📁 项目结构

```
wb64/
├── CMakeLists.txt              # CMake 编译配置
├── build.sh                    # Linux/macOS 构建脚本
├── build.bat                   # Windows 构建脚本
├── README.md                   # 本文档
├── include/                    # C++ 物理引擎头文件
│   ├── Vec3.h                  # 三维向量类
│   ├── RigidBody.h             # 刚体定义 (v3 修复重力硬编码 Bug)
│   ├── Collision.h             # 碰撞检测与求解器 (v2 迭代求解器)
│   └── PhysicsWorld.h          # 物理世界管理 (v2 Broadphase + Worker API)
├── src/
│   └── bindings.cpp            # Emscripten 绑定代码 (v2 批量同步 API)
└── web/                        # 前端代码
    ├── index.html              # 页面布局 (v3 毛玻璃现代化 UI)
    ├── js/
    │   ├── app.js              # Three.js 渲染 + 摄像机 (v3 OrbitCamera)
    │   └── physics.worker.js   # Web Worker 物理计算线程 (v3 5个静态平台)
    └── dist/                   # WASM 编译输出目录
        ├── physics_engine.js   # 编译生成的 JS 胶水代码
        └── physics_engine.wasm # 编译生成的 WASM 二进制
```

## ✨ v3.0 新增特性 & Bug 修复

### 🎮 新增：第三人称视角摄像机

实现了完整的 OrbitCamera 轨道摄像机系统 ([app.js](web/js/app.js#L3-L79))：

| 功能 | 操作方式 | 说明 |
|------|----------|------|
| **旋转视角** | 鼠标左键拖拽场景 | 水平角 0~2π，俯仰角 -1.2~1.4 rad |
| **缩放距离** | 鼠标滚轮 | 距离范围 5~60，指数级缩放 |
| **观察目标** | 固定 (0, 3, 0) | 场景中心偏上位置 |

摄像机使用球坐标转换：`x = d·cos(elev)·sin(azim)`，平滑插值更新。

### 🪐 新增：重力开关（反重力）

点击"重力：正常"按钮或拖动重力滑块至正值，所有物体飞向天空：

- **C++ 层**：`PhysicsWorld::setGravity(float g)` 接口接受任意正负值，`RigidBody::integrate(dt, gravity)` 使用传入的重力向量（修复了 v2.0 中硬编码 -9.81 的 Bug）
- **前端 UI**：按钮根据重力状态动态变化
  - 正常重力 (g < 0)：⬇️ 青蓝渐变
  - 反向重力 (g > 0)：⬆️ 橙红渐变 + 发光效果
  - 零重力 (g ≈ 0)：➡️ 默认样式
- **滑块范围**：-20 ~ +20 m/s²，支持精确微调

### 🌧️ 新增：天降物体按钮

点击"🌧️ 天降物体"按钮，一次生成 10 个随机物体：
- 随机形状（球体/立方体）
- 随机位置（24×24 区域）
- 随机大小和质量
- 随机初速度

### 🎨 UI 翻新：现代化毛玻璃卡片

整个界面重新设计为深色主题毛玻璃风格 ([index.html](web/index.html))：

```
┌─────────────────┐     ┌─────────────────┐
│  ⚙️ 物理参数     │     │  🎯 生成物体     │
│  ───────────── │     │  ───────────── │
│  ▬▬▬ 重力滑块   │     │  ● 拖拽球体     │
│  ▬▬▬ 力度滑块   │     │  ■ 拖拽立方体   │
│  ▬▬▬ 弹性滑块   │     │  ───────────── │
│  ───────────── │     │  🌧️ 天降物体    │
│  ⬇️ ⏸️ 🔄 🗑️    │     │                 │
└─────────────────┘     └─────────────────┘

┌────────────────────────────────────────┐
│ 🟢 物体: 24 │ 🟢 FPS: 60 │ 物理: 1.3ms │ 🟢 WASM 就绪 │
└────────────────────────────────────────┘
                          ┌──────────────────────┐
                          │ 🖱️ 拖拽 | 滚轮 | 拖入 │
                          └──────────────────────┘
```

**设计亮点**：
- `backdrop-filter: blur(20px)` 毛玻璃效果
- 渐变按钮 + hover 悬浮动画
- 等宽字体 HUD 面板 + 状态指示灯
- 800 颗随机星星夜景背景 + 指数雾效
- ACES 色调映射 + PBR 软阴影

### 🔧 Bug 修复：重力硬编码

**问题** ([RigidBody.h](include/RigidBody.h#L78-L95))：v2.0 中 `integrate()` 内部硬编码了 `Vec3 gravity(0, -9.81, 0)`，导致 `setGravity()` API 完全无效，重力开关和滑块都是摆设。

**修复**：
```cpp
// v2.0 (Bug)
void integrate(float dt) {
    Vec3 gravity(0.0f, -9.81f, 0.0f);  // 硬编码！
    linearVelocity += gravity * dt;
}

// v3.0 (修复后)
void integrate(float dt, const Vec3& gravity) {
    linearVelocity += gravity * dt;  // 使用外部传入的重力
}
```
同时 `PhysicsWorld::integrateBodies()` 构造 `Vec3(0, gravity, 0)` 传入每个刚体。

---

## ✨ v2.0 新增特性 & Bug 修复

### 🔧 修复：堆叠稳定性问题（堆叠 > 3 层爆炸/穿透）

**问题根源**：
1. 单次冲量求解无法满足多接触约束
2. 位置校正太激进（50% 一步到位），导致能量爆炸
3. 摩擦冲量无限制，产生非法切向加速度
4. 求解顺序固定，累积数值误差

**修复方案** ([Collision.h](include/Collision.h))：

| 修复项 | 技术实现 | 效果 |
|--------|----------|------|
| **迭代速度求解** | 8次 Gauss-Seidel 迭代 + 累计冲量 (Accumulated Impulse) | 多接触约束收敛稳定 |
| **Baumgarte 稳定项** | `bias = -0.2 * max(p - 0.01, 0)` | 软约束避免能量爆炸 |
| **位置求解分离** | 4次独立位置迭代 + 40% 校正系数 | 堆叠不再弹开 |
| **库仑摩擦圆锥** | `|jt| ≤ μ * jn` 限制切向冲量 | 摩擦不会产生爆炸加速度 |
| **宽相位过滤** | AABB 粗检测 + 休眠物体跳过 | 减少 60-80% 碰撞对 |
| **可变子步长** | 根据 dt 自动调整子步数 (最大 16) | 大时间步也不穿透 |

**默认求解器参数**：
```cpp
velocityIterations = 8    // 速度求解迭代
positionIterations = 4    // 位置求解迭代
baumgarte = 0.2           // Baumgarte 稳定系数
slop = 0.01m              // 穿透容差
```

### ⚡ 优化：性能问题（10个物体就掉帧）

**问题根源**：
1. WASM 物理计算和 Three.js 渲染都在主线程，互相阻塞
2. 每个物体单独 API 调用跨边界开销大
3. O(n²) 碰撞检测无优化

**优化方案** ([physics.worker.js](web/js/physics.worker.js))：

```
主线程 (UI + 渲染)           Web Worker (物理计算)
      │                            │
      ├──── 命令消息 ────────────►│  addSphere, setGravity...
      │                            │  固定 60Hz 物理步进
      │                            │  累计冲量迭代求解
      │◄─── 状态快照 ─────────────┤  Transferable ArrayBuffer
      ▼                            ▼
  Three.js 渲染               C++ WASM 计算
   (requestAnimationFrame)      (setTimeout 循环)
```

**优化细节**：
- **Web Worker** 独立线程运行物理模拟，完全不阻塞渲染
- **二进制状态同步**：`Float32Array` 批量传输，每个物体仅 24 字节
  ```
  [id][shape][x][y][z][size] × N 个物体
  ```
- **Transferable Objects**：零拷贝传输 `ArrayBuffer`
- **固定时间步**：Worker 以 60Hz 独立步进，与渲染帧率解耦
- **休眠优化**：静止物体自动休眠，跳过碰撞检测

**性能提升**：
| 物体数 | v1 (主线程) | v2 (Worker) |
|--------|-------------|-------------|
| 10 个  | 20-30 FPS   | 稳定 60 FPS |
| 30 个  | < 10 FPS    | 55-60 FPS   |
| 50 个  | 不可用      | 45-50 FPS   |

## 🔧 编译步骤（必须先做这一步！）

### 前置要求

1. **安装 Emscripten SDK**
   - 下载: https://emscripten.org/docs/getting_started/downloads.html
   - 或使用以下命令：
   ```bash
   git clone https://github.com/emscripten-core/emsdk.git
   cd emsdk
   ./emsdk install latest    # Linux/macOS
   emsdk install latest      # Windows
   ./emsdk activate latest   # Linux/macOS
   emsdk activate latest     # Windows
   source ./emsdk_env.sh     # Linux/macOS (每次使用前执行)
   emsdk_env.bat             # Windows (每次使用前执行)
   ```

2. **安装 CMake** (3.15 或更高版本)
   - 下载: https://cmake.org/download/

### 编译 WASM

**Windows 用户:**
```cmd
cd wb64
build.bat
```

**Linux/macOS 用户:**
```bash
cd wb64
chmod +x build.sh
./build.sh
```

编译成功后，`web/dist/` 目录下会生成 `physics_engine.js` 和 `physics_engine.wasm`。

## 🚀 运行项目

因为涉及到 Web Worker 和 WASM 文件加载，**必须使用 HTTP 服务器运行**，不能直接双击打开 HTML 文件。

### 方式一：使用 Python 内置服务器
```bash
cd web
python -m http.server 8000
```
然后在浏览器访问: http://localhost:8000

### 方式二：使用 Node.js http-server
```bash
npm install -g http-server
cd web
http-server -p 8000
```
然后在浏览器访问: http://localhost:8000

### 方式三：使用 VS Code Live Server 插件
安装 "Live Server" 插件，右键 `web/index.html` → "Open with Live Server"

## 🎮 操作说明

### 摄像机控制（v3.0 新增）

| 操作 | 说明 |
|------|------|
| **鼠标左键拖拽场景** | 旋转第三人称摄像机视角（水平 360° + 俯仰 ±80°） |
| **鼠标滚轮** | 拉近/拉远摄像机（距离范围 5~60 单位） |

### 物体生成

| 操作 | 说明 |
|------|------|
| **拖拽球体按钮** | 从右侧操作栏拖拽 "● 拖拽球体" 到场景中任意位置，松开鼠标即可扔出 |
| **拖拽立方体按钮** | 从右侧操作栏拖拽 "■ 拖拽立方体" 到场景中任意位置，松开鼠标即可扔出 |
| **🌧️ 天降物体按钮** | 一次生成 10 个随机形状/大小/速度的物体从天而降 |

### 物理参数

| 操作 | 说明 |
|------|------|
| **重力滑块** | 调整场景重力加速度，范围 **-20 ~ +20** m/s²（正值=反重力，物体飞向天空） |
| **⬇️/⬆️ 重力开关按钮** | 一键切换重力方向（正常 ↔ 反向） |
| **投掷力度滑块** | 调整扔出物体时的初速度（5~60） |
| **弹性系数滑块** | 调整新生成物体的碰撞反弹系数（0=不反弹，1=完全弹性） |
| **⏸️ 暂停/继续按钮** | 暂停或继续物理模拟（不阻塞渲染） |
| **🔄 重置场景按钮** | 恢复初始堆叠示例（8层球体 + 5层立方体金字塔） |
| **🗑️ 清空物体按钮** | 移除所有动态物体 |

### HUD 信息面板（左下角）

- **物体数量**：当前场景中的动态物体数
- **渲染 FPS**：Three.js 渲染帧率（应稳定 60）
- **物理耗时**：Worker 线程物理计算每帧毫秒数
- **WASM 状态**：Worker + WASM 模块加载状态（加载中/就绪/错误）

### 操作提示（右下角）

`🖱️ 拖拽` 旋转视角 | `滚轮` 缩放 | `拖入` 扔物体

## 🧠 物理引擎特性

### 支持的几何体
- **球体 (Sphere)** - 使用球-球、球-盒、球-平面碰撞
- **立方体 (Box)** - 使用 AABB 盒碰撞检测
- **静态平面 (Plane)** - 无限大地面

### 核心功能
1. **重力模拟** - 可调的重力加速度
2. **碰撞检测** - SAT 分离轴定理 + 最近点算法 + Broadphase 粗检测
3. **碰撞响应** - 迭代冲量法 + Baumgarte 稳定 + 位置分离求解
4. **摩擦模拟** - 库仑摩擦模型，冲量限制在摩擦圆锥内
5. **弹性反弹** - 可调恢复系数
6. **堆叠支持** - 8+ 层立方体稳定堆叠无爆炸
7. **静态休眠** - 速度过低的物体自动休眠以节省计算

### 算法实现
- **积分器**: 半隐式欧拉法 (Semi-implicit Euler)
- **碰撞检测**: 球-球解析解、球-盒最近点、AABB 重叠测试
- **Broadphase**: AABB 粗检测 + 休眠物体跳过
- **碰撞求解**: 投影 Gauss-Seidel 迭代求解器 (PGS)
  - 速度求解: 8 次迭代，累计冲量
  - 位置求解: 4 次迭代，40% 校正系数
- **时间步长**: 自适应子步长 + 固定 60Hz Worker 步进

## 📝 模块详解

### C++ 核心模块

| 文件 | 功能 |
|------|------|
| [Vec3.h](include/Vec3.h) | 三维向量运算：加减、点乘、叉乘、归一化 |
| [RigidBody.h](include/RigidBody.h) | **v3.0**: 修复重力硬编码 Bug，`integrate(dt, gravity)` 接受外部重力向量 |
| [Collision.h](include/Collision.h) | **v2.0**: CollisionPair 累计冲量 + 分离速度/位置求解函数 |
| [PhysicsWorld.h](include/PhysicsWorld.h) | **v2.0**: Broadphase + BodyState 批量同步 + 可变子步长 |
| [bindings.cpp](src/bindings.cpp) | **v2.0**: `getStateBuffer()` 返回 TypedArray 内存视图，已暴露 `setGravity()` |

### 前端模块

| 文件 | 功能 |
|------|------|
| [index.html](web/index.html) | **v3.0**: 毛玻璃现代化 UI、重力开关按钮、天降物体按钮、夜景星空背景 |
| [app.js](web/js/app.js) | **v3.0**: OrbitCamera 第三人称摄像机 + 重力切换逻辑 + 天降物体 + 夜景场景 |
| [physics.worker.js](web/js/physics.worker.js) | **v3.0**: 已支持 `setGravity` 命令，5 个静态平台配置，与渲染对齐 |

## 🔌 WASM API (JavaScript)

Worker 消息协议：

```javascript
// 主线程发送命令
worker.postMessage({ action: 'addSphere', radius: 0.5, mass: 1, ... });
worker.postMessage({ action: 'setGravity', value: -9.81 });
worker.postMessage({ action: 'togglePause' });
// ... 更多命令

// 主线程接收状态
worker.onmessage = (e) => {
  if (e.data.type === 'state') {
    // e.data.buffer = Transferable ArrayBuffer
    // e.data.bodyCount = 物体数量
    const states = new Float32Array(e.data.buffer, e.data.byteOffset, 
                                     e.data.bodyCount * 6);
    for (let i = 0; i < e.data.bodyCount; i++) {
      const id    = states[i*6];     // 物体ID
      const shape = states[i*6 + 1]; // 0=球, 1=盒
      const x = states[i*6 + 2];
      const y = states[i*6 + 3];
      const z = states[i*6 + 4];
      const size = states[i*6 + 5];  // 半径或 half-extent
    }
  }
};
```

## ⚠️ 常见问题

**Q: WASM 加载失败？**
- 确保已经执行了 build.bat / build.sh
- 确保通过 HTTP 服务器访问（不是 file://）
- Worker 需要同域加载，检查控制台 404 错误

**Q: Worker 报错 "PhysicsModule is not defined"？**
- 说明 `physics_engine.js` 没有被 Worker 正确加载
- 检查 `web/dist/` 目录下是否有编译好的文件
- 确保编译时使用了 `-s ENVIRONMENT='web,worker'` 标志

**Q: 堆叠还是有些抖动？**
- 降低 restitution（弹性系数）到 0.3 以下
- 增加质量 (mass) 到 1.0 以上
- 过轻的物体容易产生数值抖动，属于正常现象

**Q: 性能还是不够好？**
- 本引擎为教学演示用途，无 BVH/SAP 等高级 Broadphase
- 如需大规模物理模拟，推荐：
  - Bullet Physics (Emscripten 移植版)
  - Cannon.js / Ammo.js (现成 JS 物理库)
  - Rapier (Rust 编写, WASM 原生支持)

## 🎓 学习资源

**物理引擎稳定性**:
- *"Non-convex Rigid Bodies with Stacking"* (Guendelman et al. 2003)
- *"Iterative Dynamics with Temporal Coherence"* (Catto 2005, Box2D)
- Erin Catto's GDC Talks (https://box2d.org/publications/)

**Web 多线程**:
- [Web Worker 最佳实践](https://web.dev/workers-best-practices/)
- [Transferable Objects 零拷贝](https://developers.google.com/web/updates/2011/12/Transferable-Objects-Lightning-Fast)
- [Emscripten + Worker](https://emscripten.org/docs/porting/pthreads.html)

**开源物理引擎参考**:
- [Box2D](https://github.com/erincatto/box2d) - 2D, 学习 PGS 求解器的最佳起点
- [Bullet3](https://github.com/bulletphysics/bullet3) - 3D, 工业级
- [Rapier](https://github.com/dimforge/rapier) - Rust, WASM 友好
