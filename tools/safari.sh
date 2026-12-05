#!/bin/bash
# Builds the Safari version on a Mac over SSH.
#
#   tools/safari.sh SSH_HOST
#
# Safari only loads web extensions that come inside a macOS app. This copies
# build/safari to the Mac, wraps it with Apple's safari-web-extension-converter
# in an Xcode project (with the app texts from safari/: locale catalog with
# English and German) and builds the app without a developer certificate
# (ad-hoc signature). The result is dist/<name>-<version>-safari.zip with
# "Forum Dark Mode.app".
#
# Such an app runs on the Mac it was built for once Safari allows unsigned
# extensions (Safari > Settings > Developer > "Allow unsigned extensions",
# asked again after every Safari restart). A version for other Macs and the
# App Store needs an Apple developer account.
set -euo pipefail

host=${1:?usage: tools/safari.sh SSH_HOST}
root=$(cd "$(dirname "$0")/.." && pwd)
name=synology-forum-dark-mode
version=$(node -p "require('$root/extension/manifest.base.json').version")
remote=/tmp/forumdark-safari

node "$root/build.mjs" --no-zip >/dev/null
ssh "$host" "rm -rf $remote && mkdir -p $remote/extension $remote/app"
scp -qr "$root/build/safari/." "$host:$remote/extension/"
scp -qr "$root/safari/." "$host:$remote/app/"

ssh "$host" bash -s <<EOF
set -euo pipefail
cd $remote
xcrun safari-web-extension-converter extension \
  --project-location project --app-name "Forum Dark Mode" \
  --bundle-identifier de.soulinfernode.forumdarkmode \
  --macos-only --copy-resources --no-open --no-prompt --force >converter.log 2>&1 \
  || { cat converter.log; exit 1; }
cd "project/Forum Dark Mode"
# Own window texts from a locale catalog and German menu titles.
/usr/bin/python3 $remote/app/patch_project.py $remote/app "Forum Dark Mode" "Forum Dark Mode.xcodeproj/project.pbxproj"
# The converter derives the app's id from its name; the extension's id must
# start with the app's, so both use the same prefix.
sed -i '' 's/"de\.soulinfernode\.Forum-Dark-Mode"/de.soulinfernode.forumdarkmode/g' "Forum Dark Mode.xcodeproj/project.pbxproj"
xcodebuild -scheme "Forum Dark Mode" -configuration Release -derivedDataPath ../../derived \
  CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM= \
  MARKETING_VERSION=$version CURRENT_PROJECT_VERSION=1 build >../../xcodebuild.log 2>&1 \
  || { tail -40 ../../xcodebuild.log; exit 1; }
cd $remote/derived/Build/Products/Release
ditto -c -k --keepParent "Forum Dark Mode.app" $remote/safari.zip
EOF

mkdir -p "$root/dist"
scp -q "$host:$remote/safari.zip" "$root/dist/$name-$version-safari.zip"
echo "built dist/$name-$version-safari.zip"
