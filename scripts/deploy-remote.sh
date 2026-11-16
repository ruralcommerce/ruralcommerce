#!/usr/bin/env bash
set -euo pipefail

# Safe production deploy: update code from Git without losing runtime data.
# Backs up server-only / gitignored content before `git reset --hard`.

ROOT="${1:-/var/www/ruralcommerce}"
BACKUP_ROOT="/var/backups/ruralcommerce-deploy"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP="$BACKUP_ROOT/$STAMP"
LATEST="$BACKUP_ROOT/latest"
LEGACY_INSCRIPTIONS_BACKUP="/var/backups/ruralcommerce-project-inscriptions.json"
KEEP_BACKUPS=15

cd "$ROOT"

log() {
  echo "[deploy-remote] $*"
}

backup_path() {
  local rel="$1"
  local src="$ROOT/$rel"

  if [ -e "$src" ]; then
    mkdir -p "$(dirname "$BACKUP/$rel")"
    cp -a "$src" "$BACKUP/$rel"
    log "backup: $rel"
  fi
}

merge_dir_from_backup() {
  local rel="$1"
  local mode="${2:-update}"

  if [ ! -d "$BACKUP/$rel" ]; then
    return 0
  fi

  mkdir -p "$ROOT/$rel"

  if [ "$mode" = "full" ]; then
    rsync -a "$BACKUP/$rel/" "$ROOT/$rel/"
  else
    rsync -a --update "$BACKUP/$rel/" "$ROOT/$rel/"
  fi

  log "restored: $rel ($mode)"
}

mkdir -p "$BACKUP_ROOT" "$ROOT/data"

log "Starting backup in $BACKUP"

# Project enrollments + diagnoses (gitignored)
backup_path "data/project-inscriptions.json"
backup_path "data/project-push-subscriptions.json"
backup_path "data/project-broadcast-log.json"
backup_path "data/project-investments.json"
backup_path "data/sementes.json"
backup_path "data/sementes-lotes.json"
backup_path "data/marca-contracts.json"
backup_path "data/marca-catalog.json"
backup_path "data/intranet-users.json"
backup_path "data/actividades.json"
backup_path "data/actividades-signatures"
backup_path "data/project-participant-invites.json"

# Production secrets (gitignored)
backup_path ".env.production.local"

# Editor content (tracked in git, but server may have unpushed drafts)
if [ -d "$ROOT/public/page-layouts" ]; then
  mkdir -p "$BACKUP/public"
  cp -a "$ROOT/public/page-layouts" "$BACKUP/public/"
  log "backup: public/page-layouts/"
fi

if [ -d "$ROOT/public/blog-posts" ]; then
  mkdir -p "$BACKUP/public"
  cp -a "$ROOT/public/blog-posts" "$BACKUP/public/"
  log "backup: public/blog-posts/"
fi

# Media uploads (runtime only; never pushed by editor API)
if [ -d "$ROOT/public/images/uploads" ]; then
  mkdir -p "$BACKUP/public/images"
  cp -a "$ROOT/public/images/uploads" "$BACKUP/public/images/"
  log "backup: public/images/uploads/"
fi

# Only runtime Drive cache — library/ is tracked in git and must not be overwritten
if [ -d "$ROOT/public/images/marca/drive" ]; then
  mkdir -p "$BACKUP/public/images/marca"
  cp -a "$ROOT/public/images/marca/drive" "$BACKUP/public/images/marca/"
  log "backup: public/images/marca/drive/"
fi

if [ -f "$ROOT/data/project-inscriptions.json" ]; then
  cp "$ROOT/data/project-inscriptions.json" "$LEGACY_INSCRIPTIONS_BACKUP"
fi

ln -sfn "$BACKUP" "$LATEST"

if git rev-parse origin/master >/dev/null 2>&1; then
  UNPUSHED="$(git rev-list origin/master..HEAD 2>/dev/null | wc -l | tr -d ' ')"
  if [ "${UNPUSHED:-0}" -gt 0 ]; then
    log "WARNING: $UNPUSHED unpushed commit(s) on server — saving patch before reset"
    mkdir -p "$BACKUP/git"
    git log origin/master..HEAD --oneline > "$BACKUP/git/unpushed-commits.txt" || true
    git diff origin/master..HEAD > "$BACKUP/git/unpushed.patch" || true
  fi
