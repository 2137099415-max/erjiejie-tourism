# 云原生部署指南（CNB 云原生构建 → Kubernetes）

本项目是**无状态**应用：Spring Boot 3.2 后端（Java 17）+ React/Vite 前端静态站，无数据库。
只有三处外呼依赖：天地图、UAPI 天气、LLM。因此云原生化非常直接——**前后端各打一个镜像，密钥走 Secret，前端 nginx 做统一入口和接口反代**。

## 交付物清单

| 文件 | 作用 |
|---|---|
| `backend/Dockerfile` | 后端多阶段构建（maven 构建 → JRE 运行，非 root） |
| `web/Dockerfile` | 前端构建（npm build → nginx 托管，非 root 之外的精简镜像） |
| `web/nginx.conf.template` | nginx 静态托管 + 把 `/health /tile /weather /route /search /itinerary` 反代到后端 Service |
| `.cnb.yml` | CNB 流水线：main 分支 push → 构建推送两个镜像；`tag_deploy.production` 触发 `kubectl set image` 滚动发布 |
| `.cnb/tag_deploy.yml` | CNB 部署环境定义（staging / production，生产带审批） |
| `deploy/k8s.yaml` | 运行时清单：Namespace / Secret / 两个 Deployment / 两个 Service / Ingress / HPA |

## 一、本地先验证镜像能构建

```bash
# 后端
docker build -t travelguide/backend:dev ./backend

# 前端（BACKEND_UPSTREAM 指向本机后端即可本地联调）
docker build --build-arg BACKEND_UPSTREAM=http://host.docker.internal:8787 -t travelguide/frontend:dev ./web
docker run --rm -p 8080:80 travelguide/frontend:dev
```

## 二、准备集群侧

1. 集群已装好 **Ingress Controller**（清单用 `ingressClassName: nginx`，其他控制器改这一行）。
2. 建命名空间和密钥（**不要提交明文密钥**）：

```bash
kubectl apply -f deploy/k8s.yaml   # 第一次会连带建 Namespace（Secret 里是占位值）
# 再用真实值覆盖 Secret：
kubectl -n travelguide create secret generic travelguide-secrets \
  --from-literal=TIANDITU_SERVER_KEY=xxx \
  --from-literal=UAPI_KEY=xxx \
  --from-literal=LLM_API_KEY=xxx \
  --from-literal=LLM_BASE_URL=https://your-llm-endpoint/v1 \
  --from-literal=LLM_MODEL=workbuddy/deepseek-v4.1-flash \
  --dry-run=client -o yaml | kubectl apply -f -
```

3. `deploy/k8s.yaml` 里把两处 `CNB_REGISTRY/travelguide/...` 换成你的 CNB 制品库地址，`Ingress.host` 换成你的域名。

## 三、接入 CNB

1. 仓库推到 CNB，`.cnb.yml` 里的 `$CNB_DOCKER_REGISTRY`、`$CNB_REPO_SLUG_LOWERCASE`、`$CNB_TOKEN` 都是 CNB 内置变量，无需手动配。
2. 准备一个**私密仓库文件**存放 kubeconfig（base64），把 `.cnb.yml` 里 `imports` 的仓库地址换成你的，变量名为 `KUBECONFIG_B64`。
3. push 到 main → 流水线自动构建并推镜像。
4. 在仓库页面选择环境（staging / production）点部署 → 触发 `tag_deploy.<env>` → `kubectl set image` 滚动更新，`rollout status` 确认就绪。

## 四、关键取舍说明

- **前端统一入口**：后端 Service 是 ClusterIP，不直接暴露公网；所有接口经前端 nginx 反代，沿用原来的相对路径，前端代码零改动。
- **行程生成超时**：LLM 生成 20–60s，nginx 和 Ingress 的 `proxy_read_timeout` 都放到 300s，否则长请求会被 504。
- **健康检查**：后端 `/health` 用作 startup/readiness/liveness 探针；Java 启动慢，用 `startupProbe` 给足 30×5s 缓冲。
- **弹性伸缩**：后端挂 HPA（CPU 70%，2–8 副本）；前端静态服务压力小，固定 2 副本即可。
- **密钥**：全部 `envFrom: secretRef`，与镜像解耦，可随时轮换。

## 五、已知限制

- LLM 必须指向外部可访问端点（`LLM_BASE_URL`）；原配置里的 `127.0.0.1:3425` 在容器内不可达。行程生成依赖它，其余功能不受影响。
- 天地图/UAPI 需集群出网；若集群无 egess，需配 NAT 网关或走内网代理。
