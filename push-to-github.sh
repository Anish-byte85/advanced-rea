#!/usr/bin/env bash
# Advanced REA — push helper
# Commits all changes and pushes to your GitHub repository.
# Usage:  bash push-to-github.sh [remote-url]
set -euo pipefail
REMOTE_URL="${1:-https://github.com/Anish-byte85/advanced-rea.git}"
BRANCH="main"

if [ ! -d .git ]; then
  git init -b "$BRANCH" >/dev/null
else
  git checkout -B "$BRANCH" 2>/dev/null || true
fi
git add -A
git -c user.name="${GIT_AUTHOR_NAME:-Anish-byte85}" -c user.email="${GIT_AUTHOR_EMAIL:-Anish-byte85@users.noreply.github.com}" \
  commit -m "Advanced REA v0.4.0: agent build-verify-clone lab (21 tools), 2-doc layout" || echo "nothing to commit"
git remote remove origin 2>/dev/null || true
git remote add origin "$REMOTE_URL"
echo "Pushing to $REMOTE_URL (branch $BRANCH)…"
git push -u origin "$BRANCH" --force
echo "Done — https://github.com/Anish-byte85/advanced-rea"
