#!/usr/bin/env bash
# 腾讯云轻量应用服务器（Ubuntu 22.04/24.04）一键部署脚本
# 用法：sudo bash deploy.sh
set -euo pipefail

APP_DIR="/opt/schoolbus-dispatch"
REPO="https://github.com/cxb051209/schoolbus-dispatch.git"
IMAGE="schoolbus-dispatch"
HOST_PORT="${HOST_PORT:-80}"

if [ "$(id -u)" -ne 0 ]; then
  echo "请用 root 运行：sudo bash deploy.sh" >&2
  exit 1
fi

echo "==> [1/5] 安装 Docker（使用腾讯云镜像源）"
if ! command -v docker >/dev/null 2>&1; then
  apt-get update -qq
  apt-get install -y -qq ca-certificates curl gnupg
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://mirrors.cloud.tencent.com/docker-ce/linux/ubuntu/gpg \
    | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg
  . /etc/os-release
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
https://mirrors.cloud.tencent.com/docker-ce/linux/ubuntu ${VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -qq
  apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin
  mkdir -p /etc/docker
  cat > /etc/docker/daemon.json <<'JSON'
{ "registry-mirrors": ["https://mirror.ccs.tencentyun.com"] }
JSON
  systemctl enable --now docker
else
  echo "    Docker 已安装，跳过"
fi

echo "==> [2/5] 拉取 GitHub 代码"
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" pull --ff-only
else
  git clone "$REPO" "$APP_DIR"
fi
cd "$APP_DIR"

echo "==> [3/5] 生成运行时环境变量（仅首次，不覆盖已有密钥）"
if [ ! -f "$APP_DIR/.env" ]; then
  cat > "$APP_DIR/.env" <<EOF
JWT_SECRET=$(openssl rand -hex 24)
DEVIATION_THRESHOLD_M=80
DATA_DIR=/app/data
EOF
  chmod 600 "$APP_DIR/.env"
fi

echo "==> [4/5] 构建镜像并启动容器"
docker build -t "$IMAGE" "$APP_DIR"
docker rm -f "$IMAGE" >/dev/null 2>&1 || true
mkdir -p "$APP_DIR/data"
docker run -d \
  --name "$IMAGE" \
  --restart=always \
  -p "${HOST_PORT}:3000" \
  -v "$APP_DIR/data:/app/data" \
  --env-file "$APP_DIR/.env" \
  "$IMAGE"

echo "==> [5/5] 等待服务就绪"
for i in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${HOST_PORT}/api/health" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

PUBLIC_IP=$(curl -fsS --max-time 3 https://ifconfig.me 2>/dev/null || echo "<服务器公网IP>")
echo ""
echo "部署完成！"
echo "  后台管理端: http://${PUBLIC_IP}/            （admin / admin123）"
echo "  司机端 H5 : http://${PUBLIC_IP}/driver/     （driver1 / 123456）"
echo "  健康检查  : http://${PUBLIC_IP}/api/health"
echo "  数据目录  : ${APP_DIR}/data（重启不丢失）"
echo "  查看日志  : docker logs -f ${IMAGE}"
echo "  后续更新  : sudo bash ${APP_DIR}/deploy.sh"
