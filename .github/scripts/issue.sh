#!/usr/bin/env bash
# issue.sh TITLE FILE: keeps one open issue in step with FILE. Text in the file: the issue is
# opened (GitHub emails the owner) or, if the text changed, updated with a comment. An empty
# file: the issue is closed. The same text twice sends nothing twice.
set -euo pipefail
title=$1 file=$2
number=$(gh issue list --state open --json number,title --jq ".[] | select(.title == \"$title\") | .number" | head -1)
if [ ! -s "$file" ] || ! grep -q '[^[:space:]]' "$file"; then
  if [ -n "$number" ]; then gh issue close "$number" --comment "Solved: nothing left to report."; fi
elif [ -z "$number" ]; then
  gh issue create --title "$title" --body-file "$file" --assignee "$GITHUB_REPOSITORY_OWNER"
elif [ "$(gh issue view "$number" --json body --jq .body | tr -d '\r')" != "$(cat "$file")" ]; then
  gh issue edit "$number" --body-file "$file"
  gh issue comment "$number" --body-file "$file"
fi
