#!/bin/bash
# Called by aws-shared-pipeline's deploy-stage.yml. The site has no backend:
# everything it needs (S3 + CloudFront) is provisioned by aws-infra from
# infra/<stage>.yaml, and the build is uploaded by ci-build-web.sh.
set -euo pipefail
echo "No backend to deploy for stage $1"
