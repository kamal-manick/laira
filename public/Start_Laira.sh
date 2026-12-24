#!/bin/sh
# Linux launcher: opens Laira.html (next to this file) in its own window and profile.
# Extra arguments are passed to the browser.
dir=$(cd "$(dirname "$0")" && pwd)
page=$(printf '%s' "$dir/Laira.html" | sed 's/%/%25/g; s/ /%20/g; s/#/%23/g; s/?/%3F/g')
profile="${XDG_DATA_HOME:-$HOME/.local/share}/LAIRA-Profile"

for browser in microsoft-edge microsoft-edge-stable google-chrome google-chrome-stable chromium chromium-browser; do
  if command -v "$browser" >/dev/null 2>&1; then
    exec "$browser" --app="file://$page" --user-data-dir="$profile" --start-maximized "$@"
  fi
done

echo "Install Google Chrome, Microsoft Edge or Chromium to run LAIRA." >&2
exit 1
