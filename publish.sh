#!/usr/bin/env bash
# Sync the five guide workspaces into this repo and push it to GitHub Pages.
#
#   ./publish.sh                  sync, check, show the diff, ask, commit, push
#   ./publish.sh --dry-run        sync and check into a temporary copy, show the diff; this repo is left as it is
#   ./publish.sh --build <folder> sync and check into <folder> (new or empty), to look at the site before publishing
#   --plan-from <checkout>        after --dry-run or --build: take the SDE2 plan from another checkout of it, such as
#                                 a branch's worktree, to see that branch's site before it is merged. The checkout
#                                 sits beside the guide workspaces, as a worktree here does: its checks follow links
#                                 into them
#
# Sources are the sibling folders in ~/personal/study-guides. They are only read, never written.
set -euo pipefail

SITE="$(cd "$(dirname "$0")" && pwd)"
SRC="$(dirname "$SITE")"
MODE=publish
PLAN="$SRC/sde2-plan"
usage() { echo "usage: publish.sh [--dry-run | --build <folder>] [--plan-from <checkout>]" >&2; exit 2; }
case "${1:-}" in
  "") ;;
  --dry-run) MODE=dry; shift ;;
  --build) MODE=build; OUT="${2:?usage: publish.sh --build <folder>}"; shift 2 ;;
  *) usage ;;
esac
# A publish always takes the plan from its own checkout: only a look at the site may take it from elsewhere.
if [[ $# -gt 0 ]]; then
  [[ $1 == --plan-from && $# -eq 2 ]] || usage
  PLAN="$2"
fi

# Where the site is assembled: this repo for a publish, otherwise a copy of its last commit.
DEST="$SITE"
if [[ $MODE == build ]]; then
  if [[ -e "$OUT" && -n "$(ls -A "$OUT")" ]]; then
    echo "refusing to build into $OUT: it isn't empty" >&2
    exit 1
  fi
  DEST="$OUT"
elif [[ $MODE == dry ]]; then
  TMP="$(mktemp -d)"
  trap 'rm -rf "$TMP"' EXIT
  DEST="$TMP/site"
fi
if [[ $DEST != "$SITE" ]]; then
  mkdir -p "$DEST"
  git -C "$SITE" archive HEAD | tar -x -C "$DEST"
fi

sync() { rsync -a --delete --exclude .DS_Store "$@"; }

echo "check: every guide has a current flowchart in all three workspaces"
for ws in interview-prep system-design-school resume-mastery; do
  python3 "$SRC/$ws/build_flowcharts.py" --check --require-all || {
    echo "flowcharts in $ws are stale or missing; draw any missing flows/NNNN.flow, run python3 build_flowcharts.py there, then publish again" >&2
    exit 1
  }
done
python3 "$SITE/tools/flow_privacy.py" "$SRC/resume-mastery"

echo "check: sde2-plan card rules and tests"
(cd "$PLAN" && .githooks/pre-commit) || {
  echo "sde2-plan checks failed; fix them there, then publish again" >&2
  exit 1
}

echo "sync: interview-prep, system-design-school, resume-mastery"
sync --exclude README.md --exclude docs/ --exclude flows/ --exclude '*.py' --exclude .superpowers/ --exclude .git/ --exclude .gitignore "$SRC/interview-prep/" "$DEST/interview-prep/"
for course in system-design-school resume-mastery; do
  for dir in lessons reference assets; do
    mkdir -p "$DEST/$course"
    sync "$SRC/$course/$dir/" "$DEST/$course/$dir/"
  done
done

echo "sync: agent-questions"
sync --exclude README.md --exclude docs/ --exclude tools/ --exclude tests/ --exclude .superpowers/ --exclude .pytest_cache/ --exclude .git/ --exclude .gitignore "$SRC/agent-questions/" "$DEST/agent-questions/"

echo "sync: sde2-plan"
sync "$PLAN/site/" "$DEST/sde2-plan/"

python3 "$SITE/tools/check.py" "$DEST"

if [[ $MODE == build ]]; then
  echo "Built $DEST"
  exit 0
fi

# What is staged: a count of files for each workspace, so one that is waiting unnoticed is seen, then the list's end.
show_changes() {
  echo "Changes by workspace:"
  git -C "$SITE" diff --cached --name-only | cut -d/ -f1 | sort | uniq -c
  git -C "$SITE" diff --cached --stat | tail -25
}

# A dry run compares the copy with the last publish through a scratch index, so this repo's index and files stay as
# they are.
if [[ $MODE == dry ]]; then
  export GIT_INDEX_FILE="$TMP/index"
  git -C "$SITE" --work-tree="$DEST" add -A
  if git -C "$SITE" diff --cached --quiet; then
    echo "Nothing changed since the last publish."
  else
    show_changes
    echo "Dry run: nothing committed."
  fi
  unset GIT_INDEX_FILE
  [[ -z "$(git -C "$SITE" status --porcelain)" ]] || echo "Note: this repo has uncommitted changes; the dry run left them out, a publish would include them."
  exit 0
fi

cd "$SITE"
email="$(git config user.email || true)"
if [[ -z "$email" || "$email" == *@cloudsufi.com ]]; then
  echo "refusing to commit as '${email:-<unset>}': expected the personal identity from ~/.gitconfig-personal" >&2
  exit 1
fi

unstage() { git reset -q 2>/dev/null || git rm -rq --cached . ; }

git add -A
if git diff --cached --quiet; then
  echo "Nothing changed since the last publish."
  exit 0
fi
show_changes

read -r -p "Publish these changes as $email? [y/N] " answer
if [[ "$answer" != [yY] ]]; then
  unstage
  echo "Aborted."
  exit 1
fi

git commit -q -m "Publish $(date +%F)"
git push -q origin main

owner="$(git remote get-url origin | sed -E 's#.*github\.com[:/]([^/]+)/.*#\1#')"
repo="$(basename "$(git remote get-url origin)" .git)"
echo "Pushed. Waiting for GitHub Pages to deploy it (up to 10 minutes)..."
"$SITE/tools/wait_for_pages.sh" "$owner" "$repo" "$(git rev-parse HEAD)"
