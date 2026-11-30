#!/bin/sh
# Installs the identity hooks into a repo and sets its commit identity and
# push account. Usage: sh githooks/install.sh /path/to/repo
set -e
here="$(cd "$(dirname "$0")" && pwd)"
repo="${1:?usage: install.sh /path/to/repo}"
. "$here/identity.sh"

hooks="$(git -C "$repo" rev-parse --absolute-git-dir)/hooks"
for f in identity.sh pre-commit pre-push; do cp "$here/$f" "$hooks/$f"; done
chmod +x "$hooks/pre-commit" "$hooks/pre-push"

git -C "$repo" config user.name "$EXPECTED_NAME"
git -C "$repo" config user.email "$EXPECTED_EMAIL"

url=$(git -C "$repo" remote get-url origin)
case "$url" in
  https://github.com/*) git -C "$repo" remote set-url origin "https://$EXPECTED_GITHUB_USER@${url#https://}" ;;
esac
echo "$repo: hooks installed, commits as $EXPECTED_EMAIL, origin $(git -C "$repo" remote get-url origin)"
