FROM node:22-alpine AS builder

WORKDIR /app

COPY f1-web/package*.json ./
RUN npm ci
COPY f1-web/ ./
RUN npm run build

FROM nginx:alpine

COPY --from=builder /app/dist /usr/share/nginx/html
COPY f1-web/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
