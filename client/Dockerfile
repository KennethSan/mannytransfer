# syntax=docker/dockerfile:1.6

FROM node:20-alpine AS base

USER node
WORKDIR /app

FROM base AS app

WORKDIR /app

COPY --chown=node:node package*.json* ./

RUN if [ -f package.json ]; then \
        npm install; \
    fi

COPY --chown=node:node . .

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]
