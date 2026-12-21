(function () {
  "use strict";

  var BUILTIN = [
    ["2016-01-01", 150],
    ["2020-03-18", 100],
    ["2020-04-09", 50],
    ["2020-05-29", 10],
    ["2021-10-07", 50],
    ["2021-11-04", 125],
    ["2021-12-09", 175],
    ["2022-01-05", 225],
    ["2022-02-09", 275],
    ["2022-03-09", 350],
    ["2022-04-07", 450],
    ["2022-05-06", 525],
    ["2022-06-09", 600],
    ["2022-07-08", 650],
    ["2022-09-08", 675],
    ["2023-09-07", 600],
    ["2023-10-05", 575],
    ["2025-05-08", 525],
    ["2025-07-03", 500],
    ["2025-09-04", 475],
    ["2025-10-09", 450],
    ["2025-11-06", 425],
    ["2025-12-04", 400],
    ["2026-03-05", 375]
  ];

  var KINDS = {
    delay: "Ustawowe za opóźnienie",
    capital: "Ustawowe kapitałowe",
    maxDelay: "Maksymalne za opóźnienie",
    maxCapital: "Maksymalne kapitałowe",
    trade: "Transakcje handlowe",
    health: "Publiczny podmiot leczniczy",
    custom: "Własna stawka"
  };

  var BASIS = {
    delay: "Art. 481 § 2 Kodeksu cywilnego: stopa referencyjna NBP + 5,5 punktu procentowego.",
    capital: "Art. 359 § 2 Kodeksu cywilnego: stopa referencyjna NBP + 3,5 punktu procentowego.",
    maxDelay: "Art. 481 § 2¹ Kodeksu cywilnego: dwukrotność odsetek ustawowych za opóźnienie.",
    maxCapital: "Art. 359 § 2¹ Kodeksu cywilnego: dwukrotność odsetek ustawowych.",
    trade: "Art. 4 pkt 3 lit. b ustawy o przeciwdziałaniu nadmiernym opóźnieniom: stopa NBP z 1 stycznia albo 1 lipca + 10 punktów (do końca 2019 r. + 8).",
    health: "Art. 4 pkt 3 lit. a tej ustawy: stopa NBP z 1 stycznia albo 1 lipca + 8 punktów.",
    custom: "Stawka wpisana ręcznie, stała przez cały okres opóźnienia."
  };

  var RATE_KEY = "odsetki.nbp.v1";
  var SAVE_KEY = "odsetki.szkice.v1";
  var FX_KEY = "odsetki.eur.v1";

  function pad(n) { return String(n).padStart(2, "0"); }

  function todayIso() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function addDays(iso, n) {
    var p = iso.split("-").map(Number);
    var dt = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
    return dt.getUTCFullYear() + "-" + pad(dt.getUTCMonth() + 1) + "-" + pad(dt.getUTCDate());
  }

  function diffDays(a, b) {
    var pa = a.split("-").map(Number);
    var pb = b.split("-").map(Number);
    return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
  }

  function plDate(iso) {
    var p = iso.split("-");
    return Number(p[2]) + "." + pad(Number(p[1])) + "." + p[0];
  }

  function plnFromGrosze(g) {
    return new Intl.NumberFormat("pl-PL", { style: "currency", currency: "PLN" }).format(g / 100);
  }

  function plRate(n) {
    return new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 4, maximumFractionDigits: 4 }).format(n);
  }

  function pctFromHundredths(h) {
    return new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(h / 100) + "%";
  }

  function parseMoney(raw) {
    var t = String(raw || "").trim().replace(/\s/g, "").replace(",", ".");
    if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
    var n = Number(t);
    if (!isFinite(n) || n <= 0 || n > 999999999.99) return null;
    return Math.round(n * 100);
  }

  function parsePercent(raw) {
    var t = String(raw || "").trim().replace(/\s/g, "").replace(",", ".");
    if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
    var n = Number(t);
    if (!isFinite(n) || n < 0 || n > 100) return null;
    return Math.round(n * 100);
  }

  function loadJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var data = JSON.parse(raw);
      return data == null ? fallback : data;
    } catch (e) {
      return fallback;
    }
  }

  function saveJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      return;
    }
  }

  function mergedRates() {
    var extra = loadJson(RATE_KEY, []);
    var map = {};
    BUILTIN.forEach(function (row) { map[row[0]] = row[1]; });
    if (Array.isArray(extra)) {
      extra.forEach(function (row) {
        if (row && /^\d{4}-\d{2}-\d{2}$/.test(row.from) && Number.isInteger(row.nbp)) {
          map[row.from] = row.nbp;
        }
      });
    }
    return Object.keys(map).sort().map(function (d) { return { from: d, nbp: map[d] }; });
  }

  function nbpAt(iso, rates) {
    var current = rates[0].nbp;
    for (var i = 0; i < rates.length; i++) {
      if (rates[i].from <= iso) current = rates[i].nbp;
      else break;
    }
    return current;
  }

  function halfAnchor(iso) {
    var y = iso.slice(0, 4);
    return Number(iso.slice(5, 7)) >= 7 ? y + "-07-01" : y + "-01-01";
  }

  function rateHundredths(iso, kind, custom, rates) {
    if (kind === "custom") return custom;
    var trade = kind === "trade" || kind === "health";
    var nbp = nbpAt(trade ? halfAnchor(iso) : iso, rates);
    if (kind === "delay") return nbp + 550;
    if (kind === "capital") return nbp + 350;
    if (kind === "maxDelay") return 2 * (nbp + 550);
    if (kind === "maxCapital") return 2 * (nbp + 350);
    if (kind === "health") return nbp + 800;
    return nbp + (iso < "2020-01-01" ? 800 : 1000);
  }

  function interestGrosze(grosze, hundredths, days) {
    var num = BigInt(grosze) * BigInt(hundredths) * BigInt(days);
    var den = 365n * 10000n;
    return Number((num + den / 2n) / den);
  }

  function boundaries(start, end, kind, rates) {
    var cuts = [start];
    if (kind === "trade" || kind === "health") {
      var y1 = Number(start.slice(0, 4));
      var y2 = Number(end.slice(0, 4));
      for (var y = y1; y <= y2; y++) {
        ["01-01", "07-01"].forEach(function (md) {
          var iso = y + "-" + md;
          if (iso > start && iso <= end) cuts.push(iso);
        });
      }
    } else if (kind !== "custom") {
      rates.forEach(function (r) {
        if (r.from > start && r.from <= end) cuts.push(r.from);
      });
    }
    cuts.push(addDays(end, 1));
    return Array.from(new Set(cuts)).sort();
  }

  function compute(input) {
    var start = addDays(input.due, 1);
    if (start > input.paid) {
      return { days: 0, interest: 0, segments: [], kind: input.kind };
    }
    var rates = input.rates || mergedRates();
    var cuts = boundaries(start, input.paid, input.kind, rates);
    var segments = [];
    var interest = 0;
    var days = 0;
    for (var i = 0; i < cuts.length - 1; i++) {
      var segStart = cuts[i];
      var segEnd = addDays(cuts[i + 1], -1);
      var segDays = diffDays(segStart, cuts[i + 1]);
      if (segDays <= 0) continue;
      var rate = rateHundredths(segStart, input.kind, input.custom, rates);
      var part = interestGrosze(input.grosze, rate, segDays);
      segments.push({ from: segStart, to: segEnd, days: segDays, rate: rate, interest: part });
      interest += part;
      days += segDays;
    }
    return { days: days, interest: interest, segments: segments, kind: input.kind };
  }

  function compensationEuro(grosze) {
    var pln = grosze / 100;
    if (pln <= 5000) return 40;
    if (pln < 50000) return 70;
    return 100;
  }

  function previousMonthRange(due) {
    var y = Number(due.slice(0, 4));
    var m = Number(due.slice(5, 7)) - 1;
    if (m === 0) { m = 12; y -= 1; }
    var start = y + "-" + pad(m) + "-01";
    var last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { start: start, end: y + "-" + pad(m) + "-" + pad(last), key: y + "-" + pad(m) };
  }

  var api = {
    mergedRates: mergedRates,
    compute: compute,
    compensationEuro: compensationEuro,
    parseMoney: parseMoney,
    parsePercent: parsePercent,
    interestGrosze: interestGrosze,
    rateHundredths: rateHundredths,
    addDays: addDays,
    todayIso: todayIso,
    plnFromGrosze: plnFromGrosze,
    previousMonthRange: previousMonthRange
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (typeof document === "undefined") return;

  var form = document.getElementById("form");
  var amountEl = document.getElementById("amount");
  var labelEl = document.getElementById("label");
  var dueEl = document.getElementById("due");
  var paidEl = document.getElementById("paid");
  var kindEl = document.getElementById("kind");
  var customEl = document.getElementById("custom");
  var customWrap = document.getElementById("custom-wrap");
  var formError = document.getElementById("form-error");
  var resultEl = document.getElementById("result");
  var saveBtn = document.getElementById("save");
  var savedEl = document.getElementById("saved");
  var savedEmpty = document.getElementById("saved-empty");
  var clearSaved = document.getElementById("clear-saved");
  var chipsEl = document.getElementById("chips");
  var rateBody = document.getElementById("rate-body");
  var extraEl = document.getElementById("extra-rates");
  var lastResult = null;
  var fxToken = 0;

  function setToday() {
    paidEl.value = todayIso();
  }

  function readInput() {
    var grosze = parseMoney(amountEl.value);
    var due = dueEl.value;
    var paid = paidEl.value;
    var kind = kindEl.value;
    var custom = kind === "custom" ? parsePercent(customEl.value) : 0;
    if (grosze == null) return { error: "Podaj kwotę większą od zera, maksymalnie z groszami." };
    if (!due || !paid) return { error: "Uzupełnij obie daty." };
    if (due < "2016-01-01") return { error: "Kalkulator zna stawki od 1 stycznia 2016." };
    if (paid < due) return { error: "Data zapłaty nie może być wcześniejsza niż termin." };
    if (kind === "custom" && custom == null) return { error: "Podaj stawkę roczną od 0 do 100, z dokładnością do 0,01." };
    return {
      grosze: grosze,
      due: due,
      paid: paid,
      kind: kind,
      custom: custom,
      label: labelEl.value.trim()
    };
  }

  function showError(msg) {
    formError.hidden = !msg;
    formError.textContent = msg || "";
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function renderChips() {
    var rates = mergedRates();
    var day = todayIso();
    var pairs = [
      ["NBP", nbpAt(day, rates)],
      ["Opóźnienie", rateHundredths(day, "delay", 0, rates)],
      ["Kapitałowe", rateHundredths(day, "capital", 0, rates)],
      ["Handlowe", rateHundredths(day, "trade", 0, rates)]
    ];
    chipsEl.replaceChildren();
    pairs.forEach(function (pair, i) {
      var text = i === 0
        ? "NBP " + pctFromHundredths(pair[1])
        : pair[0] + " " + pctFromHundredths(pair[1]);
      chipsEl.appendChild(el("li", "", text));
    });
  }

  function renderRateTable() {
    var rates = mergedRates();
    rateBody.replaceChildren();
    rates.forEach(function (r) {
      var tr = document.createElement("tr");
      [plDate(r.from), pctFromHundredths(r.nbp), pctFromHundredths(r.nbp + 550), pctFromHundredths(r.nbp + 350)]
        .forEach(function (text) { tr.appendChild(el("td", "", text)); });
      rateBody.appendChild(tr);
    });
    var extra = loadJson(RATE_KEY, []);
    extraEl.replaceChildren();
    extra.forEach(function (row) {
      var li = el("li", "", plDate(row.from) + " · stopa " + pctFromHundredths(row.nbp) + " (zapisane lokalnie)");
      extraEl.appendChild(li);
    });
  }

  function renderSaved() {
    var items = loadJson(SAVE_KEY, []);
    savedEl.replaceChildren();
    savedEmpty.hidden = items.length > 0;
    clearSaved.hidden = items.length === 0;
    items.forEach(function (item) {
      var li = document.createElement("li");
      var title = el("strong", "", item.label || "Szkic bez opisu");
      var meta = el("p", "hint", plnFromGrosze(item.grosze) + " · termin " + plDate(item.due) + " · zapłata " + plDate(item.paid) + " · " + (KINDS[item.kind] || item.kind));
      var links = el("div", "links");
      var open = el("button", "ghost", "Wczytaj");
      open.type = "button";
      open.addEventListener("click", function () {
        amountEl.value = (item.grosze / 100).toFixed(2).replace(".", ",");
        labelEl.value = item.label || "";
        dueEl.value = item.due;
        paidEl.value = item.paid;
        kindEl.value = item.kind;
        if (item.kind === "custom") customEl.value = (item.custom / 100).toFixed(2).replace(".", ",");
        syncKind();
        calculate(true);
        resultEl.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      var del = el("button", "text", "Usuń");
      del.type = "button";
      del.addEventListener("click", function () {
        var next = loadJson(SAVE_KEY, []).filter(function (x) { return x.id !== item.id; });
        saveJson(SAVE_KEY, next);
        renderSaved();
      });
      links.append(open, del);
      li.append(title, meta, links);
      savedEl.appendChild(li);
    });
  }

  function renderResult(input, result) {
    resultEl.hidden = false;
    resultEl.replaceChildren();
    var top = el("div", "result-top");
    top.appendChild(el("h2", "", input.label || "Wynik"));
    top.appendChild(el("p", "hint", KINDS[input.kind]));
    resultEl.appendChild(top);

    var totals = el("div", "totals");
    [
      ["Dni opóźnienia", String(result.days)],
      ["Odsetki", plnFromGrosze(result.interest)],
      ["Razem z kwotą", plnFromGrosze(input.grosze + result.interest), true]
    ].forEach(function (row) {
      var box = el("div", row[2] ? "stat accent" : "stat");
      box.appendChild(el("span", "", row[0]));
      box.appendChild(el("strong", "", row[1]));
      totals.appendChild(box);
    });
    resultEl.appendChild(totals);
    resultEl.appendChild(el("p", "basis", BASIS[input.kind]));

    if (result.days === 0) {
      resultEl.appendChild(el("p", "", "Zapłata w terminie. Odsetek za opóźnienie nie ma."));
    } else {
      var list = el("ol", "segments");
      result.segments.forEach(function (seg) {
        var li = document.createElement("li");
        var head = el("div", "seg-top");
        head.appendChild(el("span", "", plDate(seg.from) + " – " + plDate(seg.to)));
        head.appendChild(el("span", "money", plnFromGrosze(seg.interest)));
        li.appendChild(head);
        li.appendChild(el("p", "hint", seg.days + " dni · " + pctFromHundredths(seg.rate) + " w skali roku"));
        list.appendChild(li);
      });
      resultEl.appendChild(list);
    }

    if (input.kind === "trade" || input.kind === "health") {
      var box = el("div", "comp");
      var euro = compensationEuro(input.grosze);
      box.appendChild(el("h3", "", "Rekompensata za koszty odzyskiwania"));
      box.appendChild(el("p", "", euro + " euro, jednorazowo. Próg liczony od wpisanej kwoty świadczenia: do 5 000 zł — 40 euro, powyżej 5 000 zł i poniżej 50 000 zł — 70 euro, od 50 000 zł — 100 euro."));
      var status = el("p", "status", "Pobieram kurs euro NBP…");
      box.appendChild(status);
      resultEl.appendChild(box);
      loadFx(input.due, euro, status, input.grosze + result.interest);
    }

    var actions = el("div", "result-actions");
    var copy = el("button", "ghost", "Kopiuj notę");
    copy.type = "button";
    copy.addEventListener("click", function () {
      var text = noteText(input, result);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          copy.textContent = "Skopiowano";
          setTimeout(function () { copy.textContent = "Kopiuj notę"; }, 1600);
        }).catch(function () { fallbackCopy(text, copy); });
      } else fallbackCopy(text, copy);
    });
    actions.appendChild(copy);
    resultEl.appendChild(actions);
    lastResult = { input: input, result: result };
    saveBtn.disabled = false;
  }

  function fallbackCopy(text, button) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-999px";
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand("copy");
      button.textContent = "Skopiowano";
    } catch (e) {
      button.textContent = "Nie udało się skopiować";
    }
    area.remove();
    setTimeout(function () { button.textContent = "Kopiuj notę"; }, 1600);
  }

  function noteText(input, result) {
    var lines = ["Nota odsetkowa"];
    if (input.label) lines.push("Opis: " + input.label);
    lines.push("Kwota świadczenia: " + plnFromGrosze(input.grosze));
    lines.push("Termin płatności: " + plDate(input.due));
    lines.push("Data zapłaty: " + plDate(input.paid));
    lines.push("Dni opóźnienia: " + result.days);
    lines.push("Rodzaj: " + KINDS[input.kind]);
    lines.push("Odsetki: " + plnFromGrosze(result.interest));
    lines.push("Razem: " + plnFromGrosze(input.grosze + result.interest));
    if (result.segments.length) {
      lines.push("");
      lines.push("Okresy:");
      result.segments.forEach(function (seg) {
        lines.push(plDate(seg.from) + " – " + plDate(seg.to) + " · " + seg.days + " dni · " + pctFromHundredths(seg.rate) + " · " + plnFromGrosze(seg.interest));
      });
    }
    if (input.kind === "trade" || input.kind === "health") {
      var euro = compensationEuro(input.grosze);
      var range = previousMonthRange(input.due);
      var cache = loadJson(FX_KEY, {});
      lines.push("");
      lines.push("Rekompensata: " + euro + " euro");
      if (cache[range.key]) {
        var pack = cache[range.key];
        var extra = Math.round(euro * pack.mid * 100);
        lines.push("Równowartość: " + plnFromGrosze(extra) + " (kurs " + plRate(pack.mid) + ", tabela " + pack.no + ", " + plDate(pack.date) + ")");
      }
    }
    lines.push("");
    lines.push(BASIS[input.kind]);
    lines.push("Rok odsetkowy: 365 dni. Liczone od dnia po terminie do dnia zapłaty włącznie.");
    return lines.join("\n");
  }

  function loadFx(due, euro, status, baseGrosze) {
    var token = ++fxToken;
    var range = previousMonthRange(due);
    var cache = loadJson(FX_KEY, {});
    if (cache[range.key]) {
      if (token === fxToken) showFx(status, euro, cache[range.key], baseGrosze);
      return;
    }
    var url = "https://api.nbp.pl/api/exchangerates/rates/a/eur/" + range.start + "/" + range.end + "/?format=json";
    fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error("NBP " + res.status);
        return res.json();
      })
      .then(function (data) {
        var rates = data && data.rates;
        if (!rates || !rates.length) throw new Error("brak tabeli");
        var last = rates[rates.length - 1];
        var pack = { date: last.effectiveDate, mid: last.mid, no: last.no };
        cache[range.key] = pack;
        saveJson(FX_KEY, cache);
        if (token === fxToken) showFx(status, euro, pack, baseGrosze);
      })
      .catch(function () {
        if (token !== fxToken) return;
        status.textContent = "Nie udało się pobrać kursu NBP. Odsetki są policzone. Rekompensata zostaje w euro — spróbuj ponownie, gdy będzie sieć.";
      });
  }

  function showFx(status, euro, pack, baseGrosze) {
    var pln = Math.round(euro * pack.mid * 100);
    status.textContent = euro + " euro × " + plRate(pack.mid) + " zł (tabela " + pack.no + ", " + plDate(pack.date) + ") = " + plnFromGrosze(pln) + ". Z odsetkami i kwotą: " + plnFromGrosze(baseGrosze + pln) + ".";
  }

  function calculate(showErrors) {
    var input = readInput();
    if (input.error) {
      showError(showErrors ? input.error : "");
      resultEl.hidden = true;
      saveBtn.disabled = true;
      lastResult = null;
      return;
    }
    showError("");
    renderResult(input, compute(input));
  }

  function syncKind() {
    var custom = kindEl.value === "custom";
    customWrap.classList.toggle("hidden", !custom);
    customEl.required = custom;
  }

  document.getElementById("today").addEventListener("click", function () {
    setToday();
    calculate(true);
  });

  kindEl.addEventListener("change", function () {
    syncKind();
    calculate(true);
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    calculate(true);
  });

  ["input", "change"].forEach(function (type) {
    form.addEventListener(type, function (event) {
      if (event.target === kindEl) return;
      if (amountEl.value && dueEl.value && paidEl.value) calculate(false);
    });
  });

  saveBtn.addEventListener("click", function () {
    if (!lastResult) return;
    var input = lastResult.input;
    var items = loadJson(SAVE_KEY, []);
    items.unshift({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      label: input.label,
      grosze: input.grosze,
      due: input.due,
      paid: input.paid,
      kind: input.kind,
      custom: input.custom
    });
    saveJson(SAVE_KEY, items.slice(0, 30));
    renderSaved();
    saveBtn.textContent = "Zapisano";
    setTimeout(function () { saveBtn.textContent = "Zapisz szkic"; }, 1400);
  });

  clearSaved.addEventListener("click", function () {
    localStorage.removeItem(SAVE_KEY);
    renderSaved();
  });

  document.getElementById("rate-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var err = document.getElementById("rate-error");
    var date = document.getElementById("rate-date").value;
    var nbp = parsePercent(document.getElementById("rate-value").value);
    if (!date || nbp == null || nbp > 3000) {
      err.hidden = false;
      err.textContent = "Podaj datę i stopę od 0 do 30 procent.";
      return;
    }
    err.hidden = true;
    var extra = loadJson(RATE_KEY, []).filter(function (row) { return row.from !== date; });
    extra.push({ from: date, nbp: nbp });
    extra.sort(function (a, b) { return a.from < b.from ? -1 : 1; });
    saveJson(RATE_KEY, extra);
    document.getElementById("rate-value").value = "";
    renderChips();
    renderRateTable();
    calculate(true);
  });

  document.getElementById("rate-reset").addEventListener("click", function () {
    localStorage.removeItem(RATE_KEY);
    renderChips();
    renderRateTable();
    calculate(true);
  });

  var paidDefault = todayIso();
  paidEl.value = paidDefault;
  dueEl.value = addDays(paidDefault, -30);
  syncKind();
  renderChips();
  renderRateTable();
  renderSaved();
  calculate(true);
})();
