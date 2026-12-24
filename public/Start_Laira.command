#!/bin/sh
# macOS launcher: opens Laira.html (next to this file) in its own window and profile.
dir=$(cd "$(dirname "$0")" && pwd)
page=$(printf '%s' "$dir/Laira.html" | sed 's/%/%25/g; s/ /%20/g; s/#/%23/g; s/?/%3F/g')
profile="$HOME/Library/Application Support/LAIRA-Profile"

for app in "Microsoft Edge" "Google Chrome" "Chromium"; do
  if open -Ra "$app" 2>/dev/null; then
    exec open -na "$app" --args --app="file://$page" --user-data-dir="$profile" --start-maximized
  fi
done

echo "Install Google Chrome or Microsoft Edge to run LAIRA." >&2
exit 1
