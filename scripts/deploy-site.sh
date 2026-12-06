#!/usr/bin/env bash
# Publish dist/ to the site bucket and invalidate CloudFront.
# Hashed files under assets/ are cached for a year; everything else (index.html, sw.js,
# manifest, icons) is revalidated on every load so a new version reaches the phone quickly.
set -euo pipefail
: "${SITE_BUCKET:?}" "${DISTRIBUTION_ID:?}"
test -f dist/index.html
aws s3 sync dist/assets "s3://${SITE_BUCKET}/assets" --delete \
  --cache-control "public,max-age=31536000,immutable"
aws s3 sync dist "s3://${SITE_BUCKET}" --delete --exclude "assets/*" \
  --cache-control "no-cache"
aws cloudfront create-invalidation --distribution-id "${DISTRIBUTION_ID}" --paths "/*" \
  --query 'Invalidation.Id' --output text
