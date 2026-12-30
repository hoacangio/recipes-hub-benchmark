# Serve the static production build directly using pre-built files.
ARG NGINX_IMAGE_TAG=1.27.5-alpine
FROM nginx:${NGINX_IMAGE_TAG}

ENV BACKEND_URL=http://backend:4000

COPY frontend/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY frontend/dist /usr/share/nginx/html
# nginx as a non-root user also needs write access to conf.d (envsubst template
# output), the cache dir, and the pid file location, not just the html root.
RUN chown -R nginx:nginx /usr/share/nginx/html /var/cache/nginx /etc/nginx/conf.d /var/run && \
    touch /var/run/nginx.pid && \
    chown nginx:nginx /var/run/nginx.pid
USER nginx

EXPOSE 5173

