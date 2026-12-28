#!/usr/bin/env bash
# Legt einen Artikel und ein Foto an, sichert mit pg_dump und stellt in
# eine leere Datenbank wieder her. DATABASE_URL zeigt auf die Quelle.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root/backend"

: "${DATABASE_URL:?DATABASE_URL fehlt}"

source_url="$DATABASE_URL"
upload_dir="$root/backend/ci-uploads"
restore_upload="$root/backend/ci-uploads-restored"
backup_dir="$root/backend/ci-backups"
photo_key="CiFoto01.jpg"

rm -rf "$upload_dir" "$restore_upload" "$backup_dir"
mkdir -p "$upload_dir" "$restore_upload" "$backup_dir"
printf 'foto-inhalt-ci' > "$upload_dir/$photo_key"

export UPLOAD_DIR="$upload_dir"
export BACKUP_DIR="$backup_dir"
export BACKUP_S3_BUCKET=""
unset BACKUP_S3_ACCESS_KEY_ID BACKUP_S3_SECRET_ACCESS_KEY || true

npm run migration:run

psql "$source_url" -v ON_ERROR_STOP=1 <<SQL
INSERT INTO items (user_id, title)
VALUES ('00000000-0000-0000-0000-000000000000', 'CI-Sicherungsschrank');
INSERT INTO item_photos (item_id, url, storage_key)
SELECT id, '/uploads/${photo_key}', '${photo_key}'
FROM items
WHERE title = 'CI-Sicherungsschrank';
INSERT INTO receipts (user_id, item_id, filename, mime_type, size_bytes, content)
SELECT user_id, id, 'bon.pdf', 'application/pdf', 5, '%PDF-'
FROM items
WHERE title = 'CI-Sicherungsschrank';
SQL

npm run backup:create

mapfile -t archives < <(find "$backup_dir" -maxdepth 1 -type f -name 'resaleos-*.tar.gz' | sort)
if [[ "${#archives[@]}" -ne 1 ]]; then
  echo "Erwartet genau eine Sicherung, gefunden: ${#archives[@]}" >&2
  exit 1
fi

admin_url="${source_url%/*}/postgres"
psql "$admin_url" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS resale_restore;"
psql "$admin_url" -v ON_ERROR_STOP=1 -c "CREATE DATABASE resale_restore;"

export DATABASE_URL="${source_url%/*}/resale_restore"
export UPLOAD_DIR="$restore_upload"
npm run backup:restore -- "${archives[0]}"

title="$(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -tAc "SELECT title FROM items WHERE title = 'CI-Sicherungsschrank'")"
if [[ "$title" != "CI-Sicherungsschrank" ]]; then
  echo "Titel nach Wiederherstellung: '$title'" >&2
  exit 1
fi

receipt="$(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -tAc "SELECT convert_from(content, 'UTF8') FROM receipts WHERE filename = 'bon.pdf'")"
if [[ "$receipt" != "%PDF-" ]]; then
  echo "Beleg nach Wiederherstellung: '$receipt'" >&2
  exit 1
fi

if ! cmp -s "$upload_dir/$photo_key" "$restore_upload/$photo_key"; then
  echo "Das Foto nach der Wiederherstellung fehlt oder ist anders." >&2
  exit 1
fi

table="$(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -tAc "SELECT to_regclass('public.backup_runs')")"
if [[ "$table" != "backup_runs" ]]; then
  echo "Tabelle backup_runs fehlt nach der Wiederherstellung: '$table'" >&2
  exit 1
fi

if npm run backup:restore -- "${archives[0]}"; then
  echo "Eine zweite Wiederherstellung in die gefüllte Datenbank hätte scheitern müssen." >&2
  exit 1
fi

echo "Sicherung und Wiederherstellung geprüft."
