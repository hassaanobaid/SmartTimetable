FROM node:22-alpine

WORKDIR /app/server

COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev

COPY server/ ./
COPY frontend/ /app/frontend/
COPY database/ /app/database/

ENV NODE_ENV=production

EXPOSE 8080
CMD ["sh", "-c", "npm run setup-db && npm start"]
