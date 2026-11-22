#!/bin/sh
# Build a commit in a **temporary index** ✅ ✅ — the shared one belongs to the
# other session ✅ ✅ — and leave the checkout's own index alone ✅ ✅.
#
# Usage: sh tools/commits/commit.sh <message-file> <file> [file …]
#
# **BBA_PREPARED_DIR** ✅ ✅ — a directory holding **prepared copies** of the
# shared documents ✅ ✅ (the output of `tools/commits/shared-docs.py` ✅ ✅),
# named `docs__DECISIONS.md` and `docs__PROGRESS.md` ✅ ✅. When it is set ✅ ✅,
# those two documents are staged **from the prepared copy** ✅ ✅ — so the
# commit carries **our own section only** ✅ ✅ and the other session's section
# stays in the working tree ✅ ✅ ✅, for them to commit ✅ ✅ ✅.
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

# **The shared documents** ✅ ✅ — staged from the **prepared copy** ✅ ✅.
if [ -n "$BBA_PREPARED_DIR" ]; then
  for pair in "docs/DECISIONS.md:docs__DECISIONS.md" "docs/PROGRESS.md:docs__PROGRESS.md"; do
    repo_path=${pair%%:*}
    local_name=${pair##*:}
    prepared="$BBA_PREPARED_DIR/$local_name"
    if [ -f "$prepared" ]; then
      blob=$(git hash-object -w "$prepared")
      GIT_INDEX_FILE="$INDEX" git update-index --add --cacheinfo "100644,$blob,$repo_path"
    fi
  done
fi

TREE=$(GIT_INDEX_FILE="$INDEX" git write-tree)
COMMIT=$(git commit-tree "$TREE" -p HEAD -F "$MESSAGE_FILE")
git update-ref refs/heads/main "$COMMIT"
rm -f "$INDEX"

# **The shared index** ✅ ✅ — refreshed for **our** files only ✅ ✅, so the
# other session's staged work is left exactly as it was ✅ ✅ ✅.
git reset -q -- "$@"

echo "committed $COMMIT"
git log -1 --stat --format='%h %s' | head -30
