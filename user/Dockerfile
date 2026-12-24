FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci
COPY . .
# Vite bakes VITE_* vars into the built JS at build time, not read at
# container runtime — pass the real API origin as a build arg when building
# this image for a specific deployment. Note: this app's own var name is
# VITE_API_BASE_URL, not VITE_API_URL like admin/seller (pre-existing
# inconsistency, documented in each app's own .env.example rather than
# renamed, to avoid touching working code for a cosmetic fix).
ARG VITE_API_BASE_URL=http://localhost:5000/api
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ARG VITE_UNDER_DEVELOPMENT=true
ENV VITE_UNDER_DEVELOPMENT=$VITE_UNDER_DEVELOPMENT
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
