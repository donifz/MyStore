#!/bin/sh
# Dumps the MyStore database and uploads it to a private Cloudflare R2 bucket.
set -eu
: "${DATABASE_URL:?}" "${R2_ENDPOINT:?}" "${R2_BACKUP_BUCKET:?}"
: "${R2_BACKUP_ACCESS_KEY_ID:?}" "${R2_BACKUP_SECRET_ACCESS_KEY:?}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-7}"
case "$KEEP_DAYS" in
  '' | *[!0-9]* | 0) echo "BACKUP_KEEP_DAYS must be a positive number" >&2; exit 1 ;;
esac

export RCLONE_CONFIG=/dev/null
export RCLONE_CONFIG_R2_TYPE=s3
export RCLONE_CONFIG_R2_PROVIDER=Cloudflare
export RCLONE_CONFIG_R2_ENDPOINT="$R2_ENDPOINT"
export RCLONE_CONFIG_R2_REGION=auto
export RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true
export RCLONE_CONFIG_R2_ACCESS_KEY_ID="$R2_BACKUP_ACCESS_KEY_ID"
export RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$R2_BACKUP_SECRET_ACCESS_KEY"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
name="mystore-$(date -u +%Y%m%dT%H%M%SZ).dump"
target="r2:$R2_BACKUP_BUCKET/db"

pg_dump --format=custom --no-owner --no-acl --file="$work/$name" "$DATABASE_URL"
pg_restore --list "$work/$name" > /dev/null
rclone copyto "$work/$name" "$target/$name"
rclone check "$work" "$target" --one-way --size-only

# Reached only after a verified upload, so a broken job never removes old copies.
rclone delete "$target" --include 'mystore-*.dump' --min-age "${KEEP_DAYS}d"
echo "Backup uploaded: $name ($(wc -c < "$work/$name" | tr -d ' ') bytes)"
