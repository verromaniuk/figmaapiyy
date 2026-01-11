#!/bin/bash
# Simple script to pull changes from Figma
# Usage: ./pull.sh [FILE_KEY]

set -e

# Load environment variables from .env if it exists
if [ -f .env ]; then
  export $(cat .env | grep -v '^#' | xargs)
fi

# Get file key from argument or environment variable
FILE_KEY="${1:-${FIGMA_FILE_KEY}}"

if [ -z "$FILE_KEY" ]; then
  echo "Error: File key required"
  echo "Usage: ./pull.sh FILE_KEY"
  echo "   or: export FIGMA_FILE_KEY=your_file_key"
  exit 1
fi

# Check for access token
if [ -z "$FIGMA_ACCESS_TOKEN" ]; then
  echo "Error: FIGMA_ACCESS_TOKEN not set"
  echo "Set it in .env file or export it:"
  echo "  export FIGMA_ACCESS_TOKEN=your_token"
  exit 1
fi

echo "Pulling from Figma file: $FILE_KEY"
echo "Output: figma.snapshot.json"
echo ""

# Run the pull script
npm run pull -- --file-key="$FILE_KEY" --output=figma.snapshot.json

echo ""
echo "✓ Pull complete! Snapshot saved to figma.snapshot.json"
