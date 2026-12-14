# 数据服务说明

## 一键启动

```powershell
.\start.ps1
```

然后浏览器打开 **http://127.0.0.1:8790/**

> 必须用 `http://` 打开。双击 `index.html`（`file://`）无法加载地图、天气和攻略。

启动脚本会同时拉起两个服务，并打开页面：

| 服务 | 端口 | 作用 |
|---|---|---|
| `server/tdt-proxy.mjs` | 8787 | 地图瓦片、驾车路线、天气、攻略、地名搜索 |
| `python -m http.server` | 8790 | 托管页面 |

## 密钥都在服务端

所有密钥只在服务端使用，**网页源码中一个都没有**：

| 服务 | 位置 |
|---|---|
| 天地图 | `start.ps1` 的 `TIANDITU_SERVER_KEY` |
| UAPI 天气 | `start.ps1` 的 `UAPI_KEY` |
| LLM | `start.ps1` 的 `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL` |

手动启动时用环境变量传入即可：

```powershell
$env:UAPI_KEY="uapi-xxx"; $env:TIANDITU_SERVER_KEY="xxx"; $env:LLM_API_KEY="xxx"
node server/tdt-proxy.mjs
```

## 接口一览

| 接口 | 说明 |
|---|---|
| `GET /tile/{vec\|cva}/{z}/{x}/{y}.png` | 天地图瓦片（代理转发） |
| `GET /route?origin=lon,lat&destination=lon,lat` | 驾车路线 |
| `GET /weather?city=成都&forecast=true&indices=true` | 天气（UAPI） |
| `GET /itinerary?dest=成都&days=3&prefs=美食探店` | LLM 生成攻略 |
| `GET /search?q=宽窄巷子&near=成都` | 地名搜索 |

`/health` 用于健康检查。

## 天气接口（UAPI）

严格按官方文档接入：

- 地址：`https://uapis.cn/api/v1/misc/weather`
- 鉴权：`Authorization: Bearer <UAPI_KEY>`（密钥不拼在 URL 里）
- 参数：`city` / `adcode` / `extended` / `forecast` / `hourly` / `minutely` / `indices` / `lang`
- 错误码：`INVALID_PARAMETER`(400)、`NOT_FOUND`(404)、`INTERNAL_SERVER_ERROR`(500)、`SERVICE_UNAVAILABLE`(503)
- 已处理：参数校验、超时、网络异常、非 2xx、429 限流（读取 `Retry-After` 后重试一次）

页面展示：当前温度、最高/最低、体感、空气质量、穿衣与雨伞建议、未来 3 天预报。

## 攻略生成（LLM）

- 服务端构造提示词，要求输出严格 JSON，且每条提示不超过 60 字
- 对模型输出做容错：去掉代码块标记、截取 JSON、**输出被截断时自动补全到最后一个完整日程**
- 失败自动重试（最多 2 次），仍失败则前端保留本地精选内容并提示

生成流程是「先本地、后在线」：本地内容立即呈现，在线结果返回后覆盖，不会白屏等待。

## 地名识别

三层策略，逐级兜底：

1. **本地库**（470 条：33 省 + 359 市 + 78 景区）——瞬时命中
2. **在线 POI 搜索**（天地图）——本地库未收录时自动调用
3. 仍失败则明确提示“未识别”，不编造

在线搜索的质量保障：
- 用出发地推断地理范围，避免命中其他省市的同名地点
- 打分排序：地标特征加分，乡镇/商铺类同名点降分

实测识别率：**38/40（95%）**，其余 2 个在无网络时属正常降级。

## 已知限制

- 天地图驾车规划对个别城市对数据缺失（如 上海→成都），已内置中点中转兜底
- LLM 生成一次约需 20-40 秒，期间页面显示“正在补充地点细节…”
- 天气接口的 `city` 只接受城市名，景点名会映射到所在城市（如 宽窄巷子 → 成都）