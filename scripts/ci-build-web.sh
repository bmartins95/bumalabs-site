#!/bin/bash
# Called by aws-shared-pipeline's deploy-stage.yml with WEB_BUCKET_NAME and
# WEB_DISTRIBUTION_ID read from SSM (/bumalabs-site/<stage>/...).
set -euo pipefail
STAGE=$1

npm ci
SITE_STAGE="$STAGE" npm run build

if [ -n "${WEB_BUCKET_NAME:-}" ]; then
  # Hashed assets are immutable and deliberately never deleted: a browser
  # holding a cached page must keep resolving its old asset URLs.
  aws s3 sync dist/_astro/ "s3://$WEB_BUCKET_NAME/_astro/" \
    --cache-control "public,max-age=31536000,immutable"
  # Pages and other unhashed files: browsers revalidate on every visit,
  # CloudFront keeps them until the invalidation below.
  aws s3 sync dist/ "s3://$WEB_BUCKET_NAME" --delete --exclude "_astro/*" \
    --cache-control "public,max-age=0,s-maxage=31536000,must-revalidate"
  aws cloudfront create-invalidation --distribution-id "$WEB_DISTRIBUTION_ID" --paths "/*"
fi
