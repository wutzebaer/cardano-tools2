#!/bin/sh
# Fetches the API description of Koios and points it at the instance of cardano-tools.io: server, examples and a
# note up front, without the endpoints this instance does not have (Ogmios). The result is committed as public/specs/koios.yaml, the page /koios shows it.
# Run it again with a new version and checksum when the Koios instance is updated.
set -eu
VERSION=${1:-v1.4.3}
SHA256=${2:-2b06e2e589877d8fa4e4bc84915a2b65f6696dd9e00ee2f0b6c2f8532199d373}
cd "$(dirname "$0")/.."
out=public/specs/koios.yaml
mkdir -p public/specs
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
curl -fsSL "https://raw.githubusercontent.com/cardano-community/koios-artifacts/$VERSION/specs/results/koiosapi-mainnet.yaml" -o "$tmp"
echo "$SHA256  $tmp" | sha256sum -c - >/dev/null
awk '
  /^servers:/ { print; print "  - url: https://koios.cardano-tools.io/api/v1"; print "    description: cardano-tools.io (Mainnet)"; skip=1; next }
  skip && /^[^ ]/ { skip=0 }
  skip { next }
  # this instance runs no Ogmios: its endpoint would only answer with an error
  /^  \/ogmios:/ || /^  - name: Ogmios$/ { drop=1; next }
  drop && (/^  \// || /^  - name:/ || /^[^ ]/) { drop=0 }
  drop { next }
  /^  description: \|$/ && !noted {
    print
    print "    **Koios instance of [cardano-tools.io](https://cardano-tools.io)** (stake pool [TOOLS]), served from our own cardano-db-sync."
    print "    No token needed; limits per IP: 100 requests per 10 seconds and 50,000 per day (HTTP 429 beyond that), a query is stopped after 30 seconds. Submitting transactions (/submittx) has its own limit: 10 per minute and 1,000 per day per IP. Data can lag behind the chain while db-sync catches up, see `/tip`."
    print ""
    noted=1; next
  }
  { print }
' "$tmp" | sed 's#https://api\.koios\.rest/api/v1#https://koios.cardano-tools.io/api/v1#g' > "$out"
grep -q '^  - url: https://koios.cardano-tools.io/api/v1$' "$out"
grep -q 'Koios instance of' "$out"
! grep -q 'api\.koios\.rest/api/v1' "$out"
! grep -q -e '^  /ogmios:' -e '^  - name: Ogmios$' "$out"
grep -q '^  /submittx:' "$out"
echo "$out written from koios-artifacts $VERSION, $(wc -l < "$out") lines"
