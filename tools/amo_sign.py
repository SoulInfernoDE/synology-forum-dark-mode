#!/usr/bin/env python3
"""Submit the Firefox build to addons.mozilla.org (AMO) and fetch the signed XPI.

  python3 tools/amo_sign.py --listed     public listing on AMO (the default way)
  python3 tools/amo_sign.py --unlisted   only signed, for self-distribution
  python3 tools/amo_sign.py --store      store the API credentials

--listed first updates the AMO listing from docs/amo-listing.json (texts in
English and German, categories, links), submits the version with its license
and uploads the screenshots once. Firefox installs listed versions from AMO
and keeps them up to date from there. The API credentials are read from the keyring
(never from the command line or a file). Store them once with

  python3 tools/amo_sign.py --store

which asks for the JWT issuer and secret from
https://addons.mozilla.org/developers/addon/api/key/ (the secret is not shown).

Writes dist/synology-forum-dark-mode-<version>.xpi. Only the Python standard library is used.
"""

import base64
import getpass
import glob
import hashlib
import hmac
import json
import os
import sys
import time
import urllib.error
import urllib.request
import uuid

API = "https://addons.mozilla.org/api/v5"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _keyring():
    import gi
    gi.require_version("Secret", "1")
    from gi.repository import Secret
    schema = Secret.Schema.new("org.soulinfernode.amo", Secret.SchemaFlags.DONT_MATCH_NAME,
                               {"service": Secret.SchemaAttributeType.STRING, "key": Secret.SchemaAttributeType.STRING})
    return Secret, schema


def secret(key):
    Secret, schema = _keyring()
    out = Secret.password_lookup_sync(schema, {"service": "addons.mozilla.org", "key": key}, None)
    if not out:
        sys.exit("No AMO API %s in the keyring; run: python3 tools/amo_sign.py --store" % key)
    return out.strip()


def store():
    Secret, schema = _keyring()
    issuer = input("JWT issuer (user:...): ").strip()
    key = getpass.getpass("JWT secret (not shown): ").strip()
    if not issuer or not key:
        sys.exit("Nothing stored.")
    for name, value, label in (("issuer", issuer, "AMO API key"), ("secret", key, "AMO API secret")):
        Secret.password_store_sync(schema, {"service": "addons.mozilla.org", "key": name},
                                   Secret.COLLECTION_DEFAULT, label, value, None)
    print("Stored in the keyring.", flush=True)
    return 0


