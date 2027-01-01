# The app as testers get it: the API and the built site in one image. See docs/setup/SETUP-Beta.md.

# 1. Build the site. Vite writes the Google client ID into the files, so it is needed here.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci
COPY client client
ARG VITE_GOOGLE_CLIENT_ID
RUN npm run build -w client

# 2. Run it, with only the server's own packages.
FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci --omit=dev -w server
COPY server server
COPY db db
COPY --from=build /app/client/dist client/dist
USER node
EXPOSE 4000
CMD ["node", "server/src/server.js"]
