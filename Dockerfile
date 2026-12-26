FROM node:24-slim AS telas
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx vite build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production FOOT98_DADOS=/dados HOST=0.0.0.0 PROXY=1
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && mkdir /dados && chown node:node /dados
COPY motor motor
COPY servidor servidor
COPY --from=telas /app/dist dist
USER node
VOLUME /dados
EXPOSE 9898
CMD ["node", "--disable-warning=ExperimentalWarning", "servidor/principal.ts"]
