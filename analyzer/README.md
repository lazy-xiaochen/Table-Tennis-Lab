# PingPong Lab Local CV/ML Video Analyzer (`analyzer/`)

面向「球析（PingPong Lab）」的轻量化**本地 Python 视觉与机器学习分析插件**。完全运行在你自己的电脑上，无需云端 GPU 服务器、视频不离开本地硬盘，分析完成后导出标准 JSON 直接导入「球析」网页端进行视频联动复盘、热力图展示与逐分入库。

---

## 核心模块与算法原理

1. **球台四角透视标定（`calibration.py`）**
   - 基于 `cv2.findHomography` 建立图像像素坐标 `(u, v)` 与 ITTF 官方球台物理坐标 `(0..1525 mm, 0..2740 mm)` 的单应性映射。
   - 自动计算重投影误差，并按对手左右手持拍习惯将物理毫米落点准确映射到「球析」的 3×3 战术分析分区（正手/中路/反手 × 短球/半出台/长球）。
2. **死球切除与有效回合切分（`rally_segmenter.py`）**
   - 融合**台区视觉运动能量（OpenCV）**与**高频击球声峰值（2–7.5 kHz SciPy 带通滤波，需本机安装 FFmpeg）**，通过双阈值滞回状态机自动过滤捡球、擦汗、发球准备等死球时间。
   - 可选调用 FFmpeg 导出“无死球精剪集锦 MP4”。
3. **球路追踪与落点估计（`ball_tracker.py`）**
   - 结合三帧差分、白色/橙色高亮球筛选与 **2D 恒速卡尔曼滤波器（`cv2.KalmanFilter`）** 平滑轨迹。
   - 通过垂直速度拐点识别触台反弹瞬间，投影至球台物理坐标并输出落点置信度。
4. **挥拍节奏与还原速度分析（`pose_analyzer.py`）**
   - 插件化三后端架构：优先使用 **MediaPipe Pose** 或 **Ultralytics YOLO-Pose** 提取肩/腕关键点计算正反手挥拍、击球间隔与击球后回到预备姿态的还原耗时；未安装重型模型时自动降级为纯 CPU **OpenCV 稠密光流分析**，并在 JSON 中透明标注所用后端。
5. **隐私与统计诚信设计（`schema.py`）**
   - 导出 JSON 时自动剥离本机路径，仅保留视频文件名（`basename`）。
   - 每条自动检测的回合、落点与挥拍事件均携带 `confidence`（置信度），导入前端后提示人工复核确认，绝不以 CV 误判冒充真实统计。

---

## 快速安装与使用

需要 Python 3.10+：

```bash
cd analyzer

# 基础安装（纯 CPU 即可运行：死球切除 + 透视标定 + 卡尔曼落点 + 光流节奏）
pip install -e .

# 可选：启用 MediaPipe 姿态骨架估计
pip install -e ".[pose]"

# 可选：启用 Ultralytics YOLO-Pose
pip install -e ".[yolo]"
```

### 第一步：标定球台四角（推荐固定机位录像，每机位仅需点一次）

```bash
python -m pingpong_analyzer calibrate --video ./match.mp4 --output ./corners.json
```

在弹出画面中依次点击球台的 **1.远端左角 → 2.远端右角 → 3.近端右角 → 4.近端左角**，按回车保存。

### 第二步：分析视频并导出标准遥测 JSON

```bash
python -m pingpong_analyzer analyze \
  --video ./match.mp4 \
  --corners ./corners.json \
  --player-hand right \
  --opponent-hand right \
  --output ./telemetry.json \
  --export-highlights ./highlights.mp4
```

### 第三步：导入「球析」前端联动复盘

打开「球析」网页 → 进入 **视频遥测** 页面 → 分别选择 `telemetry.json` 与本地 `match.mp4`（视频完全在浏览器本地播放，不上传），即可点击球台落点/回合列表秒跳对应视频瞬间，并一键核对入库为正式逐分记录。

---

## 运行单元测试

```bash
cd analyzer
python -m unittest discover -s tests -v
```

## 拍摄建议（提升识别准确率）

- **机位**：端线正后方或斜后方高位固定三脚架，画面完整包含球台 4 个角与近端球员全身。
- **帧率**：推荐 **60fps**（减少 40mm 高速球运动模糊）。
- **光线**：保持球台照明均匀，避免背景大面积强反光白色区域干扰。
