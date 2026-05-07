#!/bin/bash

# Only allow builds for the 'main' and 'staging' branches
if [[ "$VERCEL_GIT_COMMIT_REF" == "main" || "$VERCEL_GIT_COMMIT_REF" == "staging" ]] ; then
  # Proceed with the build
  echo "✅ - Build can proceed"
  exit 1;
else
  # Skip the build
  echo "🛑 - Build cancelled"
  exit 0;
fi