def b64(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def token(issuer, key):
    now = int(time.time())
    head = b64(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    body = b64(json.dumps({"iss": issuer, "jti": str(uuid.uuid4()), "iat": now, "exp": now + 240}).encode())
    sig = b64(hmac.new(key.encode(), (head + "." + body).encode(), hashlib.sha256).digest())
    return head + "." + body + "." + sig


class Amo:
    def __init__(self):
        self.issuer = secret("issuer")
        self.key = secret("secret")

    def call(self, method, url, data=None, headers=None, raw=False):
        for _ in range(10):
            status, body = self._call(method, url, data, headers, raw)
            if status != 429:
                return status, body
            # Throttled: AMO says how long to wait ("Expected available in N seconds").
            wait = 60
            if isinstance(body, dict):
                digits = "".join(c if c.isdigit() else " " for c in str(body.get("detail", ""))).split()
                if digits:
                    wait = int(digits[0]) + 2
            print("addons.mozilla.org asks to wait %d s ..." % wait, flush=True)
            time.sleep(wait)
        return status, body

    def _call(self, method, url, data=None, headers=None, raw=False):
        req = urllib.request.Request(url if url.startswith("http") else API + url, data=data, method=method)
        req.add_header("Authorization", "JWT " + token(self.issuer, self.key))
        for k, v in (headers or {}).items():
            req.add_header(k, v)
        try:
            with urllib.request.urlopen(req, timeout=120) as res:
                body = res.read()
        except urllib.error.HTTPError as e:
            text = e.read().decode("utf-8", "replace")
            try:
                return e.code, json.loads(text)
            except ValueError:
                return e.code, text
        return 200, body if raw else json.loads(body or b"null")

    def json(self, method, url, payload):
        return self.call(method, url, json.dumps(payload).encode(), {"Content-Type": "application/json"})


def multipart(path, fields):
    boundary = uuid.uuid4().hex
    parts = []
    for name, value in fields.items():
        parts.append(('--%s\r\nContent-Disposition: form-data; name="%s"\r\n\r\n%s\r\n' % (boundary, name, value)).encode())
    with open(path, "rb") as f:
        parts.append(('--%s\r\nContent-Disposition: form-data; name="upload"; filename="%s"\r\n'
                      'Content-Type: application/zip\r\n\r\n' % (boundary, os.path.basename(path))).encode() + f.read() + b"\r\n")
    parts.append(("--%s--\r\n" % boundary).encode())
    return b"".join(parts), "multipart/form-data; boundary=" + boundary


def multipart_image(path, fields):
    boundary = uuid.uuid4().hex
    parts = [('--%s\r\nContent-Disposition: form-data; name="%s"\r\n\r\n%s\r\n' % (boundary, k, v)).encode()
             for k, v in fields.items()]
    with open(path, "rb") as f:
        parts.append(('--%s\r\nContent-Disposition: form-data; name="image"; filename="%s"\r\n'
                      'Content-Type: image/png\r\n\r\n' % (boundary, os.path.basename(path))).encode() + f.read() + b"\r\n")
    parts.append(("--%s--\r\n" % boundary).encode())
    return b"".join(parts), "multipart/form-data; boundary=" + boundary


def update_listing(amo, guid, listing):
    """Sets name, texts, links and categories; fields AMO refuses are reported and left out."""
    fields = {k: listing[k] for k in ("slug", "default_locale", "name", "summary", "description", "homepage",
                                      "support_url", "categories", "tags") if k in listing}
    for _ in range(4):
        status, result = amo.json("PATCH", "/addons/addon/%s/" % guid, fields)
        if status == 200:
            print("Listing updated:", ", ".join(sorted(fields)), flush=True)
            return
        refused = [k for k in (result if isinstance(result, dict) else {}) if k in fields]
        if status != 400 or not refused:
            fail(status, result)
        print("AMO refused %s: %s" % (", ".join(refused), json.dumps({k: result[k] for k in refused})[:500]), flush=True)
        for k in refused:
            fields.pop(k)
    fail(status, result)


def upload_previews(amo, guid, listing):
    status, addon = amo.call("GET", "/addons/addon/%s/" % guid)
    if status != 200:
        fail(status, addon)
    if addon.get("previews"):
        return
    for pos, rel in enumerate(listing.get("previews") or []):
        body, ctype = multipart_image(os.path.join(ROOT, rel), {"position": pos})
        status, result = amo.call("POST", "/addons/addon/%s/previews/" % guid, body, {"Content-Type": ctype})
        if status != 200:
            fail(status, result)
        print("Screenshot uploaded:", rel, flush=True)


def fail(status, body):
    sys.exit("addons.mozilla.org answered %s: %s" % (status, body if isinstance(body, str) else json.dumps(body)[:2000]))


def main(argv):
    args = argv[1:]
    if args == ["--store"]:
        return store()
    if len(args) != 1 or args[0] not in ("--listed", "--unlisted"):
        print(__doc__, file=sys.stderr)
        return 2
    channel = args[0][2:]
    zips = sorted(glob.glob(os.path.join(ROOT, "dist", "synology-forum-dark-mode-*-firefox.zip")))
    if not zips:
        sys.exit("No Firefox build in dist/; run: node build.mjs")
    with open(os.path.join(ROOT, "build", "firefox", "manifest.json")) as f:
        manifest = json.load(f)
    guid = manifest["browser_specific_settings"]["gecko"]["id"]
    version = manifest["version"]
    package = os.path.join(ROOT, "dist", "synology-forum-dark-mode-%s-firefox.zip" % version)
    if not os.path.exists(package):
        sys.exit("No Firefox build of %s in dist/; run: node build.mjs" % version)
    with open(os.path.join(ROOT, "docs", "amo-listing.json")) as f:
        listing = json.load(f)
    amo = Amo()

    status, _addon = amo.call("GET", "/addons/addon/%s/" % guid)
    exists = status == 200
    if channel == "listed" and exists:
        update_listing(amo, guid, listing)

    # A version submitted before (e.g. an interrupted run) is only finished.
    status, detail = amo.call("GET", "/addons/addon/%s/versions/%s/" % (guid, version)) if exists else (404, None)
    if status == 200:
        print("Version", version, "is already submitted.", flush=True)
        return finish(amo, guid, detail["id"], version, channel, listing)

    print("Uploading", os.path.relpath(package, ROOT), "(%s) ..." % channel, flush=True)
    body, ctype = multipart(package, {"channel": channel})
    status, upload = amo.call("POST", "/addons/upload/", body, {"Content-Type": ctype})
    if status != 200:
        fail(status, upload)
    for _ in range(60):
        if upload.get("processed"):
            break
        time.sleep(5)
        status, upload = amo.call("GET", "/addons/upload/%s/" % upload["uuid"])
        if status != 200:
            fail(status, upload)
    if not upload.get("valid"):
        messages = (upload.get("validation") or {}).get("messages") or []
        for m in messages:
            print("-", m.get("type"), m.get("message"), m.get("file") or "", flush=True)
        sys.exit("The upload did not pass validation.")
    print("Validated.", flush=True)

    version_fields = {"upload": upload["uuid"]}
    if channel == "listed":
        version_fields["license"] = listing["license"]
    if exists:
        status, result = amo.json("POST", "/addons/addon/%s/versions/" % guid, version_fields)
        version_id = result.get("id") if status == 200 else None
    else:
        fields = {"version": version_fields}
        if channel == "listed":
            fields.update({k: listing[k] for k in ("slug", "name", "summary", "description", "homepage",
                                                   "support_url", "categories", "tags") if k in listing})
        status, result = amo.json("POST", "/addons/addon/", fields)
        version_id = (result.get("version") or {}).get("id") if status == 200 else None
    if status != 200 or not version_id:
        fail(status, result)
    print("Submitted version", version, flush=True)
    return finish(amo, guid, version_id, version, channel, listing)


def finish(amo, guid, version_id, version, channel, listing):
    if channel == "listed":
        upload_previews(amo, guid, listing)
    print("Waiting for the signature ...", flush=True)

    for _ in range(120):
        status, detail = amo.call("GET", "/addons/addon/%s/versions/%s/" % (guid, version_id))
        if status != 200:
            fail(status, detail)
        file = detail.get("file") or {}
        if file.get("status") == "public" and file.get("url"):
            status, data = amo.call("GET", file["url"], raw=True)
            if status != 200:
                fail(status, data)
            out = os.path.join(ROOT, "dist", "synology-forum-dark-mode-%s.xpi" % version)
            with open(out, "wb") as f:
                f.write(data)
            print("Signed:", os.path.relpath(out, ROOT), flush=True)
            return 0
        if file.get("status") == "disabled":
            sys.exit("Mozilla rejected or disabled this version.")
        time.sleep(10)
    sys.exit("Not approved after 20 minutes. New listings wait for a review on addons.mozilla.org; run the same command again later to fetch the signed file.")


if __name__ == "__main__":
    sys.exit(main(sys.argv))
