# Shared settings for the pre-commit and pre-push hooks (sourced, not run).
# Personal repos commit and push only as this GitHub user.

EXPECTED_NAME="Anuja Lamahewa"
EXPECTED_EMAIL="12027102+anujalamahewa@users.noreply.github.com"
EXPECTED_GITHUB_USER="anujalamahewa"

# ALLOW_OTHER_IDENTITY=1 skips the checks for one command, once the person
# who owns the repo has confirmed it.
confirmed() { [ "${ALLOW_OTHER_IDENTITY:-}" = "1" ]; }

email_of() { sed -n 's/.*<\(.*\)>.*/\1/p'; }

stop() {
  {
    echo ""
    echo "STOPPED: $1"
    shift
    for line in "$@"; do echo "  $line"; done
    echo ""
    echo "  Meant to do this? Confirm it for this one command:"
    echo "    ALLOW_OTHER_IDENTITY=1 git $HOOK_VERB ..."
    echo "  (Claude: don't confirm or use --no-verify yourself. Ask the user first.)"
    echo ""
  } >&2
  exit 1
}
