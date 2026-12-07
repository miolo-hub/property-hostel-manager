FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json app.css *.mjs ./
CMD ["node", "server.mjs"]
