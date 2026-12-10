(function () {
  "use strict";

  var KST = 9 * 3600;
  var WD = ["일", "월", "화", "수", "목", "금", "토"];
  var MEMBERS = [];
  var STREAMS = [];
  var MONTHS = [];
  var byMonth = new Map();
  var state = { month: null, tab: "month", member: null };

  var main = document.getElementById("main");
  var monthSel = document.getElementById("monthSel");
  var prevBtn = document.getElementById("prevMonth");
  var nextBtn = document.getElementById("nextMonth");

  /* ── 시간 계산 ─────────────────────────────────────── */

  function kst(ts) {
    var d = new Date((ts + KST) * 1000);
    return {
      y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(),
      h: d.getUTCHours(), mi: d.getUTCMinutes(), dow: d.getUTCDay()
    };
  }
  function mk(ts) { var p = kst(ts); return p.y + "-" + pad(p.mo); }
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function hhmm(ts) { var p = kst(ts); return pad(p.h) + ":" + pad(p.mi); }

  function fmtDur(sec) {
    if (sec < 60) return Math.round(sec) + "초";
    var t = Math.round(sec / 60), h = Math.floor(t / 60), m = t % 60;
    if (h && m) return h + "시간 " + m + "분";
    if (h) return h + "시간";
    return m + "분";
  }
  function durParts(sec) {
    var t = Math.round(sec / 60), h = Math.floor(t / 60), m = t % 60;
    return [h, m];
  }
  function bigDur(sec) {
    var p = durParts(sec);
    if (!p[0]) return p[1] + "<small>분</small>";
    if (!p[1]) return p[0].toLocaleString() + "<small>시간</small>";
    return p[0].toLocaleString() + "<small>시간</small> " + p[1] + "<small>분</small>";
  }
  function hours(sec) { return Math.round(sec / 3600 * 10) / 10; }
  function monthLabel(m) { var a = m.split("-"); return a[0] + "년 " + Number(a[1]) + "월"; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function rgb(hex) {
    var h = hex.replace("#", "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(hex, a) { var c = rgb(hex); return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function lum(hex) {
    var c = rgb(hex);
    return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  }
  // 어두운 상징색은 배경에 묻혀서 화면에서는 조금 밝게 쓴다
  function tone(hex) {
    var c = rgb(hex), l = lum(hex);
    if (l >= 0.3) return hex;
    var k = Math.min(0.45, (0.3 - l) / 0.3 * 0.5);
    var m = c.map(function (v) { return Math.round(v + (255 - v) * k); });
    return "#" + m.map(function (v) { return (v < 16 ? "0" : "") + v.toString(16); }).join("");
  }

  /* ── 자료 준비 ─────────────────────────────────────── */

  function index() {
    byMonth = new Map();
    STREAMS.forEach(function (s) {
      var key = mk(s.start);
      s.mk = key;
      if (!byMonth.has(key)) byMonth.set(key, []);
      byMonth.get(key).push(s);
    });
    byMonth.forEach(function (list) { list.sort(function (a, b) { return b.start - a.start; }); });

    var keys = Array.from(byMonth.keys()).sort();
    var now = new Date();
    var cur = now.getFullYear() + "-" + pad(now.getMonth() + 1);
    var last = keys.length ? keys[keys.length - 1] : cur;
    if (cur > last) last = cur;
    var first = keys.length ? keys[0] : cur;

    MONTHS = [];
    var y = Number(first.slice(0, 4)), m = Number(first.slice(5));
    var ly = Number(last.slice(0, 4)), lm = Number(last.slice(5));
    while (y < ly || (y === ly && m <= lm)) {
      MONTHS.push(y + "-" + pad(m));
      m += 1;
      if (m > 12) { m = 1; y += 1; }
    }
  }

  function latestMonthOf(id) {
    for (var i = STREAMS.length - 1; i >= 0; i--) {
      if (MEMBERS[STREAMS[i].mi].id === id) return STREAMS[i].mk;
    }
    return null;
  }

  function statsFor(list) {
    var total = 0, longest = null;
    (list || []).forEach(function (s) {
      total += s.dur;
      if (!longest || s.dur > longest.dur) longest = s;
    });
    return { total: total, count: (list || []).length, avg: list && list.length ? total / list.length : 0, longest: longest };
  }

  function memberMonth(key) {
    var rows = byMonth.get(key) || [];
    var out = MEMBERS.map(function (m, i) {
      return { i: i, m: m, list: [] };
    });
    rows.forEach(function (s) { out[s.mi].list.push(s); });
    out.forEach(function (r) { r.st = statsFor(r.list); });
    return out;
  }

  /* ── 그리기 ────────────────────────────────────────── */

  function render() {
    if (!state.month) return;
    monthSel.value = state.month;
    var idx = MONTHS.indexOf(state.month);
    prevBtn.disabled = idx <= 0;
    nextBtn.disabled = idx < 0 || idx >= MONTHS.length - 1;

    if (state.member) {
      main.innerHTML = detailHTML();
      return;
    }
    var html = tabsHTML();
    if (state.tab === "month") html += monthHTML();
    else if (state.tab === "all") html += allHTML();
    else html += trendHTML();
    main.innerHTML = html;
    if (state.tab === "trend") {
      var sc = main.querySelector(".trendscroll");
      if (sc) sc.scrollLeft = sc.scrollWidth;
    }
  }

  function tabsHTML() {
    var t = [["month", "월간 랭킹"], ["all", "전체 누적"], ["trend", "월별 추이"]];
    return '<nav class="tabs">' + t.map(function (x) {
      return '<button type="button" data-tab="' + x[0] + '" class="' + (state.tab === x[0] ? "on" : "") + '">' + x[1] + "</button>";
    }).join("") + "</nav>";
  }

  function deltaHTML(now, prev, unit) {
    if (prev == null) return "";
    var diff = now - prev;
    if (!diff) return "";
    var sign = diff > 0 ? "+" : "−";
    var body = unit === "count" ? Math.abs(diff) + "회" : fmtDur(Math.abs(diff));
    return '<div class="d ' + (diff > 0 ? "up" : "down") + '">지난달 ' + sign + body + "</div>";
  }

  function monthHTML() {
    var rows = memberMonth(state.month);
    var total = 0, count = 0, longest = null;
    rows.forEach(function (r) {
      total += r.st.total;
      count += r.st.count;
      if (r.st.longest && (!longest || r.st.longest.dur > longest.dur)) longest = r.st.longest;
    });

    var idx = MONTHS.indexOf(state.month);
    var prevKey = idx > 0 ? MONTHS[idx - 1] : null;
    var prevRows = prevKey ? memberMonth(prevKey) : null;
    var prevTotal = 0, prevCount = 0;
    if (prevRows) prevRows.forEach(function (r) { prevTotal += r.st.total; prevCount += r.st.count; });

    var isLast = idx === MONTHS.length - 1;
    var parts = state.month.split("-");
    var y = Number(parts[0]), mo = Number(parts[1]);
    var lastDay = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    var p = kst(STREAMS.length ? STREAMS[STREAMS.length - 1].start : 0);
    var endDay = isLast && p.y === y && p.mo === mo ? p.d : lastDay;
    var rangeText = mo + "월 1일 ~ " + endDay + "일";

    var html = '<section class="summary">';
    html += '<div class="sumhead"><h2>' + monthLabel(state.month) + "</h2><span>" + rangeText +
      (count ? " · " + rows.filter(function (r) { return r.st.count; }).length + "명 방송" : "") + "</span></div>";
    html += '<div class="kpis">';
    var complete = !isLast;
    html += '<div class="kpi"><div class="l">총 방송 시간</div><div class="v">' + bigDur(total) + "</div>" +
      (count && complete ? deltaHTML(total, prevRows ? prevTotal : null) : "") + "</div>";
    html += '<div class="kpi"><div class="l">방송 횟수</div><div class="v">' + count + "<small>회</small></div>" +
      (count && complete ? deltaHTML(count, prevRows ? prevCount : null, "count") : "") + "</div>";
    html += '<div class="kpi"><div class="l">1회 평균</div><div class="v">' + (count ? bigDur(total / count) : "–") + "</div></div>";
    if (longest) {
      var lp = kst(longest.start);
      html += '<div class="kpi"><div class="l">최장 방송</div><div class="v">' + bigDur(longest.dur) + "</div>" +
        '<div class="d">' + lp.mo + "/" + lp.d + " " + MEMBERS[longest.mi].name + "</div></div>";
    } else {
      html += '<div class="kpi"><div class="l">최장 방송</div><div class="v">–</div></div>';
    }
    html += "</div></section>";

    if (!count) {
      html += '<p class="empty">이 달에 남아 있는 다시보기가 없어요.</p>';
      return html;
    }

    rows = rows.filter(function (r) { return r.st.count; })
      .sort(function (a, b) { return b.st.total - a.st.total; });
    var top = rows[0].st.total;

    html += '<div class="list" style="margin-top:12px">';
    rows.forEach(function (r, n) {
      var m = r.m;
      html += '<button type="button" class="mcard" data-member="' + m.id + '">' +
        '<span class="rank">' + (n + 1) + "</span>" +
        '<span class="who"><span class="dot" style="background:' + tone(m.color) + '"></span>' +
        '<span class="nm">' + esc(m.name) + '</span><span class="genre">' + esc(m.gen) + "</span></span>" +
        '<span class="big">' + bigDur(r.st.total) + "</span>" +
        '<span class="bar"><i style="width:' + Math.max(2, r.st.total / top * 100) + "%;background:" + tone(m.color) + '"></i></span>' +
        '<span class="sub"><b>' + r.st.count + "회</b> · 평균 " + fmtDur(r.st.avg) +
        (r.st.longest ? " · 최장 " + fmtDur(r.st.longest.dur) : "") + "</span>" +
        "</button>";
    });
    html += "</div>";
    return html;
  }

  function allHTML() {
    var per = MEMBERS.map(function (m, i) { return { i: i, m: m, total: 0, count: 0, longest: null }; });
    var total = 0;
    STREAMS.forEach(function (s) {
      var r = per[s.mi];
      r.total += s.dur; r.count += 1;
      if (!r.longest || s.dur > r.longest.dur) r.longest = s;
      total += s.dur;
    });
    var first = MONTHS[0], last = MONTHS[MONTHS.length - 1];

    var html = '<section class="summary"><div class="sumhead"><h2>전체 누적</h2><span>' +
      monthLabel(first) + " ~ " + monthLabel(last) + "</span></div>";
    html += '<div class="kpis ovtotal" style="grid-template-columns:repeat(3,1fr)">';
    html += '<div class="kpi"><div class="l">총 방송 시간</div><div class="v">' + bigDur(total) + "</div></div>";
    html += '<div class="kpi"><div class="l">총 방송 횟수</div><div class="v">' + STREAMS.length + "<small>회</small></div></div>";
    html += '<div class="kpi"><div class="l">1회 평균</div><div class="v">' + bigDur(total / STREAMS.length) + "</div></div>";
    html += "</div></section>";

    per = per.filter(function (r) { return r.count; }).sort(function (a, b) { return b.total - a.total; });
    var top = per[0].total;

    html += '<div class="list" style="margin-top:12px">';
    per.forEach(function (r, n) {
      var m = r.m;
      html += '<button type="button" class="mcard" data-member="' + m.id + '">' +
        '<span class="rank">' + (n + 1) + "</span>" +
        '<span class="who"><span class="dot" style="background:' + tone(m.color) + '"></span>' +
        '<span class="nm">' + esc(m.name) + '</span><span class="genre">' + esc(m.gen) + "</span></span>" +
        '<span class="big">' + bigDur(r.total) + "</span>" +
        '<span class="bar"><i style="width:' + Math.max(2, r.total / top * 100) + "%;background:" + tone(m.color) + '"></i></span>' +
        '<span class="sub"><b>' + r.count + "회</b> · 평균 " + fmtDur(r.total / r.count) +
        (r.longest ? " · 최장 " + fmtDur(r.longest.dur) : "") + "</span>" +
        "</button>";
    });
    html += "</div>";
    return html;
  }

  function trendHTML() {
    var totals = MONTHS.map(function (k) {
      var list = byMonth.get(k) || [];
      var t = 0;
      list.forEach(function (s) { t += s.dur; });
      return { k: k, total: t, count: list.length };
    });
    var max = Math.max.apply(null, totals.map(function (x) { return x.total; })) || 1;
    var html = '<div class="trend"><div class="calhead"><h3>월별 총 방송 시간</h3><span>막대를 누르면 그 달로 이동</span></div>';
    html += '<div class="trendscroll"><div class="bars">';
    totals.forEach(function (x) {
      var h = Math.max(x.total ? 3 : 0, Math.round(x.total / max * 98));
      var on = x.k === state.month ? " on" : "";
      html += '<button type="button" class="barcol' + on + '" data-month="' + x.k + '" title="' + monthLabel(x.k) + " · " + Math.round(x.total / 3600).toLocaleString() + '시간 · ' + x.count + '회">' +
        '<span class="bb" style="height:' + h + 'px">' +
        (x.total && h > 34 ? '<b class="bv">' + Math.round(x.total / 3600) + "</b>" : "") +
        "</span></button>";
    });
    html += '</div><div class="xaxis">';
    totals.forEach(function (x) {
      html += '<span class="xl">' + Number(x.k.split("-")[1]) + "</span>";
    });
    html += '</div><div class="xyear">';
    totals.forEach(function (x) {
      var p = x.k.split("-");
      html += '<span class="xl">' + (p[1] === "01" ? "'" + p[0].slice(2) : "") + "</span>";
    });
    html += "</div></div>";
    var totalAll = totals.reduce(function (a, b) { return a + b.total; }, 0);
    html += '<p class="d" style="font-size:11px;color:#5f6a7d;margin:8px 2px 0">' + MONTHS.length + "개월 · 합계 " +
      Math.round(totalAll / 3600).toLocaleString() + "시간 · 막대 높이는 최대 " + Math.round(max / 3600).toLocaleString() + "시간 기준</p>";
    html += "</div>";
    return html;
  }

  function detailHTML() {
    var mi = -1;
    MEMBERS.forEach(function (m, i) { if (m.id === state.member) mi = i; });
    if (mi < 0) { state.member = null; return ""; }
    var m = MEMBERS[mi];
    var list = (byMonth.get(state.month) || []).filter(function (s) { return s.mi === mi; });
    var st = statsFor(list);

    var html = '<div class="dhead"><button type="button" class="backbtn" data-back="1">← 목록</button>' +
      '<div class="dtitle"><span class="dot" style="background:' + tone(m.color) + '"></span><h2>' + esc(m.name) + "</h2></div></div>";
    html += '<p class="dmeta">' + monthLabel(state.month) + (st.count ? " · " + st.count + "회 · " + fmtDur(st.total) : " · 방송 없음") +
      ' · <a href="https://chzzk.naver.com/' + m.chzzk + '" target="_blank" rel="noopener" style="color:#8e99ac">치지직 채널 ↗</a></p>';

    if (st.count) {
      html += '<div class="kpis" style="grid-template-columns:repeat(3,1fr);margin-bottom:12px">';
      html += '<div class="kpi"><div class="l">총 방송 시간</div><div class="v">' + bigDur(st.total) + "</div></div>";
      html += '<div class="kpi"><div class="l">방송 횟수</div><div class="v">' + st.count + "<small>회</small></div></div>";
      html += '<div class="kpi"><div class="l">최장 방송</div><div class="v">' + bigDur(st.longest.dur) + "</div></div>";
      html += "</div>";
    }

    html += calendarHTML(m, list);
    html += streamListHTML(list);
    return html;
  }

  function calendarHTML(m, list) {
    var parts = state.month.split("-");
    var y = Number(parts[0]), mo = Number(parts[1]);
    var days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    var firstDow = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay();
    var perDay = {}, maxDay = 0;
    list.forEach(function (s) {
      var p = kst(s.start);
      perDay[p.d] = (perDay[p.d] || 0) + s.dur;
      if (perDay[p.d] > maxDay) maxDay = perDay[p.d];
    });

    var html = '<div class="calwrap"><div class="calhead"><h3>' + mo + "월 달력</h3><span>칸 안 숫자는 방송 시간</span></div><div class=\"cal\">";
    WD.forEach(function (w, i) {
      html += '<span class="wd' + (i === 0 ? " sun" : i === 6 ? " sat" : "") + '">' + w + "</span>";
    });
    for (var e = 0; e < firstDow; e++) html += '<span class="cell empty"></span>';
    for (var d = 1; d <= days; d++) {
      var sec = perDay[d] || 0;
      if (!sec) { html += '<span class="cell"><span class="d">' + d + "</span></span>"; continue; }
      var ratio = maxDay ? sec / maxDay : 0;
      var a = (0.18 + 0.72 * ratio).toFixed(2);
      var cnt = list.filter(function (s) { return kst(s.start).d === d; }).length;
      var col = tone(m.color);
      var light = lum(col) > 0.58;
      var fg = light ? "#10151e" : "#ffffff";
      var fgDim = light ? "rgba(16,21,30,.72)" : "rgba(255,255,255,.78)";
      html += '<span class="cell has" style="background:' + rgba(col, a) + ";border-color:" + rgba(col, Math.min(0.9, a + 0.12)) +
        '" title="' + mo + "월 " + d + "일 · " + cnt + "회 · " + fmtDur(sec) + '">' +
        '<span class="d" style="color:' + fgDim + '">' + d + "</span>" +
        '<span class="h" style="color:' + fg + '">' + hours(sec) + "</span></span>";
    }
    html += '</div><div class="calle"><span>옅음</span><i style="background:' + rgba(col, 0.2) + '"></i><i style="background:' +
      rgba(col, 0.55) + '"></i><i style="background:' + rgba(col, 0.9) + '"></i><span>진함 · 최대 ' + hours(maxDay) + "시간</span></div></div>";
    return html;
  }

  function streamListHTML(list) {
    if (!list.length) return '<p class="empty">이 달에는 다시보기가 남아 있는 방송이 없어요.</p>';
    var html = '<div class="slist"><h3>' + Number(state.month.split("-")[1]) + "월 방송 <span>" + list.length + "개</span></h3>";
    list.forEach(function (s) {
      var a = kst(s.start), b = kst(s.end);
      var nextDay = b.d !== a.d || b.mo !== a.mo;
      html += '<a class="srow" href="https://chzzk.naver.com/video/' + s.no + '" target="_blank" rel="noopener">' +
        '<span class="l1"><span class="date">' + a.mo + "/" + pad(a.d) + " (" + WD[a.dow] + ')</span>' +
        '<span class="time">' + hhmm(s.start) + " ~ " + hhmm(s.end) + (nextDay ? '<span class="plus">+1</span>' : "") + "</span>" +
        '<span class="dur">' + fmtDur(s.dur) + "</span></span>" +
        '<span class="l2"><span class="ti">' + esc(s.title || "제목 없음") + '</span><span class="go">다시보기 ↗</span></span>' +
        "</a>";
    });
    html += "</div>";
    return html;
  }

  /* ── 상호작용 ──────────────────────────────────────── */

  function shift(delta) {
    var i = MONTHS.indexOf(state.month) + delta;
    if (i < 0 || i >= MONTHS.length) return;
    state.month = MONTHS[i];
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  monthSel.addEventListener("change", function () {
    state.month = monthSel.value;
    render();
  });
  prevBtn.addEventListener("click", function () { shift(-1); });
  nextBtn.addEventListener("click", function () { shift(1); });

  main.addEventListener("click", function (ev) {
    var t = ev.target.closest("[data-tab]");
    if (t) { state.tab = t.getAttribute("data-tab"); state.member = null; render(); return; }
    var c = ev.target.closest("[data-member]");
    if (c) {
      state.member = c.getAttribute("data-member");
      if (state.tab === "all") state.month = latestMonthOf(state.member) || state.month;
      state.tab = "month";
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    var b = ev.target.closest("[data-back]");
    if (b) { state.member = null; render(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    var mb = ev.target.closest("[data-month]");
    if (mb) {
      state.month = mb.getAttribute("data-month");
      state.tab = "month";
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });

  /* ── 시작 ─────────────────────────────────────────── */

  fetch("data/broadcasts.json", { cache: "no-cache" })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      MEMBERS = d.members || [];
      STREAMS = (d.streams || []).map(function (row) {
        return { mi: row[0], end: row[1], dur: row[2], title: row[3], no: row[4], start: row[1] - row[2] };
      }).filter(function (s) { return s.dur > 0 && s.mi >= 0 && s.mi < MEMBERS.length; })
        .sort(function (a, b) { return a.start - b.start; });

      index();
      MONTHS.forEach(function (k) {
        var o = document.createElement("option");
        o.value = k;
        o.textContent = monthLabel(k);
        monthSel.appendChild(o);
      });
      state.month = MONTHS[MONTHS.length - 1];
      document.getElementById("stamp").textContent = d.updated
        ? "마지막 방송 " + d.updated.replace("T", " ").replace(/-/g, ".").replace(/^(\d{4})\.(\d{2})\.(\d{2})/, "$1. $2. $3") + " · 기록 " + STREAMS.length.toLocaleString() + "개"
        : "";
      render();
    })
    .catch(function () {
      main.innerHTML = '<p class="empty">기록을 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</p>';
    });
})();
