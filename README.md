# AI 旅行攻略

技术栈：**Spring Boot 3.2 (Java 17)** 后端 + **React 18 + TypeScript + Vite** 前端。

## 一键启动

```powershell
.\start.ps1
```

然后打开 **http://127.0.0.1:5173/**

脚本会依次检查并拉起：后端(8787) → 前端(5173) → 健康检查，最后自动打开浏览器。

## 目录结构

```
ai-travel-guide/
├── start.ps1                  一键启动
├── .env.example               密钥模板（复制为 .env 后填值，.env 不入库）
├── .cnb.yml                   CNB 流水线：构建两个镜像 + 部署
├── backend/                   Spring Boot 后端（Java 17）
│   ├── pom.xml
│   ├── Dockerfile             多阶段构建，非 root 运行
│   └── src/main/
│       ├── java/com/travelguide/
│       │   ├── TravelGuideApplication.java
│       │   ├── config/        AppProperties、WebConfig(CORS)
│       │   ├── client/        HttpClientService（统一超时/状态码处理）
│       │   ├── service/       WeatherService、TiandituService、ItineraryService
│       │   └── web/           HealthController、MapController、WeatherController、ItineraryController
│       └── resources/application.yml
├── web/                       React 前端
│   ├── Dockerfile             npm build → nginx 托管
│   ├── nginx.conf.template    静态托管 + 接口反代（生产唯一入口）
│   ├── vite.config.ts         （/api /tile /weather 等代理到 8787）
│   └── src/
│       ├── App.tsx            主界面与生成流程
│       ├── MapView.tsx        Leaflet 地图组件
│       ├── WeatherCard.tsx    天气卡
│       ├── ItineraryList.tsx  分日行程
│       ├── api.ts             接口封装
│       ├── places.ts          地名库与识别
│       ├── types.ts           类型定义
│       ├── styles.css
│       └── effects/           界面动效组件（零外部依赖）
├── deploy/k8s.yaml            Namespace/Secret/Deployment/Service/Ingress/HPA
└── docs/DEPLOY.md             云原生部署指南
```

## 后端接口

| 接口 | 说明 |
|---|---|
| `GET /health` | 健康检查 |
| `GET /tile/{layer}/{z}/{x}/{y}.png` | 天地图瓦片（经后端代理） |
| `GET /route?origin=lon,lat&destination=lon,lat` | 驾车路线 |
| `GET /weather?city=成都&forecast=true&indices=true` | 天气（UAPI） |
| `GET /search?q=宽窄巷子&near=成都` | 地名检索（天地图 POI） |
| `GET /itinerary?dest=大理&days=3&prefs=美食探店` | 行程生成（LLM） |

## 密钥配置

全部通过环境变量注入，**不写在代码里，也不进入前端**：

| 变量 | 用途 |
|---|---|
| `TIANDITU_SERVER_KEY` | 天地图（服务器端类型密钥） |
| `UAPI_KEY` | UAPI 天气 |
| `LLM_API_KEY` | 大模型密钥 |
| `LLM_BASE_URL` | 模型接口地址 |
| `LLM_MODEL` | 模型名 |

`start.ps1` 会读取仓库根目录的 `.env`（不存在则读当前环境变量），不再在脚本里保存任何密钥：

```powershell
Copy-Item .env.example .env
# 编辑 .env 填入真实值，然后：
.\start.ps1
```

手动启动时用环境变量传：

```powershell
$env:UAPI_KEY="uapi-xxx"
$env:TIANDITU_SERVER_KEY="xxx"
$env:LLM_API_KEY="xxx"
java -jar backend/target/travelguide-1.0.0.jar
```

> 密钥曾以明文写在 `start.ps1` 里并推送到公开仓库，已移除。若你拿到过旧版本，请到天地图 / UAPI 后台重置对应密钥。

## 界面效果组件

参考 **React Bits**、**Uiverse**、**MotionSites** 的设计思路实现，均为自研、零外部依赖，遵循系统字体与单一主色的克制风格。
源码在 `web/src/effects/`：

| 组件 | 文件 | 来源参考 |
|---|---|---|
| 数字滚动 | `CountUp.tsx` | React Bits · Count Up |
| 聚光灯卡片 | `SpotlightCard.tsx` | React Bits · Spotlight Card |
| 极光背景 | `Aurora.tsx` | React Bits · Aurora |
| 逐字渐显 | `BlurText.tsx` | React Bits · Blur Text |
| 磁吸按钮 | `MagneticButton.tsx` | React Bits · Specular Button / Uiverse 按钮效果 |
| 滚动渐显 | `Reveal.tsx` | React Bits · Scroll Reveal |

