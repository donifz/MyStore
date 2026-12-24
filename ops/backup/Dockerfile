# pg_dump must not be older than the production server (PostgreSQL 18).
FROM postgres:18-alpine
RUN apk add --no-cache rclone
COPY backup.sh /usr/local/bin/mystore-backup
USER postgres
ENTRYPOINT ["sh", "/usr/local/bin/mystore-backup"]
