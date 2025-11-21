# syntax=docker/dockerfile:1.6

FROM nginx:1.27-alpine

ARG USER_ID=1000
ARG GROUP_ID=1000

RUN addgroup -g ${GROUP_ID} appuser \
    && adduser -D -G appuser -u ${USER_ID} appuser \
    && mkdir -p /var/cache/nginx /var/run/nginx /etc/nginx/certs \
    && chown -R appuser:appuser /var/cache/nginx /var/run/nginx /etc/nginx/certs

COPY nginx.conf /etc/nginx/nginx.conf

EXPOSE 8443

USER appuser

CMD ["nginx", "-g", "daemon off;"]
