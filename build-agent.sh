#!/bin/sh
# Builds /agent/index.html from index.html: same app, but with its own manifest, title and iPhone name,
# so "Install" / "Add to Home Screen" from /agent/ installs the agent app (not the public site).
set -e
mkdir -p agent
sed -e 's#<link rel="manifest" href="/manifest.webmanifest">#<link rel="manifest" href="/agent.webmanifest"><meta name="robots" content="noindex">#' \
    -e 's#<meta name="apple-mobile-web-app-title" content="Cash Express">#<meta name="apple-mobile-web-app-title" content="Agents CX">#' \
    -e 's#<title>Cash Express Tchad Rwanda</title>#<title>Agents CX</title>#' \
    index.html > agent/index.html
