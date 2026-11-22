#!/bin/sh
# Build a commit in a **temporary index** ✅ ✅ — the shared one belongs to the
# other session ✅ ✅ — and leave the checkout's own index alone ✅ ✅.
#
# Usage: sh tools/commits/commit.sh <message-file> <file> [file …]
set -e
cd "/home/dsi67040/dsi122lab/BOT BOSS ARENA"

MESSAGE_FILE="$1"
shift

INDEX=/tmp/bba-commit-index
rm -f "$INDEX"
GIT_INDEX_FILE="$INDEX" git read-tree HEAD

for file in "$@"; do
  GIT_INDEX_FILE="$INDEX" git add -- "$file"
done

TREE=$(GIT_INDEX_FILE="$INDEX" git write-tree)
COMMIT=$(git commit-tree "$TREE" -p HEAD -F "$MESSAGE_FILE")
git update-ref refs/heads/main "$COMMIT"
rm -f "$INDEX"

# **The shared index** ✅ ✅ — refreshed for **our** files only ✅ ✅, so the
# other session's staged work is left exactly as it was ✅ ✅ ✅.
git reset -q -- "$@"

echo "committed $COMMIT"
git log -1 --stat --format='%h %s' | head -30
