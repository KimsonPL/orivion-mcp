FROM node:22-alpine

WORKDIR /app

COPY package.json LICENSE README.md server.json glama.json ./
COPY bin ./bin
COPY src ./src
COPY skills ./skills

RUN chown -R node:node /app
USER node

ENTRYPOINT ["node", "/app/bin/orivion-mcp.mjs"]
