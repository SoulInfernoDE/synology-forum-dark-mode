// Hand-written additions to the generated theme.
//
// The generated rules cover everything the forum's stylesheets color. What
// remains are things no stylesheet describes: pictures (ads, attachments),
// colors users type into posts, and browser chrome such as scrollbars.
// Everything here ends up inside the same @media block as the generated
// rules, so it only applies while the dark theme does.

(function (ns) {
  "use strict";

  const P = ns.Palette;
  const B = ":not(#forumdark)";

  const css = [
    // Scrollbars and text selection.
    `html${B}{scrollbar-color:#4a5057 #17191c}`,
    `${B}::selection{background-color:#2f5f93;color:#ffffff}`,

    // Advertising banners are pictures made for a white page: dim them a
    // little, full brightness while the pointer is on them.
    `:is(.sfBannerUnit,.sfCodeUnit,.samBannerUnit,.samCodeUnit) :is(img,iframe,video)${B}{filter:brightness(.78) contrast(1.05);transition:filter .2s}`,
    `:is(.sfBannerUnit,.sfCodeUnit,.samBannerUnit,.samCodeUnit) :is(img,iframe,video)${B}:hover{filter:none}`,
    // Ads of the forum's ad networks come as frames and video players from
    // other sites, mostly on white: they cannot be recolored, only dimmed.
    // Outside posts, the editor and wiki articles every frame or video on
    // these pages is advertising; embedded videos in posts stay untouched,
    // and so does the consent dialog.
    `:is(iframe,video,ins.adsbygoogle):not(:is(.bbWrapper,.fr-element,.mw-parser-output,[id^="sp_message"]) *)${B}{filter:brightness(.6);transition:filter .2s}`,
    `:is(iframe,video,ins.adsbygoogle):not(:is(.bbWrapper,.fr-element,.mw-parser-output,[id^="sp_message"]) *)${B}:hover{filter:none}`,

    // Pictures in posts keep their colors. Transparent ones (diagrams, logos
    // with dark lines) would vanish on a dark page, so they get the white
    // they were made for. Smilies and emoji are excluded.
    `.bbWrapper img:is(.bbImage,.bbImageWrapper img)${B}:not(.smilie):not(.emoji),` +
      `.message-attachments img${B},.mw-parser-output img${B}{background-color:#ffffff}`,

    // The language chooser in the footer uses half transparent white text
    // on the footer blue, too faint once the blue is darker.
    `.p-footer-choosers a${B}{color:rgba(255,255,255,.88)!important}`,

    // The forum logo has dark lettering; a soft light halo keeps it legible
    // on the darkened header without changing the picture itself.
    `:is(.p-header-logo img,img[src*="/custom/logo.png"])${B}{filter:drop-shadow(0 0 1px rgba(255,255,255,.55)) drop-shadow(0 0 6px rgba(255,255,255,.18))}`
  ].join("\n");

  function escapeAttr(value) {
    return value.replace(/[\\"]/g, "\\$&").replace(/\n/g, "\\a ").replace(/\r/g, "\\d ");
  }

  // Dark variant for one inline style attribute: colors users type into
  // posts ("color: #000000" from [COLOR], highlights), tables in the wiki,
  // widgets of the blog that color themselves. Matches the attribute value
  // exactly, so the page and the text in the editor stay as they are.
  // Returns "" if the style holds no color.
  function inlineRule(value) {
    const decls = [];
    for (const raw of value.split(";")) {
      const colon = raw.indexOf(":");
      if (colon < 0) continue;
      const prop = raw.slice(0, colon).trim().toLowerCase();
      const v = raw.slice(colon + 1).replace(/!\s*important/i, "").trim();
      if (!v) continue;
      const colors = v.match(P.colorRe()) || [];
      if (colors.length !== 1 || /var\(|url\(|gradient\(/i.test(v)) continue;
      const c = colors[0];
      if (prop === "color") {
        if (P.parse(v)) decls.push("color:" + P.transform(c, "text"));
      } else if (prop === "background-color" || prop === "background") {
        decls.push("background-color:" + P.transform(c, "bg"));
      } else if (/^border(?:-(?:top|right|bottom|left))?(?:-color)?$/.test(prop)) {
        decls.push(prop.replace(/-color$/, "") + "-color:" + P.transform(c, "border"));
      }
    }
    if (!decls.length) return "";
    return '[style="' + escapeAttr(value) + '"]' + B + "{" + decls.map(d => d + "!important").join(";") + "}";
  }

  ns.Extras = { css, inlineRule };
})(globalThis.ForumDark = globalThis.ForumDark || {});
