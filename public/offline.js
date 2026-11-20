/*
 * izcool pass · offline page script (D93). Shows the carteirinha salva — the member's own card as
 * last seen online — with a warning that it may be out of date. Same key and shape as
 * src/modules/membership/domain/saved-card.ts. Text only (textContent), never HTML.
 */
(function () {
  var KEY = "izcool:carteirinha-salva";
  var MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
  var TONES = ["neutral", "success", "warning", "danger", "info"];
  // Same shapes as the app's badge icons (Lucide circle-check / circle-alert / circle-x / info).
  var ICONS = {
    success: ["M21.801 10A10 10 0 1 1 17 3.335", "m9 11 3 3L22 4"],
    warning: ["M12 8v4", "M12 16h.01"],
    danger: ["m15 9-6 6", "m9 9 6 6"],
    info: ["M12 16v-4", "M12 8h.01"],
    neutral: ["M8 12h8"],
  };

  function icon(tone) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    if (tone !== "success") {
      var circle = document.createElementNS(ns, "circle");
      circle.setAttribute("cx", "12");
      circle.setAttribute("cy", "12");
      circle.setAttribute("r", "10");
      svg.appendChild(circle);
    }
    ICONS[tone].forEach(function (d) {
      var path = document.createElementNS(ns, "path");
      path.setAttribute("d", d);
      svg.appendChild(path);
    });
    return svg;
  }

  function read() {
    var raw;
    try {
      raw = window.localStorage.getItem(KEY);
    } catch {
      return null;
    }
    if (!raw) return null;
    var card;
    try {
      card = JSON.parse(raw);
    } catch {
      card = null;
    }
    var saved = card && Date.parse(card.savedAt);
    var valid =
      card && card.v === 1 && typeof card.fullName === "string" && typeof card.memberCode === "string" &&
      typeof card.schoolName === "string" && Number.isFinite(saved) && Date.now() - saved <= MAX_AGE_MS;
    if (!valid) {
      try {
        window.localStorage.removeItem(KEY);
      } catch {
        /* storage off */
      }
      return null;
    }
    return card;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  var card = read();
  var slot = document.getElementById("saved-card");
  if (!card || !slot) return;

  var when = new Date(card.savedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  var warning = el("p", "warning");
  warning.setAttribute("role", "status");
  warning.appendChild(el("strong", "", "Sem internet: estes dados podem estar desatualizados. "));
  warning.appendChild(document.createTextNode("Atualizada em " + when + ". O atendente confere tudo no sistema da loja."));

  var article = el("article", "card");
  article.setAttribute("aria-label", "Carteirinha de " + card.fullName);
  if (/^#[0-9a-f]{6}$/i.test(card.brandColor)) article.style.setProperty("--school", card.brandColor);
  var header = el("header");
  header.appendChild(el("span", "school", card.schoolName));
  header.appendChild(el("span", "kind", card.title || "Carteirinha"));
  article.appendChild(header);
  var body = el("div", "body");
  body.appendChild(el("p", "name", card.fullName));
  var code = el("p", "code", card.memberCode);
  code.setAttribute("aria-label", "Código " + card.memberCode.split("").join(" "));
  body.appendChild(code);
  if (card.validUntil) body.appendChild(el("p", "meta", "Válida até " + card.validUntil));
  if (card.status && typeof card.status.label === "string") {
    var tone = TONES.indexOf(card.status.tone) >= 0 ? card.status.tone : "neutral";
    var status = el("p", "status " + tone);
    status.appendChild(icon(tone));
    status.appendChild(document.createTextNode(card.status.label));
    body.appendChild(status);
  }
  article.appendChild(body);

  slot.appendChild(warning);
  slot.appendChild(article);
  slot.hidden = false;
  document.getElementById("offline-help").textContent = "Mostre o código no balcão. Para dados atualizados e a foto, conecte-se e abra o app de novo.";
})();
