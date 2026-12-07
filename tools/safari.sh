#!/bin/bash
# Builds the Safari version on a Mac over SSH.
#
#   tools/safari.sh SSH_HOST [TEAM_ID]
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
#
# With TEAM_ID the app is signed by Xcode for that team instead (automatic
# signing, "Apple Development" certificate). A free Apple ID works too: add
# it in Xcode > Settings > Accounts on the Mac; its "Personal Team" ID is
# shown there and in the keychain's "Apple Development" certificate. Signing
# needs someone logged in at the Mac's screen (for example with automatic
# login): the build then runs in that session.
set -euo pipefail

host=${1:?usage: tools/safari.sh SSH_HOST [TEAM_ID]}
team=${2:-}
if [ -n "$team" ]; then
  signing="CODE_SIGN_STYLE=Automatic DEVELOPMENT_TEAM=$team -allowProvisioningUpdates"
else
  signing="CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM="
fi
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
cat >$remote/xcodebuild.sh <<'BUILD'
#!/bin/sh
cd "$remote/project/Forum Dark Mode"
xcodebuild -scheme "Forum Dark Mode" -configuration Release -derivedDataPath ../../derived \
  $signing \
  MARKETING_VERSION=$version CURRENT_PROJECT_VERSION=1 build >../../xcodebuild.log 2>&1
echo \$? >$remote/xcodebuild.status
BUILD
chmod +x $remote/xcodebuild.sh
rm -f $remote/xcodebuild.status
if [ -n "$team" ]; then
  # codesign needs the login keychain, which is only unlocked in the session
  # of the user logged in at the Mac, not over SSH. Run the build there as a
  # one-off launchd job.
  cat >$remote/xcodebuild.plist <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>de.soulinfernode.forumdark-build</string>
<key>ProgramArguments</key><array><string>$remote/xcodebuild.sh</string></array>
<key>RunAtLoad</key><true/>
</dict></plist>
PLIST
  launchctl bootout gui/\$(id -u)/de.soulinfernode.forumdark-build 2>/dev/null || true
  launchctl bootstrap gui/\$(id -u) $remote/xcodebuild.plist \
    || { echo "nobody is logged in at the Mac's screen; signing needs that session"; exit 1; }
  while [ ! -s $remote/xcodebuild.status ]; do sleep 2; done
  launchctl bootout gui/\$(id -u)/de.soulinfernode.forumdark-build 2>/dev/null || true
else
  $remote/xcodebuild.sh
fi
[ "\$(cat $remote/xcodebuild.status)" = 0 ] || { tail -40 $remote/xcodebuild.log; exit 1; }
cd $remote/derived/Build/Products/Release
ditto -c -k --keepParent "Forum Dark Mode.app" $remote/safari.zip
EOF

mkdir -p "$root/dist"
scp -q "$host:$remote/safari.zip" "$root/dist/$name-$version-safari.zip"
echo "built dist/$name-$version-safari.zip"