说明：
- 全部用 CSS 变量与 IntersectionObserver 实现，不引入额外依赖，产物仅 320KB。
- 所有动效都支持 `prefers-reduced-motion`，系统设置减少动画时自动关闭。
- 未采用 WebGL/3D 类组件（如 Holo Card、Galaxy），因为会显著拖慢首屏且与当前风格不符。

## 地名识别能力

天地图 POI 检索的 `queryType` 1 与 2 返回**不同结果集**，必须取并集：

| 关键词 | queryType=1 | queryType=2 |
|---|---|---|
| 什刹海 | 无 | ✅ 北京市西城区什刹海 |
| 七宝老街 | ✅ 上海市闵行区 | 无 |
| 篁岭 | ✅ 江西婺源 | ✅ 江西婺源 |

排序策略（`TiandituService.score`）：
1. 名称完全相等的权重最高（+400），保证「宽窄巷子」给出成都青羊区，而不是汕头同名商铺
2. **地理范围命中 +90**，用户指定城市/省份内的结果优先级远高于全国同名点
3. 机构类后缀（街道办、检测中心、管委会）降权 -120

实测 24/25 命中。已知数据源限制：**篁岭**在天地图 POI 中缺失，属上游数据问题。

## 交互丝滑度优化

踩过的坑与对应处理，改动时请勿回退：

| 问题 | 原因 | 处理 |
|---|---|---|
| 帧率只有 22 FPS | 极光三块 `blur(70px)` 各自做 `transform` 缩放动画，每帧重算模糊 | 模糊半径降到 36px、模糊层保持静止，动画只对父层做 `translate3d`（走 GPU），并加 `contain: paint` |
| 打字后要等很久 | 地名识别防抖 600ms | 降到 350ms，输入到提示仅 **80ms** |
| 光斑跟不上手 | `onMouseMove` 直接写样式，高频触发 | rAF 节流 + 两级缓动跟随，单步跳变 ≤11px，无跳跃 |
| 按钮按下无反馈 | 只有 `hover` 状态 | 增加 `:active` 缩放，按下即时响应（90ms），回弹用弹性曲线 |
| 视图切换生硬 | 直接替换 DOM | `.panel` 加 `panelIn` 淡入上浮（0.42s） |
| 滚动生硬 | 默认滚动 | `html { scroll-behavior: smooth }` |
| 拖拽地图发涩 | Leaflet 默认惯性偏弱 | 开启 `inertia`/`fadeAnimation`，调低 `wheelDebounceTime` |

统一缓动变量（`styles.css` 顶部）：

```css
--ease-out: cubic-bezier(0.16, 1, 0.3, 1);     /* 主要过渡 */
--ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1); /* 弹性回弹 */
```

实测：**60 FPS，零卡顿帧**（含光斑跟随状态）。

⚠️ 性能红线：不要在带动画的元素上加 `blur` / `backdrop-filter` / `box-shadow` 大范围变化，
这些都会触发每帧重绘，是掉帧的头号原因。

## 开发
```bash
# 后端（热重启需自行配置 devtools）
cd backend && mvn spring-boot:run

# 前端
cd web && npm run dev
```

前端通过 Vite 代理访问后端，无需处理跨域。生产构建：

```bash
cd web && npm run build   # 产物在 web/dist
```

## 行程质量保障

这是踩过坑之后加的约束，**不要删**：

1. **时段结构**：上午、下午必须是景点/活动，只有晚餐是餐厅，避免"选了美食就整天全是餐厅"。
2. **生成后校验**：景点少于 2 处、或游玩占比过低，会自动重新生成。
3. **JSON 截断修复**：模型输出被截断时，自动补全到最后一个完整日程。

## 依赖服务

| 服务 | 端口 | 必需性 |
|---|---|---|
| 天地图 | 外网 | 地图、地名检索 |
| UAPI | 外网 | 天气 |
| 本地 LLM | 3425 | **行程生成**（不启动则其他功能正常，行程会显示生成失败） |

## 已知限制

- 行程生成需 20-60 秒（大模型耗时），期间页面显示进度。
- 天地图对个别城市对的驾车数据缺失（如 上海→成都），已内置中点中转兜底。
- 天气接口的 `city` 只接受城市名，景点会自动映射到所在城市（如宽窄巷子 → 成都）。