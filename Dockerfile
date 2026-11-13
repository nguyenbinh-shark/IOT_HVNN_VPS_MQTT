# ==============================================================================
# Giai đoạn 1: Build Giao diện Web HMI 2.0 (Pure React + Vite)
# ==============================================================================
FROM node:22-alpine AS web-builder

WORKDIR /app/web-hmi
COPY web-hmi/package.json web-hmi/package-lock.json* ./
RUN npm ci --no-audit --no-fund || npm install --no-audit --no-fund

COPY web-hmi ./
RUN npm run build:vps

# ==============================================================================
# Giai đoạn 2: FastAPI + MQTT + WebSocket + Phục vụ Web HMI tại "/"
# ==============================================================================
FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    APP_HOST=0.0.0.0 \
    APP_PORT=10000 \
    DATABASE_URL=sqlite:////app/data/tomato_mqtt.db

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY backend ./
COPY --from=web-builder /app/backend/static ./static

RUN mkdir -p /app/data

EXPOSE 10000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:10000/health', timeout=3)" || exit 1

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "10000"]