fi

git fetch origin
git reset --hard origin/master

# Gitignored runtime files: always restore from backup
if [ -f "$BACKUP/data/project-inscriptions.json" ]; then
  mkdir -p "$ROOT/data"
  cp -a "$BACKUP/data/project-inscriptions.json" "$ROOT/data/project-inscriptions.json"
  log "restored: data/project-inscriptions.json"
elif [ -f "$LEGACY_INSCRIPTIONS_BACKUP" ]; then
  mkdir -p "$ROOT/data"
  cp -a "$LEGACY_INSCRIPTIONS_BACKUP" "$ROOT/data/project-inscriptions.json"
  log "restored: data/project-inscriptions.json (legacy backup)"
elif [ ! -f "$ROOT/data/project-inscriptions.json" ]; then
  mkdir -p "$ROOT/data"
  if [ -f "$ROOT/data/project-inscriptions.example.json" ]; then
    cp "$ROOT/data/project-inscriptions.example.json" "$ROOT/data/project-inscriptions.json"
  else
    printf '[]\n' > "$ROOT/data/project-inscriptions.json"
  fi
  log "seeded: data/project-inscriptions.json"
fi

if [ -f "$BACKUP/data/project-push-subscriptions.json" ]; then
  mkdir -p "$ROOT/data"
  cp -a "$BACKUP/data/project-push-subscriptions.json" "$ROOT/data/project-push-subscriptions.json"
  log "restored: data/project-push-subscriptions.json"
fi

if [ -f "$BACKUP/data/project-broadcast-log.json" ]; then
  mkdir -p "$ROOT/data"
  cp -a "$BACKUP/data/project-broadcast-log.json" "$ROOT/data/project-broadcast-log.json"
  log "restored: data/project-broadcast-log.json"
fi

if [ -f "$BACKUP/data/project-investments.json" ]; then
  mkdir -p "$ROOT/data"
  cp -a "$BACKUP/data/project-investments.json" "$ROOT/data/project-investments.json"
  log "restored: data/project-investments.json"
elif [ ! -f "$ROOT/data/project-investments.json" ]; then
  mkdir -p "$ROOT/data"
  if [ -f "$ROOT/data/project-investments.example.json" ]; then
    cp "$ROOT/data/project-investments.example.json" "$ROOT/data/project-investments.json"
  else
    printf '[]\n' > "$ROOT/data/project-investments.json"
  fi
  log "seeded: data/project-investments.json"
fi

if [ -f "$BACKUP/data/sementes.json" ]; then
  mkdir -p "$ROOT/data"
  cp -a "$BACKUP/data/sementes.json" "$ROOT/data/sementes.json"
  log "restored: data/sementes.json"
elif [ ! -f "$ROOT/data/sementes.json" ]; then
  mkdir -p "$ROOT/data"
  if [ -f "$ROOT/data/sementes.example.json" ]; then
    cp "$ROOT/data/sementes.example.json" "$ROOT/data/sementes.json"
  else
    printf '{ "room": { "flipAt": null }, "seeds": [] }\n' > "$ROOT/data/sementes.json"
  fi
  log "seeded: data/sementes.json"
fi

if [ -f "$BACKUP/data/sementes-lotes.json" ]; then
  mkdir -p "$ROOT/data"
  cp -a "$BACKUP/data/sementes-lotes.json" "$ROOT/data/sementes-lotes.json"
  log "restored: data/sementes-lotes.json"
elif [ ! -f "$ROOT/data/sementes-lotes.json" ]; then
  mkdir -p "$ROOT/data"
  printf '{ "lotes": [] }\n' > "$ROOT/data/sementes-lotes.json"
  log "seeded: data/sementes-lotes.json"
fi

