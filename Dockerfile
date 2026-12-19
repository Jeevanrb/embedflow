FROM node:22-slim

WORKDIR /app

# Install native build tools for better-sqlite3 if needed
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*

COPY package.json ./
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build

RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV PORT=3000
ENV SQLITE_PATH=/app/data/securebot.db

EXPOSE 3000

CMD ["npm", "start"]
