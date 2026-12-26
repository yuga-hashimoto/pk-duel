#!/usr/bin/env bash
# Makes the key that signs the released APKs and hands it to GitHub Actions.
# Safe to run again: an existing key is kept and only uploaded again.
#
# Back up both files it writes. Without them, no later APK can update an installed app.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."

dir="${PK_DUEL_KEY_DIR:-$HOME/.android}"
store="$dir/pk-duel-release.jks"
pass="$dir/pk-duel-release.pass"

gh auth status >/dev/null || { echo "Sign in first: gh auth login" >&2; exit 1; }

mkdir -p "$dir"
if [ ! -f "$store" ]; then
  openssl rand -hex 24 > "$pass"
  keytool -genkeypair -keystore "$store" -storetype PKCS12 -storepass:file "$pass" \
    -alias pkduel -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=PK DUEL"
  echo "Made a new key: $store"
fi
[ -f "$pass" ] || { echo "$store is there but its password file $pass is not." >&2; exit 1; }

# The certificate's fingerprint is public. CI refuses to release an APK signed by anything else.
fingerprint="$(keytool -exportcert -keystore "$store" -storepass:file "$pass" -alias pkduel | openssl dgst -sha256 -r | cut -d' ' -f1)"

base64 < "$store" | gh secret set ANDROID_KEYSTORE_BASE64
tr -d '\n' < "$pass" | gh secret set ANDROID_KEYSTORE_PASSWORD
gh variable set ANDROID_CERT_SHA256 --body "$fingerprint"

echo
echo "Done. Back these two files up somewhere safe (a password manager, for example):"
echo "  $store"
echo "  $pass"
