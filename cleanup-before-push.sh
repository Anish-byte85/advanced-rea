#!/usr/bin/env bash
# Advanced REA — optional cleanup before pushing to GitHub
# Deletes heavy upstream folders NOT needed at runtime + build junk.
# Everything here still works afterwards: extensions/rea-lab tools, docs, READMEs.
set -euo pipefail
cd "$(dirname "$0")"

echo "Before: $(du -sh . --exclude=.git | cut -f1)"

# Build artifacts (always safe — regenerated on next build)
rm -rf extensions/rea-lab/templates/android-demo-app/rea-lab-build
rm -f  extensions/rea-lab/examples/*.idsig extensions/rea-lab/rea-lab-preview.png

# Fresh git history (your own repo, not upstream's 217MB history)
rm -rf .git

# Heavy upstream folders not needed for runtime (optional deletions)
rm -rf website          # 19M — rea.tools marketing site source (not needed)
rm -rf tests            # 33M — upstream test suites (not needed at runtime)
rm -rf scripts          # 6M  — upstream build tooling (only for building upstream core)
rm -rf .github          # upstream CI workflows
rm -rf .cursor-plugin   # upstream editor plugin registration

echo "After:  $(du -sh . | cut -f1)"
echo "Cleanup done. Now run: bash push-to-github.sh"