if [ -f "$BACKUP/data/marca-contracts.json" ]; then
  mkdir -p "$ROOT/data"
  cp -a "$BACKUP/data/marca-contracts.json" "$ROOT/data/marca-contracts.json"
  log "restored: data/marca-contracts.json"
elif [ ! -f "$ROOT/data/marca-contracts.json" ]; then
  mkdir -p "$ROOT/data"
  if [ -f "$ROOT/data/marca-contracts.example.json" ]; then
    cp "$ROOT/data/marca-contracts.example.json" "$ROOT/data/marca-contracts.json"
  else
    printf '{ "contracts": [] }\n' > "$ROOT/data/marca-contracts.json"
  fi
  log "seeded: data/marca-contracts.json"
fi

if [ -f "$BACKUP/data/marca-catalog.json" ]; then
  mkdir -p "$ROOT/data"
  cp -a "$BACKUP/data/marca-catalog.json" "$ROOT/data/marca-catalog.json"
  log "restored: data/marca-catalog.json"
elif [ ! -f "$ROOT/data/marca-catalog.json" ]; then
  mkdir -p "$ROOT/data"
  if [ -f "$ROOT/data/marca-catalog.example.json" ]; then
    cp "$ROOT/data/marca-catalog.example.json" "$ROOT/data/marca-catalog.json"
  else
    printf '{ "images": [] }\n' > "$ROOT/data/marca-catalog.json"
  fi
  log "seeded: data/marca-catalog.json"
fi

if [ -f "$BACKUP/data/intranet-users.json" ]; then
  mkdir -p "$ROOT/data"
  cp -a "$BACKUP/data/intranet-users.json" "$ROOT/data/intranet-users.json"
  log "restored: data/intranet-users.json"
fi

if [ -f "$BACKUP/data/actividades.json" ]; then
  mkdir -p "$ROOT/data"
  cp -a "$BACKUP/data/actividades.json" "$ROOT/data/actividades.json"
  log "restored: data/actividades.json"
fi

merge_dir_from_backup "data/actividades-signatures" "full"

if [ -f "$BACKUP/data/project-participant-invites.json" ]; then
  mkdir -p "$ROOT/data"
  cp -a "$BACKUP/data/project-participant-invites.json" "$ROOT/data/project-participant-invites.json"
  log "restored: data/project-participant-invites.json"
elif [ ! -f "$ROOT/data/project-participant-invites.json" ]; then
  mkdir -p "$ROOT/data"
  printf '[]\n' > "$ROOT/data/project-participant-invites.json"
  log "seeded: data/project-participant-invites.json"
fi

if [ -f "$BACKUP/.env.production.local" ]; then
  cp -a "$BACKUP/.env.production.local" "$ROOT/.env.production.local"
  log "restored: .env.production.local"
fi

# Tracked editor JSON: merge newer / server-only files from backup
merge_dir_from_backup "public/page-layouts" "update"
merge_dir_from_backup "public/blog-posts" "update"

# Uploads: full merge (runtime library; not in git)
merge_dir_from_backup "public/images/uploads" "full"
# marca/library comes from git; only restore Drive cache
merge_dir_from_backup "public/images/marca/drive" "full"

if [ -d "$BACKUP_ROOT" ]; then
  mapfile -t OLD_BACKUPS < <(ls -1dt "$BACKUP_ROOT"/[0-9]* 2>/dev/null || true)
  if [ "${#OLD_BACKUPS[@]}" -gt "$KEEP_BACKUPS" ]; then
    for old in "${OLD_BACKUPS[@]:$KEEP_BACKUPS}"; do
      if [ "$old" != "$BACKUP" ]; then
        rm -rf "$old"
      fi
    done
  fi
fi

if ! grep -q "client_max_body_size 25m" /etc/nginx/sites-available/ruralcommerce 2>/dev/null; then
  log "WARNING: nginx is missing client_max_body_size 25m — video uploads may fail"
fi

npm install
npm run build
pm2 restart ruralcommerce --update-env

log "Deploy complete"
log "Backup kept at: $BACKUP"
log "Symlink: $LATEST"
