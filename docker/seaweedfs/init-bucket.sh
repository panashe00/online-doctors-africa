#!/bin/sh
set -eu

: "${SEAWEEDFS_MASTER:?SEAWEEDFS_MASTER is required}"
: "${SEAWEEDFS_FILER:?SEAWEEDFS_FILER is required}"
: "${SEAWEEDFS_BUCKET:?SEAWEEDFS_BUCKET is required}"

master=${SEAWEEDFS_MASTER#http://}
attempt=0
while :; do
  if bucket_list=$(printf 's3.bucket.list\n' | weed shell -master="$master" -filer="$SEAWEEDFS_FILER" 2>&1); then
    break
  fi
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 30 ]; then
    echo "SeaweedFS S3 was not ready after 30 attempts" >&2
    exit 1
  fi
  sleep 1
done

if printf '%s\n' "$bucket_list" | grep -Fq "$SEAWEEDFS_BUCKET"; then
  echo "SeaweedFS bucket '$SEAWEEDFS_BUCKET' already exists"
else
  printf 's3.bucket.create -name %s\n' "$SEAWEEDFS_BUCKET" | weed shell -master="$master" -filer="$SEAWEEDFS_FILER"
  echo "Created SeaweedFS bucket '$SEAWEEDFS_BUCKET'"
fi
