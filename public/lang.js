// Language choice and first-visit detection. Loaded as a blocking script at
// the end of <head>, after the hreflang links it reads, so a redirect happens
// before anything paints. Plain ES5 on purpose: no build step, and the CSP
// only allows same-origin script files (nothing inline).
//
// - Picking a language in a [data-language-select] saves it and navigates.
//   When the target is on another domain (bumalabs.net ↔ bumalabs.com.br),
//   the choice travels as ?lang=<code>, since storage is per domain.
// - ?lang=<code> on any page saves that choice and is removed from the URL.
// - On the default-locale home ("/" with <html lang="en">), a visitor who has
//   never chosen is sent to the best match for navigator.languages (by primary
//   subtag: pt → pt-BR, zh → zh-CN). A saved choice always wins.
(function () {
  var KEY = "bumalabs.lang";
  var DEFAULT = "en";

  function localeUrls() {
    var urls = {};
    var links = document.querySelectorAll('link[rel="alternate"][hreflang]');
    for (var i = 0; i < links.length; i++) {
      var code = links[i].getAttribute("hreflang");
      if (code !== "x-default") urls[code] = links[i].getAttribute("href");
    }
    return urls;
  }

  function primary(tag) {
    return String(tag || "").toLowerCase().split("-")[0];
  }

  function bestMatch(languages, codes) {
    for (var i = 0; i < languages.length; i++) {
      for (var j = 0; j < codes.length; j++) {
        if (primary(codes[j]) === primary(languages[i])) return codes[j];
      }
    }
    return null;
  }

  function read() {
    try {
      return localStorage.getItem(KEY);
    } catch (e) {
      return null;
    }
  }

  function save(code) {
    try {
      localStorage.setItem(KEY, code);
    } catch (e) {
      // Storage blocked: the choice just isn't remembered.
    }
  }

  var urls = localeUrls();

  var match = /[?&]lang=([^&#]*)/.exec(location.search);
  if (match) {
    var chosen = decodeURIComponent(match[1]);
    if (urls[chosen]) save(chosen);
    var rest = location.search.replace(/([?&])lang=[^&#]*&?/, "$1").replace(/[?&]$/, "");
    history.replaceState(null, "", location.pathname + rest + location.hash);
  } else if (document.documentElement.lang === DEFAULT && location.pathname === "/" && urls[DEFAULT]) {
    var target = read() || bestMatch(navigator.languages || [navigator.language], Object.keys(urls)) || DEFAULT;
    if (target !== DEFAULT && urls[target]) location.replace(urls[target]);
  }

  document.addEventListener("change", function (event) {
    var select = event.target;
    if (!select || !select.hasAttribute || !select.hasAttribute("data-language-select")) return;
    var option = select.options[select.selectedIndex];
    var code = option.getAttribute("lang");
    var url = select.value;
    save(code);
    if (url.indexOf(location.origin + "/") !== 0) {
      url += (url.indexOf("?") === -1 ? "?" : "&") + "lang=" + encodeURIComponent(code);
    }
    location.assign(url);
  });
})();
