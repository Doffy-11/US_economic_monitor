#!/usr/bin/env bash
# push.sh BRANCH: pushes the last commit to BRANCH. If the branch moved during the run, the commit is put on top of it
# and pushed again, three times at most. Never forced: a conflict stops here, and nothing is pushed.
set -euo pipefail
for attempt in 1 2 3; do
  if git push origin "HEAD:$1"; then exit 0; fi
  if ! git pull --rebase origin "$1"; then git rebase --abort || true; exit 1; fi
done
exit 1
