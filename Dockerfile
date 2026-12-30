FROM node:24-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm ci

COPY . .

ARG PUBLIC_SITE_URL=https://alex-rivera.com
ARG PUBLIC_PREVIEW_MODE=true

ENV PUBLIC_SITE_URL=$PUBLIC_SITE_URL
ENV PUBLIC_PREVIEW_MODE=$PUBLIC_PREVIEW_MODE

RUN npm run build

RUN npm prune --omit=dev

FROM node:24-bookworm-slim AS production

WORKDIR /app

ENV NODE_ENV=production
ENV NEXO_HOST=0.0.0.0
ENV NEXO_PORT=4563
ENV NEXO_DATA_DIR=/app/.nexo

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY --from=build /app/src ./src

RUN mkdir -p /app/.nexo /app/server/private \
    && chown -R node:node /app/.nexo /app/server/private

USER node

EXPOSE 4563

CMD ["npm", "start"]