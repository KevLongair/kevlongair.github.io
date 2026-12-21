(() => {
  // <stdin>
  (function() {
    "use strict";
    var TIME_RE = /^(\d{1,2}):(\d{2}):(\d{2})$/;
    var DURATION_STEPS = [10, 15, 30, 60, 120, 300, 600, 900, 1200, 1800, 3600, 7200];
    var GENDER = { Male: "#0072B2", Female: "#D55E00" };
    var CANONICAL_FEMALE = ["F", "FU18", "FU23", "FSEN", "F35", "F40", "F45", "F50", "F55", "F60", "F65", "F70", "F75"];
    var CANONICAL_MALE = ["M", "MU18", "MU23", "MSEN", "M35", "M40", "M45", "M50", "M55", "M60", "M65", "M70", "M75"];
    var CANONICAL_CATS = CANONICAL_FEMALE.concat(CANONICAL_MALE);
    var TABLE_COLS = [
      { key: "pos", label: "Pos", num: true },
      { key: "name", label: "Name", num: false },
      { key: "club", label: "Club", num: false },
      { key: "cat", label: "Cat", num: false },
      { key: "sec", label: "Time", num: true },
      { key: "behind_sec", label: "Behind", num: true }
    ];
    function pad2(n) {
      return d3.format("02d")(n);
    }
    function parseDurationSec(str) {
      if (typeof str !== "string") return null;
      var m = TIME_RE.exec(str.trim());
      if (!m) return null;
      return parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + parseInt(m[3], 10);
    }
    function formatDuration(sec, opts) {
      if (sec === null || sec === void 0 || !isFinite(sec)) return "\u2014";
      var o = opts || {};
      var rounded = Math.round(sec);
      var prefix = "";
      if (rounded < 0) {
        prefix = "\u2212";
        rounded = Math.abs(rounded);
      } else if (o.signed && rounded > 0) {
        prefix = "+";
      }
      var h = Math.floor(rounded / 3600);
      var rem = rounded % 3600;
      var m = Math.floor(rem / 60);
      var s = rem % 60;
      if (o.showSeconds === false) {
        if (s >= 30) {
          m += 1;
          if (m === 60) {
            m = 0;
            h += 1;
          }
        }
        return prefix + h + ":" + pad2(m);
      }
      if (h > 0 || o.alwaysHours) {
        return prefix + h + ":" + pad2(m) + ":" + pad2(s);
      }
      return prefix + m + ":" + pad2(s);
    }
    function formatInt(val) {
      if (val === null || val === void 0 || !isFinite(val)) return "\u2014";
      return d3.format(",d")(Math.round(val));
    }
    function formatPct(val, decimals) {
      if (val === null || val === void 0 || !isFinite(val)) return "\u2014";
      return d3.format("." + (decimals === void 0 ? 1 : decimals) + "f")(val) + "%";
    }
    function escapeHtml(str) {
      return String(str === void 0 || str === null ? "" : str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }
    function isUnattached(club) {
      return !club || !String(club).trim();
    }
    function clubLabel(club) {
      return isUnattached(club) ? "Unattached" : String(club).trim();
    }
    function genderFromCategory(cat) {
      var c = String(cat || "").trim();
      if (!c) return "Male";
      return c.charAt(0).toUpperCase() === "F" ? "Female" : "Male";
    }
    function durationTicks(minSec, maxSec, targetCount) {
      var lo = Math.min(minSec, maxSec);
      var hi = Math.max(minSec, maxSec);
      var span = hi - lo;
      var target = Math.max(2, targetCount || 6);
      if (!isFinite(span) || span <= 0) {
        return { step: 60, domain: [lo, hi], values: [lo] };
      }
      var ideal = span / target;
      var step = DURATION_STEPS[DURATION_STEPS.length - 1];
      for (var i = 0; i < DURATION_STEPS.length; i++) {
        if (DURATION_STEPS[i] >= ideal) {
          step = DURATION_STEPS[i];
          break;
        }
      }
      var d0 = Math.floor(lo / step) * step;
      var d1 = Math.ceil(hi / step) * step;
      if (d1 === d0) d1 = d0 + step;
      var values = [];
      for (var v = d0; v <= d1 + step * 1e-6; v += step) {
        values.push(Math.round(v));
      }
      return { step, domain: [d0, d1], values };
    }
    function hashString(str) {
      var s = String(str === void 0 || str === null ? "" : str);
      var h = 2166136261 >>> 0;
      for (var i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
      }
      return h >>> 0;
    }
    function seededRandom(seed) {
      var a = (typeof seed === "number" ? seed : hashString(seed)) >>> 0;
      return function() {
        a = a + 1831565813 >>> 0;
        var t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
      };
    }
    function jitterForKey(key, halfRange) {
      var r = seededRandom(hashString(key))();
      return (r * 2 - 1) * (halfRange === void 0 ? 1 : halfRange);
    }
    function computeBoxStats(sortedValues) {
      var vals = sortedValues || [];
      var n = vals.length;
      if (n === 0) return null;
      var min = vals[0];
      var max = vals[n - 1];
      var q1 = d3.quantileSorted(vals, 0.25);
      var median = d3.quantileSorted(vals, 0.5);
      var q3 = d3.quantileSorted(vals, 0.75);
      var iqr = q3 - q1;
      var loFence = q1 - 1.5 * iqr;
      var hiFence = q3 + 1.5 * iqr;
      var whiskerLow = min;
      var whiskerHigh = max;
      for (var j = 0; j < n; j++) {
        if (vals[j] >= loFence) {
          whiskerLow = vals[j];
          break;
        }
      }
      for (var k = n - 1; k >= 0; k--) {
        if (vals[k] <= hiFence) {
          whiskerHigh = vals[k];
          break;
        }
      }
      return {
        n,
        min,
        q1,
        median,
        q3,
        max,
        iqr,
        whiskerLow,
        whiskerHigh
      };
    }
    function kernelEpanechnikov(bw) {
      var k = bw > 0 ? bw : 1;
      return function(v) {
        var u = v / k;
        return Math.abs(u) <= 1 ? 0.75 * (1 - u * u) / k : 0;
      };
    }
    function kernelDensityEstimator(kernel, thresholds) {
      return function(sample) {
        var n = sample.length;
        if (n === 0) {
          return thresholds.map(function(x) {
            return [x, 0];
          });
        }
        return thresholds.map(function(x) {
          var sum = 0;
          for (var i = 0; i < n; i++) {
            sum += kernel(x - sample[i]);
          }
          return [x, sum / n];
        });
      };
    }
    function silvermanBandwidth(values, minBw) {
      var n = values ? values.length : 0;
      var floor = minBw === void 0 ? 1 : minBw;
      if (n < 2) return floor;
      var mean = d3.mean(values);
      var sd = d3.deviation(values) || 0;
      var sorted = values.slice().sort(d3.ascending);
      var stats = computeBoxStats(sorted);
      var sigma = stats && stats.iqr > 0 ? Math.min(sd, stats.iqr / 1.34) : sd;
      var bw = 0.9 * sigma * Math.pow(n, -0.2) * 1.35;
      if (!isFinite(bw) || bw < floor) return floor;
      return bw;
    }
    function getContainerWidth(el, fallback) {
      if (!el) return fallback || 600;
      var rect = el.getBoundingClientRect();
      return rect && rect.width > 40 ? Math.floor(rect.width) : fallback || 600;
    }
    function renderEmptyState(el, message) {
      if (!el) return;
      el.innerHTML = '<div class="RaceResultsEmpty">' + escapeHtml(message || "No matching data.") + "</div>";
    }
    function createAccessibleSvg(el, opts) {
      if (!el || !window.d3) return null;
      var o = opts || {};
      var width = o.width || getContainerWidth(el, 600);
      var height = o.height || 300;
      var id = o.id || "svg-race-results";
      var titleId = id + "-title";
      var descId = id + "-desc";
      var sel = d3.select(el);
      sel.selectAll("*").remove();
      sel.append("span").attr("id", titleId).attr("class", "visually-hidden").text(o.title || "Chart");
      sel.append("span").attr("id", descId).attr("class", "visually-hidden").text(o.desc || o.title || "Chart");
      return sel.append("svg").attr("viewBox", "0 0 " + width + " " + height).attr("width", width).attr("height", height).attr("role", "img").attr("aria-labelledby", titleId + " " + descId);
    }
    function tooltipRow(key, val) {
      return '<div class="RaceResultsTooltipRow"><span class="RaceResultsTooltipKey">' + escapeHtml(key) + '</span><span class="RaceResultsTooltipVal">' + escapeHtml(val) + "</span></div>";
    }
    var tooltipEl = null;
    function ensureTooltip() {
      if (tooltipEl && tooltipEl.isConnected) return tooltipEl;
      tooltipEl = document.getElementById("race-results-tooltip");
      if (!tooltipEl) {
        tooltipEl = document.createElement("div");
        tooltipEl.id = "race-results-tooltip";
        tooltipEl.className = "RaceResultsTooltip";
        tooltipEl.setAttribute("role", "status");
        tooltipEl.setAttribute("aria-live", "polite");
        tooltipEl.hidden = true;
        document.body.appendChild(tooltipEl);
      }
      return tooltipEl;
    }
    function showTooltip(html, event) {
      var node = ensureTooltip();
      node.innerHTML = html;
      node.hidden = false;
      moveTooltip(event);
    }
    function moveTooltip(event) {
      var node = ensureTooltip();
      if (node.hidden || !event) return;
      var x = event.clientX || 0;
      var y = event.clientY || 0;
      var rect = node.getBoundingClientRect();
      var vw = window.innerWidth || 1024;
      var vh = window.innerHeight || 768;
      var left = x + 14;
      var top = y + 14;
      if (left + rect.width + 8 > vw) left = x - rect.width - 14;
      if (top + rect.height + 8 > vh) top = y - rect.height - 14;
      node.style.left = Math.round(Math.max(8, left)) + "px";
      node.style.top = Math.round(Math.max(8, top)) + "px";
    }
    function hideTooltip() {
      ensureTooltip().hidden = true;
    }
    function reducedMotion() {
      return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    }
    function debounce(fn, wait) {
      var timer = null;
      return function() {
        var ctx = this;
        var args = arguments;
        if (timer !== null) window.clearTimeout(timer);
        timer = window.setTimeout(function() {
          timer = null;
          fn.apply(ctx, args);
        }, wait || 150);
      };
    }
    function resolveStatus(row) {
      var status = String(row.status || "").trim().toLowerCase();
      if (status === "finished" || status === "dnf") return status;
      return parseDurationSec(row.time) !== null ? "finished" : "dnf";
    }
    function normalizeRace(raw, pageMeta) {
      var results = raw && raw.results || [];
      var finishers = [];
      var dnfs = [];
      var i;
      for (i = 0; i < results.length; i++) {
        var row = results[i] || {};
        var status = resolveStatus(row);
        var name = String(row.name || "").trim();
        var club = String(row.club || "").trim() || null;
        var cat = String(row.category || "").trim();
        var cls = genderFromCategory(cat);
        if (status === "dnf") {
          dnfs.push({
            id: "dnf-" + i + "-" + name,
            name,
            club,
            cat,
            cls
          });
          continue;
        }
        var sec = parseDurationSec(row.time);
        if (sec === null) {
          dnfs.push({
            id: "dnf-" + i + "-" + name,
            name,
            club,
            cat,
            cls
          });
          continue;
        }
        var pos = row.position != null ? Number(row.position) : finishers.length + 1;
        finishers.push({
          id: String(pos) + "|" + name,
          pos,
          name,
          club,
          cat,
          cls,
          sec,
          time: String(row.time || "").trim(),
          behind_sec: 0
        });
      }
      finishers.sort(function(a, b) {
        return a.pos - b.pos || a.sec - b.sec || a.name.localeCompare(b.name);
      });
      var winnerSec = finishers.length ? finishers[0].sec : null;
      for (i = 0; i < finishers.length; i++) {
        finishers[i].behind_sec = winnerSec != null ? Math.max(0, finishers[i].sec - winnerSec) : 0;
      }
      var secs = finishers.map(function(f) {
        return f.sec;
      });
      var distanceKm = pageMeta.distanceKm;
      var ascentM = pageMeta.ascentM;
      var gaKm = distanceKm != null && ascentM != null && isFinite(distanceKm) && isFinite(ascentM) ? distanceKm + 8 * ascentM / 1e3 : null;
      return {
        name: raw && (raw.title || raw.filename) || pageMeta.title || "Race",
        distanceKm,
        ascentM,
        gaKm,
        finishers,
        dnfs,
        finishers_count: finishers.length,
        dnf_count: dnfs.length,
        winner_sec: winnerSec,
        slowest_sec: secs.length ? d3.max(secs) : null,
        median_sec: secs.length ? Math.round(d3.median(secs)) : null
      };
    }
    function defaultState() {
      return {
        gender: "All",
        cat: "All",
        club: "",
        runner: "",
        histSplit: false,
        histZoom: false,
        ageCatSort: "canonical",
        timeBrush: null,
        sortCol: "pos",
        sortDir: "asc",
        highlightedId: null
      };
    }
    function findWinner(finishers, cls) {
      var best = null;
      for (var i = 0; i < finishers.length; i++) {
        var r = finishers[i];
        if (cls && r.cls !== cls) continue;
        if (!best || r.sec < best.sec || r.sec === best.sec && r.pos < best.pos) {
          best = r;
        }
      }
      return best;
    }
    function catRank(cat) {
      var idx = CANONICAL_CATS.indexOf(cat);
      return idx === -1 ? 999 : idx;
    }
    function RaceResultsViz(root) {
      this.root = root;
      this.race = null;
      this.state = defaultState();
      this.pendingScrollId = null;
      this._bound = false;
    }
    RaceResultsViz.prototype.setState = function(patch) {
      var keys = Object.keys(patch || {});
      for (var i = 0; i < keys.length; i++) {
        this.state[keys[i]] = patch[keys[i]];
      }
      this.render();
    };
    RaceResultsViz.prototype.toggleHighlight = function(id, scrollToRow) {
      var next = this.state.highlightedId === id ? null : id;
      this.pendingScrollId = next && scrollToRow ? next : null;
      this.setState({ highlightedId: next });
    };
    RaceResultsViz.prototype.filterFinishers = function(includeBrush) {
      var race = this.race;
      var st = this.state;
      var out = [];
      var fins = race.finishers || [];
      var gender = st.gender || "All";
      var cat = st.cat || "All";
      var clubQ = String(st.club || "").trim().toLowerCase();
      var runnerQ = String(st.runner || "").trim().toLowerCase();
      var brush = includeBrush && Array.isArray(st.timeBrush) && st.timeBrush.length === 2 ? st.timeBrush : null;
      for (var i = 0; i < fins.length; i++) {
        var r = fins[i];
        if (gender !== "All" && r.cls !== gender) continue;
        if (cat !== "All" && r.cat !== cat) continue;
        if (clubQ && clubLabel(r.club).toLowerCase().indexOf(clubQ) === -1) continue;
        if (runnerQ && String(r.name || "").toLowerCase().indexOf(runnerQ) === -1) continue;
        if (brush && (r.sec < brush[0] || r.sec > brush[1])) continue;
        out.push(r);
      }
      return out;
    };
    RaceResultsViz.prototype.populateControls = function() {
      var root = this.root;
      var race = this.race;
      var st = this.state;
      var catSel = root.querySelector('[data-rr="cat"]');
      var clubList = root.querySelector('[data-rr="club-list"]');
      var fins = race.finishers || [];
      var catSet = /* @__PURE__ */ Object.create(null);
      var clubSet = /* @__PURE__ */ Object.create(null);
      var hasUnattached = false;
      var i;
      for (i = 0; i < fins.length; i++) {
        if (fins[i].cat) catSet[fins[i].cat] = true;
        if (isUnattached(fins[i].club)) hasUnattached = true;
        else clubSet[String(fins[i].club).trim()] = true;
      }
      if (catSel && !catSel.dataset.populated) {
        var opts = ['<option value="All">All categories</option>'];
        var added = /* @__PURE__ */ Object.create(null);
        for (i = 0; i < CANONICAL_CATS.length; i++) {
          var code = CANONICAL_CATS[i];
          if (catSet[code]) {
            opts.push('<option value="' + escapeHtml(code) + '">' + escapeHtml(code) + "</option>");
            added[code] = true;
          }
        }
        Object.keys(catSet).filter(function(k) {
          return !added[k];
        }).sort().forEach(function(k) {
          opts.push('<option value="' + escapeHtml(k) + '">' + escapeHtml(k) + "</option>");
        });
        catSel.innerHTML = opts.join("");
        catSel.dataset.populated = "1";
      }
      if (clubList && !clubList.dataset.populated) {
        var clubs = Object.keys(clubSet).sort();
        if (hasUnattached) clubs.push("Unattached");
        clubList.innerHTML = clubs.map(function(name) {
          return '<option value="' + escapeHtml(name) + '"></option>';
        }).join("");
        clubList.dataset.populated = "1";
      }
      if (catSel) {
        var target = st.cat || "All";
        var valid = false;
        for (i = 0; i < catSel.options.length; i++) {
          if (catSel.options[i].value === target) {
            valid = true;
            break;
          }
        }
        if (!valid) {
          target = "All";
          st.cat = "All";
        }
        catSel.value = target;
      }
    };
    RaceResultsViz.prototype.updateCourseNote = function() {
      var el = this.root.querySelector('[data-rr="course-note"]');
      if (!el) return;
      var race = this.race;
      var parts = [race.name];
      if (race.distanceKm != null && isFinite(race.distanceKm)) {
        parts.push(d3.format(".1f")(race.distanceKm) + " km");
      }
      if (race.ascentM != null && isFinite(race.ascentM)) {
        parts.push(formatInt(race.ascentM) + " m ascent");
      }
      if (race.gaKm != null && isFinite(race.gaKm)) {
        parts.push("GAD " + d3.format(".1f")(race.gaKm) + " km");
      }
      parts.push(formatInt(race.finishers_count) + " finishers");
      if (race.dnf_count) parts.push(formatInt(race.dnf_count) + " DNF");
      el.textContent = parts.join(" \xB7 ") + ".";
    };
    RaceResultsViz.prototype.renderStatsStrip = function(filtered, brushed) {
      var strip = this.root.querySelector('[data-rr="stats"]');
      if (!strip) return;
      var st = this.state;
      var race = this.race;
      var hasBrush = Array.isArray(st.timeBrush) && st.timeBrush.length === 2;
      var active = hasBrush ? brushed : filtered;
      var secs = active.map(function(r) {
        return r.sec;
      }).sort(d3.ascending);
      var stats = computeBoxStats(secs);
      var p90 = secs.length > 0 ? d3.quantileSorted(secs, 0.9) : null;
      var winner = findWinner(race.finishers, null);
      var fWinner = findWinner(race.finishers, "Female");
      var cards = [
        {
          label: hasBrush ? "In brush" : "Filtered",
          value: formatInt(active.length),
          sub: hasBrush ? formatInt(filtered.length) + " filtered \xB7 brushed" : "of " + formatInt(race.finishers_count) + " finishers"
        },
        {
          label: "Winner",
          value: winner ? formatDuration(winner.sec) : "\u2014",
          sub: winner ? winner.name : "\u2014"
        },
        {
          label: "1st Female",
          value: fWinner ? formatDuration(fWinner.sec) : "\u2014",
          sub: fWinner ? fWinner.name : "\u2014"
        },
        {
          label: "Median",
          value: stats ? formatDuration(stats.median) : "\u2014",
          sub: stats ? "n = " + formatInt(stats.n) : "No matches"
        },
        {
          label: "IQR (Q1\u2013Q3)",
          value: stats ? formatDuration(stats.iqr) : "\u2014",
          sub: stats ? formatDuration(stats.q1, { showSeconds: false }) + " \u2013 " + formatDuration(stats.q3, { showSeconds: false }) : "\u2014"
        },
        {
          label: "90th pct",
          value: p90 !== null ? formatDuration(p90) : "\u2014",
          sub: stats ? "Slowest " + formatDuration(stats.max, { showSeconds: false }) : "\u2014"
        },
        {
          label: "DNFs",
          value: formatInt(race.dnf_count),
          sub: "Excluded from times"
        }
      ];
      strip.innerHTML = cards.map(function(c) {
        return '<div class="RaceResultsStat"><div class="RaceResultsStatLabel">' + escapeHtml(c.label) + '</div><div class="RaceResultsStatValue">' + escapeHtml(c.value) + '</div><div class="RaceResultsStatSub">' + escapeHtml(c.sub) + "</div></div>";
      }).join("");
    };
    RaceResultsViz.prototype.getSharedTimeDomain = function(filtered) {
      var race = this.race;
      var st = this.state;
      var lo = race.winner_sec;
      var hi = race.slowest_sec;
      if (st.histZoom && filtered.length > 0) {
        lo = d3.min(filtered, function(d) {
          return d.sec;
        });
        hi = d3.max(filtered, function(d) {
          return d.sec;
        });
      } else if ((lo == null || hi == null) && filtered.length > 0) {
        lo = d3.min(filtered, function(d) {
          return d.sec;
        });
        hi = d3.max(filtered, function(d) {
          return d.sec;
        });
      }
      if (lo == null) lo = 0;
      if (hi == null) hi = lo + 300;
      if (hi <= lo) {
        lo = Math.max(0, lo - 60);
        hi = hi + 60;
      }
      return [lo, hi];
    };
    RaceResultsViz.prototype.renderHistogram = function(filtered, brushed) {
      var self = this;
      var host = this.root.querySelector('[data-rr="hist"]');
      var noteEl = this.root.querySelector('[data-rr="hist-note"]');
      var clearBtn = this.root.querySelector('[data-rr="brush-clear"]');
      var st = this.state;
      var race = this.race;
      var hasBrush = Array.isArray(st.timeBrush) && st.timeBrush.length === 2;
      if (clearBtn) clearBtn.hidden = !hasBrush;
      if (!host) return;
      if (filtered.length === 0) {
        renderEmptyState(host, "No finishers match the current filters.");
        if (noteEl) noteEl.textContent = "Adjust filters or reset to view the finish-time distribution.";
        return;
      }
      var width = getContainerWidth(host, 900);
      var height = 320;
      var margin = { top: 28, right: 24, bottom: 48, left: 48 };
      var innerW = Math.max(180, width - margin.left - margin.right);
      var innerH = Math.max(140, height - margin.top - margin.bottom);
      var rawDomain = this.getSharedTimeDomain(filtered);
      var xTickSpec = durationTicks(rawDomain[0], rawDomain[1], Math.max(3, Math.min(10, Math.floor(innerW / 80))));
      var x = d3.scaleLinear().domain(xTickSpec.domain).range([0, innerW]);
      var dom = x.domain();
      var allSecs = filtered.map(function(d) {
        return d.sec;
      }).sort(d3.ascending);
      var fdCount = d3.thresholdFreedmanDiaconis(allSecs, dom[0], dom[1]);
      var thresholdCount = Math.max(5, Math.min(45, isFinite(fdCount) && fdCount > 0 ? fdCount : 12));
      var binGen = d3.bin().value(function(d) {
        return d.sec;
      }).domain(dom).thresholds(thresholdCount);
      var bins = binGen(filtered);
      var binWidth = bins.length > 0 ? Math.max(1, bins[0].x1 - bins[0].x0) : Math.max(60, (dom[1] - dom[0]) / thresholdCount);
      var splitMF = Boolean(st.histSplit);
      var male = [];
      var female = [];
      var maleBins = [];
      var femaleBins = [];
      var maxCount = 0;
      var i;
      if (splitMF) {
        for (i = 0; i < filtered.length; i++) {
          if (filtered[i].cls === "Male") male.push(filtered[i]);
          else if (filtered[i].cls === "Female") female.push(filtered[i]);
        }
        maleBins = binGen(male);
        femaleBins = binGen(female);
        maxCount = Math.max(
          d3.max(maleBins, function(b) {
            return b.length;
          }) || 0,
          d3.max(femaleBins, function(b) {
            return b.length;
          }) || 0
        );
      } else {
        maxCount = d3.max(bins, function(b) {
          return b.length;
        }) || 0;
      }
      var kdeStep = Math.max(1, (dom[1] - dom[0]) / 160);
      var kdeThresholds = d3.range(dom[0], dom[1] + kdeStep * 0.5, kdeStep);
      function computeScaledKde(vals) {
        if (vals.length < 10) return null;
        var bw = silvermanBandwidth(vals, Math.max(15, binWidth * 0.6));
        var raw = kernelDensityEstimator(kernelEpanechnikov(bw), kdeThresholds)(vals);
        var scale = vals.length * binWidth;
        return raw.map(function(pt) {
          return [pt[0], pt[1] * scale];
        });
      }
      var kdeAll = !splitMF ? computeScaledKde(allSecs) : null;
      var kdeMale = splitMF ? computeScaledKde(
        male.map(function(d) {
          return d.sec;
        })
      ) : null;
      var kdeFemale = splitMF ? computeScaledKde(
        female.map(function(d) {
          return d.sec;
        })
      ) : null;
      var maxKde = Math.max(
        kdeAll ? d3.max(kdeAll, function(p) {
          return p[1];
        }) || 0 : 0,
        kdeMale ? d3.max(kdeMale, function(p) {
          return p[1];
        }) || 0 : 0,
        kdeFemale ? d3.max(kdeFemale, function(p) {
          return p[1];
        }) || 0 : 0
      );
      var y = d3.scaleLinear().domain([0, Math.max(1, maxCount, maxKde) * 1.12]).nice().range([innerH, 0]);
      var svg = createAccessibleSvg(host, {
        id: "svg-rr-hist",
        width,
        height,
        title: race.name + " finish-time histogram",
        desc: "Histogram with KDE of finish times. Drag to brush-filter the results table."
      });
      if (!svg) return;
      var g = svg.append("g").attr("transform", "translate(" + margin.left + "," + margin.top + ")");
      g.append("g").attr("class", "RaceResultsGrid").attr("aria-hidden", "true").call(d3.axisLeft(y).ticks(5).tickSize(-innerW).tickFormat(""));
      function binInBrush(b) {
        if (!hasBrush) return true;
        var mid = (b.x0 + b.x1) / 2;
        return mid >= st.timeBrush[0] && mid <= st.timeBrush[1];
      }
      if (!splitMF) {
        g.selectAll("rect.hist-bar").data(bins).join("rect").attr("class", "hist-bar").attr("x", function(d) {
          return x(d.x0) + 0.5;
        }).attr("width", function(d) {
          return Math.max(0, x(d.x1) - x(d.x0) - 1);
        }).attr("y", function(d) {
          return y(d.length);
        }).attr("height", function(d) {
          return Math.max(0, innerH - y(d.length));
        }).attr("fill", GENDER.Male).attr("fill-opacity", function(d) {
          return binInBrush(d) ? 0.72 : 0.2;
        });
      } else {
        g.selectAll("rect.hist-bar-m").data(maleBins).join("rect").attr("x", function(d) {
          return x(d.x0) + 0.5;
        }).attr("width", function(d) {
          return Math.max(0, x(d.x1) - x(d.x0) - 1);
        }).attr("y", function(d) {
          return y(d.length);
        }).attr("height", function(d) {
          return Math.max(0, innerH - y(d.length));
        }).attr("fill", GENDER.Male).attr("fill-opacity", function(d) {
          return binInBrush(d) ? 0.48 : 0.14;
        });
        g.selectAll("rect.hist-bar-f").data(femaleBins).join("rect").attr("x", function(d) {
          return x(d.x0) + 0.5;
        }).attr("width", function(d) {
          return Math.max(0, x(d.x1) - x(d.x0) - 1);
        }).attr("y", function(d) {
          return y(d.length);
        }).attr("height", function(d) {
          return Math.max(0, innerH - y(d.length));
        }).attr("fill", GENDER.Female).attr("fill-opacity", function(d) {
          return binInBrush(d) ? 0.48 : 0.14;
        });
      }
      var kdeLine = d3.line().x(function(d) {
        return x(d[0]);
      }).y(function(d) {
        return y(d[1]);
      }).curve(d3.curveBasis);
      if (kdeAll) {
        g.append("path").datum(kdeAll).attr("fill", "none").attr("stroke", "#004e7a").attr("stroke-width", 2).attr("d", kdeLine);
      }
      if (kdeMale) {
        g.append("path").datum(kdeMale).attr("fill", "none").attr("stroke", GENDER.Male).attr("stroke-width", 2).attr("d", kdeLine);
      }
      if (kdeFemale) {
        g.append("path").datum(kdeFemale).attr("fill", "none").attr("stroke", GENDER.Female).attr("stroke-width", 2).attr("d", kdeLine);
      }
      var medSec = d3.quantileSorted(allSecs, 0.5);
      var p90Sec = d3.quantileSorted(allSecs, 0.9);
      function drawRefLine(secVal, label, color, labelY) {
        var rx = x(secVal);
        if (rx < 0 || rx > innerW) return;
        g.append("line").attr("x1", rx).attr("x2", rx).attr("y1", 0).attr("y2", innerH).attr("stroke", color).attr("stroke-width", 1.3).attr("stroke-dasharray", "4,3");
        g.append("text").attr("x", rx).attr("y", labelY).attr("text-anchor", rx > innerW - 70 ? "end" : rx < 70 ? "start" : "middle").attr("font-size", "10.5px").attr("font-weight", "600").attr("fill", color).text(label + " " + formatDuration(secVal, { showSeconds: false }));
      }
      drawRefLine(medSec, "Median", "currentColor", -8);
      if (Math.abs(x(p90Sec) - x(medSec)) > 48) {
        drawRefLine(p90Sec, "90th", "#6b7280", -8);
      } else if (allSecs.length >= 2) {
        drawRefLine(p90Sec, "90th", "#6b7280", -18);
      }
      if (st.highlightedId) {
        var hiRunner = null;
        for (i = 0; i < race.finishers.length; i++) {
          if (race.finishers[i].id === st.highlightedId) {
            hiRunner = race.finishers[i];
            break;
          }
        }
        if (hiRunner && hiRunner.sec >= dom[0] && hiRunner.sec <= dom[1]) {
          var hx = x(hiRunner.sec);
          g.append("line").attr("x1", hx).attr("x2", hx).attr("y1", 0).attr("y2", innerH).attr("stroke", GENDER.Female).attr("stroke-width", 2.2);
          g.append("circle").attr("cx", hx).attr("cy", 8).attr("r", 4.5).attr("fill", GENDER.Female).attr("stroke", "#fff").attr("stroke-width", 1.5);
          g.append("text").attr("x", hx > innerW - 120 ? hx - 8 : hx + 8).attr("y", 12).attr("text-anchor", hx > innerW - 120 ? "end" : "start").attr("font-size", "11px").attr("font-weight", "700").attr("fill", GENDER.Female).text(hiRunner.name + " (" + formatDuration(hiRunner.sec) + ")");
        }
      }
      var brush = d3.brushX().extent([
        [0, 0],
        [innerW, innerH]
      ]).on("end", function(event) {
        if (!event.sourceEvent) return;
        if (!event.selection) {
          if (self.state.timeBrush !== null) self.setState({ timeBrush: null });
          return;
        }
        var s0 = Math.round(x.invert(event.selection[0]));
        var s1 = Math.round(x.invert(event.selection[1]));
        if (Math.abs(s1 - s0) < 5) {
          if (self.state.timeBrush !== null) self.setState({ timeBrush: null });
          return;
        }
        var prev = self.state.timeBrush;
        if (!prev || prev[0] !== s0 || prev[1] !== s1) {
          self.setState({ timeBrush: [s0, s1] });
        }
      });
      var brushG = g.append("g").attr("class", "RaceResultsBrush").call(brush);
      if (hasBrush) {
        var c0 = Math.max(dom[0], st.timeBrush[0]);
        var c1 = Math.min(dom[1], st.timeBrush[1]);
        if (c1 > c0) brushG.call(brush.move, [x(c0), x(c1)]);
      }
      var hoverLine = g.append("line").attr("y1", 0).attr("y2", innerH).attr("stroke", "currentColor").attr("stroke-width", 1).attr("stroke-opacity", 0.35).attr("pointer-events", "none").style("display", "none");
      function findBin(list, secVal) {
        for (var b = 0; b < list.length; b++) {
          var isLast = b === list.length - 1;
          if (secVal >= list[b].x0 && (secVal < list[b].x1 || isLast && secVal <= list[b].x1)) {
            return list[b];
          }
        }
        return null;
      }
      brushG.on("pointermove", function(event) {
        var pt = d3.pointer(event, g.node());
        if (pt[0] < 0 || pt[0] > innerW) {
          hoverLine.style("display", "none");
          hideTooltip();
          return;
        }
        var secVal = x.invert(pt[0]);
        var bAll = findBin(bins, secVal);
        if (!bAll) {
          hoverLine.style("display", "none");
          hideTooltip();
          return;
        }
        var midX = x((bAll.x0 + bAll.x1) / 2);
        hoverLine.attr("x1", midX).attr("x2", midX).style("display", null);
        var rangeLabel = formatDuration(bAll.x0, { showSeconds: false }) + " \u2013 " + formatDuration(bAll.x1, { showSeconds: false });
        var rows = [];
        if (splitMF) {
          var bm = findBin(maleBins, secVal);
          var bf = findBin(femaleBins, secVal);
          var mc = bm ? bm.length : 0;
          var fc = bf ? bf.length : 0;
          rows.push(tooltipRow("Male", formatInt(mc)));
          rows.push(tooltipRow("Female", formatInt(fc)));
          rows.push(tooltipRow("Total", formatInt(mc + fc)));
        } else {
          rows.push(tooltipRow("Finishers", formatInt(bAll.length)));
          rows.push(tooltipRow("Share", formatPct(100 * bAll.length / filtered.length, 1)));
        }
        showTooltip(
          '<div class="RaceResultsTooltipTitle">' + escapeHtml(rangeLabel) + "</div>" + rows.join(""),
          event
        );
      }).on("pointerleave", function() {
        hoverLine.style("display", "none");
        hideTooltip();
      });
      g.append("g").attr("class", "RaceResultsAxis").attr("transform", "translate(0," + innerH + ")").call(
        d3.axisBottom(x).tickValues(xTickSpec.values).tickFormat(function(s) {
          return formatDuration(s, { showSeconds: false });
        }).tickSizeOuter(0)
      );
      g.append("g").attr("class", "RaceResultsAxis").call(d3.axisLeft(y).ticks(5, "d").tickSizeOuter(0));
      g.append("text").attr("x", innerW / 2).attr("y", innerH + 38).attr("text-anchor", "middle").attr("font-size", "11.5px").attr("fill", "currentColor").attr("opacity", 0.7).text("Elapsed finish time");
      if (splitMF) {
        var lg = g.append("g").attr("transform", "translate(" + (innerW - 130) + ",-14)");
        lg.append("rect").attr("width", 10).attr("height", 10).attr("y", -5).attr("rx", 2).attr("fill", GENDER.Male).attr("fill-opacity", 0.65);
        lg.append("text").attr("x", 14).attr("y", 3.5).attr("font-size", "11px").text("Male");
        lg.append("rect").attr("x", 56).attr("width", 10).attr("height", 10).attr("y", -5).attr("rx", 2).attr("fill", GENDER.Female).attr("fill-opacity", 0.65);
        lg.append("text").attr("x", 70).attr("y", 3.5).attr("font-size", "11px").text("Female");
      }
      if (noteEl) {
        var notes = [];
        if (!splitMF && filtered.length < 10) notes.push("KDE hidden for n < 10.");
        if (hasBrush) {
          notes.push(
            "Brush: " + formatDuration(st.timeBrush[0]) + " \u2013 " + formatDuration(st.timeBrush[1]) + " (" + formatInt(brushed.length) + " of " + formatInt(filtered.length) + ")."
          );
        }
        noteEl.textContent = notes.join(" ");
      }
    };
    RaceResultsViz.prototype.renderAgeCat = function(filtered) {
      var self = this;
      var host = this.root.querySelector('[data-rr="agecat"]');
      var noteEl = this.root.querySelector('[data-rr="agecat-note"]');
      var st = this.state;
      var race = this.race;
      if (!host) return;
      if (filtered.length === 0) {
        renderEmptyState(host, "No finishers match the current filters.");
        if (noteEl) noteEl.textContent = "";
        return;
      }
      var grouped = d3.group(filtered, function(d) {
        return d.cat || "Unknown";
      });
      var presentKeys = [];
      var seen = /* @__PURE__ */ Object.create(null);
      var c;
      for (c = 0; c < CANONICAL_CATS.length; c++) {
        if (grouped.has(CANONICAL_CATS[c])) {
          presentKeys.push(CANONICAL_CATS[c]);
          seen[CANONICAL_CATS[c]] = true;
        }
      }
      grouped.forEach(function(_vals, k) {
        if (!seen[k]) presentKeys.push(k);
      });
      var catRows = presentKeys.map(function(cat) {
        var items = grouped.get(cat) || [];
        var vals = items.map(function(d) {
          return d.sec;
        }).sort(d3.ascending);
        var cls = cat.charAt(0) === "F" ? "Female" : cat.charAt(0) === "M" ? "Male" : items[0] ? items[0].cls : "Male";
        return { cat, cls, items, stats: computeBoxStats(vals) };
      });
      if (st.ageCatSort === "median") {
        catRows.sort(function(a, b) {
          return d3.ascending(a.stats ? a.stats.median : Infinity, b.stats ? b.stats.median : Infinity);
        });
      }
      var width = getContainerWidth(host, 900);
      var height = Math.max(260, catRows.length * 32 + 68);
      var margin = { top: 20, right: 28, bottom: 48, left: 100 };
      var innerW = Math.max(180, width - margin.left - margin.right);
      var innerH = Math.max(140, height - margin.top - margin.bottom);
      var rawDomain = this.getSharedTimeDomain(filtered);
      var xTickSpec = durationTicks(rawDomain[0], rawDomain[1], Math.max(3, Math.min(10, Math.floor(innerW / 80))));
      var x = d3.scaleLinear().domain(xTickSpec.domain).range([0, innerW]);
      var y = d3.scaleBand().domain(
        catRows.map(function(d) {
          return d.cat;
        })
      ).range([0, innerH]).padding(0.24);
      var svg = createAccessibleSvg(host, {
        id: "svg-rr-agecat",
        width,
        height,
        title: race.name + " age category finish times",
        desc: "Box plot and jittered strip chart of finish times by age category."
      });
      if (!svg) return;
      var g = svg.append("g").attr("transform", "translate(" + margin.left + "," + margin.top + ")");
      g.append("g").attr("class", "RaceResultsGrid").attr("aria-hidden", "true").call(d3.axisBottom(x).tickValues(xTickSpec.values).tickSize(innerH).tickFormat(""));
      var bw = y.bandwidth();
      var hasBrush = Array.isArray(st.timeBrush) && st.timeBrush.length === 2;
      var hasSparse = false;
      var points = [];
      var rowByCat = /* @__PURE__ */ Object.create(null);
      catRows.forEach(function(row) {
        rowByCat[row.cat] = row;
      });
      var boxG = g.append("g");
      catRows.forEach(function(row, idx) {
        var stats = row.stats;
        if (!stats) return;
        var col = GENDER[row.cls] || GENDER.Male;
        var yTop = y(row.cat);
        var cy = yTop + bw / 2;
        if (idx % 2 === 0) {
          boxG.append("rect").attr("x", 0).attr("y", yTop - 2).attr("width", innerW).attr("height", bw + 4).attr("fill", "currentColor").attr("opacity", 0.04);
        }
        if (stats.n >= 5) {
          boxG.append("line").attr("x1", x(stats.whiskerLow)).attr("x2", x(stats.whiskerHigh)).attr("y1", cy).attr("y2", cy).attr("stroke", col).attr("stroke-width", 1.3).attr("stroke-opacity", 0.7);
          boxG.append("rect").attr("x", x(stats.q1)).attr("y", yTop + bw * 0.14).attr("width", Math.max(1.5, x(stats.q3) - x(stats.q1))).attr("height", bw * 0.72).attr("rx", 2).attr("fill", col).attr("fill-opacity", 0.18).attr("stroke", col).attr("stroke-width", 1.2);
          boxG.append("line").attr("x1", x(stats.median)).attr("x2", x(stats.median)).attr("y1", yTop + bw * 0.14).attr("y2", yTop + bw * 0.86).attr("stroke", col).attr("stroke-width", 2.4);
        } else {
          hasSparse = true;
          boxG.append("line").attr("x1", x(stats.median)).attr("x2", x(stats.median)).attr("y1", yTop + bw * 0.18).attr("y2", yTop + bw * 0.82).attr("stroke", col).attr("stroke-width", 2).attr("stroke-dasharray", "2,1");
        }
        for (var k = 0; k < row.items.length; k++) {
          var r = row.items[k];
          points.push({
            r,
            color: col,
            cx: x(r.sec),
            cy: cy + jitterForKey(r.id, bw * 0.28),
            inBrush: !hasBrush || r.sec >= st.timeBrush[0] && r.sec <= st.timeBrush[1],
            isHi: st.highlightedId === r.id
          });
        }
      });
      var dots = g.append("g").selectAll("circle").data(points, function(p) {
        return p.r.id;
      }).join("circle").attr("cx", function(p) {
        return p.cx;
      }).attr("cy", function(p) {
        return p.cy;
      }).attr("r", function(p) {
        return p.isHi ? 5.8 : 2.6;
      }).attr("fill", function(p) {
        return p.color;
      }).attr("fill-opacity", function(p) {
        return p.isHi ? 1 : p.inBrush ? 0.65 : 0.16;
      }).attr("stroke", function(p) {
        return p.isHi ? "#fff" : "none";
      }).attr("stroke-width", function(p) {
        return p.isHi ? 2 : 0;
      });
      dots.filter(function(p) {
        return p.isHi;
      }).raise();
      var hoverRing = g.append("circle").attr("r", 6.5).attr("fill", "none").attr("stroke", "currentColor").attr("stroke-width", 1.8).attr("pointer-events", "none").style("display", "none");
      if (points.length > 0 && d3.Delaunay) {
        var delaunay = d3.Delaunay.from(
          points,
          function(p) {
            return p.cx;
          },
          function(p) {
            return p.cy;
          }
        );
        var maxDistSq = 400;
        g.append("rect").attr("width", innerW).attr("height", innerH).attr("fill", "transparent").style("cursor", "crosshair").on("pointermove", function(event) {
          var pt = d3.pointer(event, g.node());
          var idx = delaunay.find(pt[0], pt[1]);
          var found = points[idx];
          if (!found) {
            hoverRing.style("display", "none");
            hideTooltip();
            return;
          }
          var dx = found.cx - pt[0];
          var dy = found.cy - pt[1];
          if (dx * dx + dy * dy > maxDistSq) {
            hoverRing.style("display", "none");
            hideTooltip();
            return;
          }
          hoverRing.attr("cx", found.cx).attr("cy", found.cy).style("display", null);
          var r = found.r;
          showTooltip(
            '<div class="RaceResultsTooltipTitle">' + escapeHtml(r.name) + "</div>" + tooltipRow("Position", String(r.pos)) + tooltipRow("Time", formatDuration(r.sec)) + tooltipRow("Category", r.cat + " (" + r.cls + ")") + tooltipRow("Club", clubLabel(r.club)),
            event
          );
        }).on("pointerleave", function() {
          hoverRing.style("display", "none");
          hideTooltip();
        }).on("click", function(event) {
          var pt = d3.pointer(event, g.node());
          var idx = delaunay.find(pt[0], pt[1]);
          var found = points[idx];
          if (!found) return;
          var dx = found.cx - pt[0];
          var dy = found.cy - pt[1];
          if (dx * dx + dy * dy <= maxDistSq) self.toggleHighlight(found.r.id, true);
        });
      }
      g.append("g").attr("class", "RaceResultsAxis").attr("transform", "translate(0," + innerH + ")").call(
        d3.axisBottom(x).tickValues(xTickSpec.values).tickFormat(function(s) {
          return formatDuration(s, { showSeconds: false });
        }).tickSizeOuter(0)
      );
      var yAxisG = g.append("g").attr("class", "RaceResultsAxis").call(
        d3.axisLeft(y).tickFormat(function(cat) {
          var row = rowByCat[cat];
          var n = row ? row.items.length : 0;
          return cat + " (n=" + n + ")" + (n < 5 ? "*" : "");
        }).tickSizeOuter(0)
      );
      yAxisG.selectAll(".tick text").on("pointerenter", function(event, cat) {
        var row = rowByCat[cat];
        if (!row || !row.stats) return;
        var s = row.stats;
        showTooltip(
          '<div class="RaceResultsTooltipTitle">' + escapeHtml(cat) + " (n=" + s.n + ")</div>" + tooltipRow("Fastest", formatDuration(s.min)) + tooltipRow("Median", formatDuration(s.median)) + tooltipRow("Slowest", formatDuration(s.max)),
          event
        );
      }).on("pointermove", moveTooltip).on("pointerleave", hideTooltip);
      g.append("text").attr("x", innerW / 2).attr("y", innerH + 38).attr("text-anchor", "middle").attr("font-size", "11.5px").attr("fill", "currentColor").attr("opacity", 0.7).text("Elapsed finish time");
      if (noteEl) {
        noteEl.textContent = hasSparse ? "* Box-and-whiskers hidden for categories with n < 5 (dots and median tick shown)." : "";
      }
    };
    RaceResultsViz.prototype.compareRows = function(a, b, col, dir) {
      var mult = dir === "desc" ? -1 : 1;
      var cmp = 0;
      if (col === "pos" || col === "sec" || col === "behind_sec") {
        cmp = (a[col] || 0) - (b[col] || 0);
      } else if (col === "club") {
        cmp = clubLabel(a.club).localeCompare(clubLabel(b.club));
      } else if (col === "cat") {
        cmp = catRank(a.cat) - catRank(b.cat) || String(a.cat).localeCompare(String(b.cat));
      } else {
        cmp = String(a[col] || "").localeCompare(String(b[col] || ""));
      }
      if (cmp !== 0) return cmp * mult;
      return a.pos - b.pos || a.name.localeCompare(b.name);
    };
    RaceResultsViz.prototype.renderResultsTable = function(brushed) {
      var self = this;
      var host = this.root.querySelector('[data-rr="table"]');
      var st = this.state;
      if (!host) return;
      if (brushed.length === 0) {
        var hasBrush = Array.isArray(st.timeBrush) && st.timeBrush.length === 2;
        renderEmptyState(host, "No finishers match the active filters" + (hasBrush ? " and time brush." : "."));
        this.pendingScrollId = null;
        return;
      }
      var sortCol = st.sortCol || "pos";
      var sortDir = st.sortDir === "desc" ? "desc" : "asc";
      var sorted = brushed.slice().sort(function(a, b) {
        return self.compareRows(a, b, sortCol, sortDir);
      });
      var sel = d3.select(host);
      sel.selectAll("*").remove();
      var table = sel.append("table").attr("class", "RaceResultsTable");
      var theadRow = table.append("thead").append("tr");
      theadRow.selectAll("th").data(TABLE_COLS, function(c) {
        return c.key;
      }).join("th").attr("scope", "col").attr("tabindex", "0").attr("class", function(c) {
        return "sortable" + (c.num ? " num" : "");
      }).attr("aria-sort", function(c) {
        if (c.key !== sortCol) return "none";
        return sortDir === "asc" ? "ascending" : "descending";
      }).html(function(c) {
        var arrow = c.key === sortCol ? sortDir === "asc" ? " \u25B2" : " \u25BC" : "";
        return escapeHtml(c.label) + '<span class="RaceResultsSortMark">' + arrow + "</span>";
      }).on("click", function(_event, c) {
        var nextDir = c.key === sortCol && sortDir === "asc" ? "desc" : "asc";
        self.setState({ sortCol: c.key, sortDir: nextDir });
      }).on("keydown", function(event, c) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          var nextDir = c.key === sortCol && sortDir === "asc" ? "desc" : "asc";
          self.setState({ sortCol: c.key, sortDir: nextDir });
        }
      });
      var tbody = table.append("tbody");
      var hiId = st.highlightedId;
      var tr = tbody.selectAll("tr").data(sorted, function(d) {
        return d.id;
      }).join("tr").attr("data-id", function(d) {
        return d.id;
      }).attr("tabindex", "0").attr("class", function(d) {
        return "is-clickable" + (d.id === hiId ? " is-highlighted" : "");
      }).on("click", function(_event, d) {
        self.toggleHighlight(d.id, false);
      }).on("keydown", function(event, d) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          self.toggleHighlight(d.id, false);
        }
      });
      tr.html(function(d) {
        var behindStr = d.pos === 1 || d.behind_sec === 0 ? "\u2014" : formatDuration(d.behind_sec, { signed: true, alwaysHours: true });
        var clubStr = clubLabel(d.club);
        var clubStyle = isUnattached(d.club) ? ' class="is-unattached"' : "";
        return '<td class="num">' + escapeHtml(String(d.pos)) + "</td><td>" + escapeHtml(d.name) + "</td><td" + clubStyle + ">" + escapeHtml(clubStr) + "</td><td>" + escapeHtml(d.cat) + '</td><td class="num">' + escapeHtml(d.time || formatDuration(d.sec, { alwaysHours: true })) + '</td><td class="num">' + escapeHtml(behindStr) + "</td>";
      });
      if (this.pendingScrollId) {
        var target = tr.filter(function(d) {
          return d.id === self.pendingScrollId;
        }).node();
        this.pendingScrollId = null;
        if (target && typeof target.scrollIntoView === "function") {
          target.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
        }
      }
    };
    RaceResultsViz.prototype.renderDnfTable = function() {
      var summaryEl = this.root.querySelector('[data-rr="dnf-summary"]');
      var host = this.root.querySelector('[data-rr="dnf-table"]');
      var detailsEl = this.root.querySelector('[data-rr="dnf-details"]');
      var dnfs = this.race.dnfs || [];
      if (summaryEl) summaryEl.textContent = "Non-finishers (DNF) \u2014 " + formatInt(dnfs.length);
      if (detailsEl) {
        detailsEl.hidden = dnfs.length === 0;
        if (dnfs.length === 0) detailsEl.open = false;
      }
      if (!host) return;
      if (dnfs.length === 0) {
        host.innerHTML = "";
        return;
      }
      var sel = d3.select(host);
      sel.selectAll("*").remove();
      var table = sel.append("table").attr("class", "RaceResultsTable");
      table.append("thead").append("tr").selectAll("th").data(["Name", "Club", "Cat", "Class", "Status"]).join("th").attr("scope", "col").text(function(d) {
        return d;
      });
      table.append("tbody").selectAll("tr").data(dnfs, function(d) {
        return d.id;
      }).join("tr").html(function(d) {
        var clubStr = clubLabel(d.club);
        var clubStyle = isUnattached(d.club) ? ' class="is-unattached"' : "";
        return "<td>" + escapeHtml(d.name) + "</td><td" + clubStyle + ">" + escapeHtml(clubStr) + "</td><td>" + escapeHtml(d.cat) + "</td><td>" + escapeHtml(d.cls) + '</td><td><span class="RaceResultsBadge">DNF</span></td>';
      });
    };
    RaceResultsViz.prototype.bindControls = function() {
      if (this._bound) return;
      this._bound = true;
      var self = this;
      var root = this.root;
      function onGender(btn) {
        var gender = btn.getAttribute("data-gender") || "All";
        root.querySelectorAll('[data-rr="gender"] .seg-btn').forEach(function(b) {
          var active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-pressed", active ? "true" : "false");
        });
        self.setState({ gender, timeBrush: null });
      }
      root.querySelectorAll('[data-rr="gender"] .seg-btn').forEach(function(btn) {
        btn.addEventListener("click", function() {
          onGender(btn);
        });
      });
      var catSel = root.querySelector('[data-rr="cat"]');
      if (catSel) {
        catSel.addEventListener("change", function() {
          self.setState({ cat: catSel.value, timeBrush: null });
        });
      }
      var clubInput = root.querySelector('[data-rr="club"]');
      if (clubInput) {
        clubInput.addEventListener(
          "input",
          debounce(function() {
            self.setState({ club: clubInput.value, timeBrush: null });
          }, 180)
        );
      }
      var runnerInput = root.querySelector('[data-rr="runner"]');
      if (runnerInput) {
        runnerInput.addEventListener(
          "input",
          debounce(function() {
            self.setState({ runner: runnerInput.value, timeBrush: null });
          }, 180)
        );
      }
      var histSplit = root.querySelector('[data-rr="hist-split"]');
      if (histSplit) {
        histSplit.addEventListener("change", function() {
          self.setState({ histSplit: histSplit.checked });
        });
      }
      var histZoom = root.querySelector('[data-rr="hist-zoom"]');
      if (histZoom) {
        histZoom.addEventListener("change", function() {
          self.setState({ histZoom: histZoom.checked });
        });
      }
      var ageSort = root.querySelector('[data-rr="agecat-sort"]');
      if (ageSort) {
        ageSort.addEventListener("change", function() {
          self.setState({ ageCatSort: ageSort.value });
        });
      }
      var brushClear = root.querySelector('[data-rr="brush-clear"]');
      if (brushClear) {
        brushClear.addEventListener("click", function() {
          self.setState({ timeBrush: null });
        });
      }
      var resetBtn = root.querySelector('[data-rr="reset"]');
      if (resetBtn) {
        resetBtn.addEventListener("click", function() {
          self.state = defaultState();
          if (catSel) catSel.value = "All";
          if (clubInput) clubInput.value = "";
          if (runnerInput) runnerInput.value = "";
          if (histSplit) histSplit.checked = false;
          if (histZoom) histZoom.checked = false;
          if (ageSort) ageSort.value = "canonical";
          root.querySelectorAll('[data-rr="gender"] .seg-btn').forEach(function(b) {
            var active = (b.getAttribute("data-gender") || "") === "All";
            b.classList.toggle("is-active", active);
            b.setAttribute("aria-pressed", active ? "true" : "false");
          });
          self.render();
        });
      }
      window.addEventListener(
        "resize",
        debounce(function() {
          if (self.race) self.render();
        }, 200)
      );
    };
    RaceResultsViz.prototype.render = function() {
      if (!this.race) return;
      this.populateControls();
      this.updateCourseNote();
      var filtered = this.filterFinishers(false);
      var brushed = this.filterFinishers(true);
      this.renderStatsStrip(filtered, brushed);
      this.renderHistogram(filtered, brushed);
      this.renderAgeCat(filtered);
      this.renderResultsTable(brushed);
      this.renderDnfTable();
    };
    RaceResultsViz.prototype.load = function(url, pageMeta) {
      var self = this;
      return fetch(url).then(function(response) {
        if (!response.ok) throw new Error("results missing");
        return response.json();
      }).then(function(raw) {
        self.race = normalizeRace(raw, pageMeta || {});
        self.bindControls();
        self.render();
        self.root.hidden = false;
        self.root.classList.add("is-ready");
      }).catch(function() {
        self.root.hidden = true;
      });
    };
    function parseNum(attr) {
      if (attr == null || attr === "") return null;
      var n = parseFloat(attr);
      return isFinite(n) ? n : null;
    }
    function boot() {
      if (!window.d3) return;
      var roots = document.querySelectorAll("[data-race-results]");
      Array.prototype.forEach.call(roots, function(root) {
        var url = root.getAttribute("data-results");
        if (!url) {
          root.hidden = true;
          return;
        }
        var viz = new RaceResultsViz(root);
        viz.load(url, {
          title: root.getAttribute("data-title") || "",
          distanceKm: parseNum(root.getAttribute("data-distance")),
          ascentM: parseNum(root.getAttribute("data-ascent"))
        });
      });
    }
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", boot);
    } else {
      boot();
    }
  })();
})();
