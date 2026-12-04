#!/bin/sh
# Copy the packages a host vendors into it, byte for byte: core, dom, geo and spacefast, source only.
#   scripts/copy-to-host.sh <the host's packages folder>      e.g. ../spacefast-monorepo/packages
# The host keeps them as ua-core, ua-dom, ua-geo and ua-spacefast, with its own package.json in each. Nothing is
# rewritten, so every tsconfig there that reaches them allows .ts imports (docs/host-guide.md). The commit copied is written to
# ua-core/UPSTREAM, so the host says which source it has.
set -eu
here=$(cd "$(dirname "$0")/.." && pwd)
to=${1:?"Give the host's packages folder: scripts/copy-to-host.sh ../spacefast-monorepo/packages"}
# All four first: one missing would stop the copy halfway, with core new and the rest old.
for p in core dom geo spacefast; do [ -d "$to/ua-$p" ] || { echo "$to has no ua-$p. Give the folder that holds ua-core, ua-dom, ua-geo and ua-spacefast." >&2; exit 1; }; done
[ -z "$(git -C "$here" status --porcelain -- packages)" ] || { echo "packages/ has changes that are not committed. Commit them first: the copy is named by its commit." >&2; exit 1; }
for p in core dom geo spacefast; do rsync -a --delete "$here/packages/$p/src/" "$to/ua-$p/src/"; done
rsync -a --delete "$here/packages/core/schema/" "$to/ua-core/schema/"
rsync -a --delete "$here/packages/geo/shapes/" "$to/ua-geo/shapes/"
rsync -a --delete "$here/packages/geo/scripts/" "$to/ua-geo/scripts/"
git -C "$here" rev-parse HEAD > "$to/ua-core/UPSTREAM"
echo "Copied $(git -C "$here" rev-parse --short HEAD) to $to. Typecheck and test the host before committing it."
