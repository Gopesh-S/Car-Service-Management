FROM node:22-alpine
WORKDIR /app
COPY server ./server
COPY client/dist ./client/dist
ENV AUTONEXA_MODE=public AUTONEXA_DATA=/data
VOLUME /data
CMD ["node","--no-warnings","server/server.mjs"]
