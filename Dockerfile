FROM node:20-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    DATA_DIR=/app/data

# 先复制依赖清单以利用构建缓存
COPY package.json ./
COPY server/package*.json ./server/
COPY admin/package*.json ./admin/
COPY driver-h5/package*.json ./driver-h5/
RUN npm run install:all

# 再复制源码并构建
COPY . .
RUN npm run build && mkdir -p /app/data

EXPOSE 3000
CMD ["npm", "start"]
