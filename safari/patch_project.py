#!/usr/bin/env python3
"""Adds the project's own texts to the Xcode project of Apple's converter.

  python3 patch_project.py SAFARI_DIR APP_DIR PBXPROJ

safari-web-extension-converter writes a small macOS app with English texts
only. This replaces its window (Main.html, Script.js) with the versions in
SAFARI_DIR that take their texts from Locales.js, adds Locales.js to the
app's resources, adds German menu titles (de.lproj/Main.strings) and
registers "de" as a known region. Run on the Mac after the converter.
"""

import os
import re
import secrets
import shutil
import sys


def new_id(text):
    while True:
        i = secrets.token_hex(12).upper()
        if i not in text:
            return i


def after_line(text, needle, addition):
    """Inserts addition after the first line that contains needle."""
    pos = text.index(needle)
    end = text.index("\n", pos) + 1
    return text[:end] + addition + text[end:]


def main(safari, app, pbxproj):
    res = os.path.join(app, "Resources")
    shutil.copy(os.path.join(safari, "Main.html"), os.path.join(res, "Base.lproj", "Main.html"))
    shutil.copy(os.path.join(safari, "Script.js"), os.path.join(res, "Script.js"))
    shutil.copy(os.path.join(safari, "Locales.js"), os.path.join(res, "Locales.js"))
    os.makedirs(os.path.join(app, "de.lproj"), exist_ok=True)
    shutil.copy(os.path.join(safari, "de.lproj", "Main.strings"), os.path.join(app, "de.lproj", "Main.strings"))

    with open(pbxproj, encoding="utf-8") as f:
        text = f.read()
    if "Locales.js" in text:
        return

    # Locales.js: a copy of the entries of Script.js.
    build = re.search(r"\t\t(\w{24}) /\* Script\.js in Resources \*/ = \{isa = PBXBuildFile; fileRef = (\w{24}) /\* Script\.js \*/; \};\n", text)
    ref_id = build.group(2)
    new_build, new_ref = new_id(text), new_id(text)
    text = after_line(text, build.group(0).strip(),
                      "\t\t%s /* Locales.js in Resources */ = {isa = PBXBuildFile; fileRef = %s /* Locales.js */; };\n" % (new_build, new_ref))
    text = after_line(text, "%s /* Script.js */ = {isa = PBXFileReference;" % ref_id,
                      "\t\t%s /* Locales.js */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.javascript; path = Locales.js; sourceTree = \"<group>\"; };\n" % new_ref)
    text = after_line(text, "\t\t\t\t%s /* Script.js */," % ref_id, "\t\t\t\t%s /* Locales.js */,\n" % new_ref)
    text = after_line(text, "%s /* Script.js in Resources */," % build.group(1), "\t\t\t\t%s /* Locales.js in Resources */,\n" % new_build)

    # German menu titles: a "de" member of the Main.storyboard variant group.
    group = re.search(r"\t\t(\w{24}) /\* Main\.storyboard \*/ = \{\n\t\t\tisa = PBXVariantGroup;\n\t\t\tchildren = \(\n", text)
    de_ref = new_id(text)
    text = text[:group.end()] + "\t\t\t\t%s /* de */,\n" % de_ref + text[group.end():]
    text = after_line(text, "/* Base */ = {isa = PBXFileReference; lastKnownFileType = file.storyboard;",
                      "\t\t%s /* de */ = {isa = PBXFileReference; lastKnownFileType = text.plist.strings; name = de; path = de.lproj/Main.strings; sourceTree = \"<group>\"; };\n" % de_ref)
    text = re.sub(r"(knownRegions = \(\n(?:\t+[^\n]*\n)*?)(\t+\);)", lambda m: m.group(1) + ("" if "\t\t\t\tde,\n" in m.group(1) else "\t\t\t\tde,\n") + m.group(2), text, count=1)

    with open(pbxproj, "w", encoding="utf-8") as f:
        f.write(text)


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
