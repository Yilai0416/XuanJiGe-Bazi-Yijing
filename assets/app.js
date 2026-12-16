/* 玄机阁 · 排盘与解读引擎（纯本地计算，无外部依赖） */
(function () {
  'use strict';

  var X = window.XJ;
  var Solar = window.Solar;
  var Lunar = window.Lunar;
  var LunarYear = window.LunarYear;
  var HEXS = window.HEXAGRAMS;
  var HEX_BY_BITS = window.HEX_BY_BITS;
  var NOW_YEAR = new Date().getFullYear();

  var STEM_W = [1.0, 1.2, 1.0, 1.0];
  var BRANCH_W = [0.9, 1.8, 1.1, 1.0];
  var HIDE_W = { 1: [1], 2: [0.7, 0.3], 3: [0.6, 0.3, 0.1] };
  var PILLAR_KEYS = ['Year', 'Month', 'Day', 'Time'];
  var PILLAR_NAMES = ['年柱', '月柱', '日柱', '时柱'];
  var SHISHEN_ORDER = ['比肩', '劫财', '食神', '伤官', '偏财', '正财', '七杀', '正官', '偏印', '正印'];
  var SHENSHA_ORDER = ['天乙贵人', '太极贵人', '文昌贵人', '禄神', '金舆', '将星', '桃花', '驿马', '华盖', '羊刃', '魁罡'];
  var ELEMENT_NUMBERS = { 木: '3、8', 火: '2、7', 土: '5、10', 金: '4、9', 水: '1、6' };
  var TRIGRAM_BITS = {};
  Object.keys(X.TRIGRAMS).forEach(function (bits) { TRIGRAM_BITS[X.TRIGRAMS[bits].name] = bits; });

  var state = { gender: 1, cal: 'solar', method: 'time' };
  var lunarYearCache = {};
  var toastTimer = null;
  var modalLastFocus = null;

  /* ---------------- 基础工具 ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function pct(r) { return (r * 100).toFixed(1) + '%'; }
  function wxCls(el) {
    return { 木: 'wx-mu', 火: 'wx-huo', 土: 'wx-tu', 金: 'wx-jin', 水: 'wx-shui' }[el] || '';
  }
  function gzHTML(gz) {
    return '<span class="' + wxCls(X.GAN_WX[gz.charAt(0)]) + '">' + esc(gz.charAt(0)) + '</span>' +
      '<span class="' + wxCls(X.ZHI_WX[gz.charAt(1)]) + '">' + esc(gz.charAt(1)) + '</span>';
  }
  function toast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2200);
  }
  function showError(msg) {
    var el = $('#form-error');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
  }
  function clearError() {
    var el = $('#form-error');
    if (!el) return;
    el.textContent = '';
    el.classList.remove('show');
  }
  function formatSolar(solar) {
    return solar.getYear() + '年' + solar.getMonth() + '月' + solar.getDay() + '日 ' +
      pad2(solar.getHour()) + ':' + pad2(solar.getMinute());
  }
  function shichenIndexOfHour(h) { return Math.floor(((h + 1) % 24) / 2); }
  function shichenNameOfHour(h) { return X.SHICHEN_NAMES[shichenIndexOfHour(h)]; }
  function shichenRange(index) {
    var start = (2 * index + 23) % 24;
    return pad2(start) + ':00–' + pad2((start + 1) % 24) + ':59';
  }

  /* ---------------- 五行生克与十神 ---------------- */
  function shengWo(el) {
    for (var k in X.WX_SHENG) { if (X.WX_SHENG[k] === el) return k; }
    return '';
  }
  function keWo(el) {
    for (var k in X.WX_KE) { if (X.WX_KE[k] === el) return k; }
    return '';
  }
  function woSheng(el) { return X.WX_SHENG[el]; }
  function woKe(el) { return X.WX_KE[el]; }

  function shishenOf(dayGan, otherGan) {
    var a = X.GAN_WX[dayGan];
    var b = X.GAN_WX[otherGan];
    var same = X.GAN_YY[dayGan] === X.GAN_YY[otherGan];
    if (a === b) return same ? '比肩' : '劫财';
    if (X.WX_SHENG[a] === b) return same ? '食神' : '伤官';
    if (X.WX_KE[a] === b) return same ? '偏财' : '正财';
    if (X.WX_KE[b] === a) return same ? '七杀' : '正官';
    if (X.WX_SHENG[b] === a) return same ? '偏印' : '正印';
    return '';
  }

  function zhiRelations(a, b) {
    var res = [];
    if (a === b) {
      if (X.SELF_XING.indexOf(a) >= 0) res.push(a + b + '自刑');
      return res;
    }
    if (X.LIU_HE[a] === b) res.push(a + b + '六合');
    var ai = X.ZHI.indexOf(a);
    var bi = X.ZHI.indexOf(b);
    if (Math.abs(ai - bi) === 6) res.push(a + b + '相冲');
    for (var i = 0; i < X.XING_SETS.length; i++) {
      var set = X.XING_SETS[i];
      if (set.indexOf(a) >= 0 && set.indexOf(b) >= 0) { res.push(a + b + '相刑'); break; }
    }
    if (X.LIU_HAI[a] === b) res.push(a + b + '相害');
    if (X.LIU_PO[a] === b) res.push(a + b + '相破');
    return res;
  }

  function shenshaOfPillar(dayGan, yearZhi, dayZhi, p, isDay) {
    var out = [];
    function add(n) { if (out.indexOf(n) < 0) out.push(n); }
    ['天乙贵人', '太极贵人', '文昌贵人', '禄神', '金舆'].forEach(function (name) {
      var rule = X.SHENSHA_RULES[name];
      if (!rule) return;
      var v = rule[dayGan];
      if (!v) return;
      if (Array.isArray(v) ? v.indexOf(p.zhi) >= 0 : v === p.zhi) add(name);
    });
    if (X.SHENSHA_RULES.羊刃[dayGan] === p.zhi) add('羊刃');
    [yearZhi, dayZhi].forEach(function (key) {
      ['桃花', '驿马', '华盖', '将星'].forEach(function (name) {
        var rule = X.SHENSHA_RULES[name];
        if (!rule) return;
        for (var k in rule) {
          if (k.indexOf(key) >= 0) {
            if (rule[k] === p.zhi) add(name);
            break;
          }
        }
      });
    });
    if (isDay && X.KUI_GANG.indexOf(p.gan + p.zhi) >= 0) add('魁罡');
    out.sort(function (a, b) { return SHENSHA_ORDER.indexOf(a) - SHENSHA_ORDER.indexOf(b); });
    return out;
  }

  /* ---------------- 八字计算 ---------------- */
  function elementScores(pillars, dayGan) {
    var scores = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
    var total = 0;
    pillars.forEach(function (p, i) {
      var e = X.GAN_WX[p.gan];
      scores[e] += STEM_W[i];
      total += STEM_W[i];
      var w = HIDE_W[p.hide.length] || [1];
      p.hide.forEach(function (h, j) {
        var he = X.GAN_WX[h];
        var wt = BRANCH_W[i] * w[j];
        scores[he] += wt;
        total += wt;
      });
    });
    var sScores = { 木: scores.木, 火: scores.火, 土: scores.土, 金: scores.金, 水: scores.水 };
    sScores[X.GAN_WX[dayGan]] -= STEM_W[2];
    return { scores: scores, total: total, sScores: sScores, stotal: total - STEM_W[2] };
  }

  function strengthOf(dayGan, pillars, elData) {
    var dayWX = X.GAN_WX[dayGan];
    var yin = shengWo(dayWX);
    var support = elData.sScores[dayWX] + elData.sScores[yin];
    var ratio = support / elData.stotal;
    var label = ratio >= 0.55 ? '身强' : ratio < 0.45 ? '身弱' : '中和';
    var monthMainEl = pillars[1].hide.length ? X.GAN_WX[pillars[1].hide[0]] : X.ZHI_WX[pillars[1].zhi];
    var deling = monthMainEl === dayWX || monthMainEl === yin;
    var roots = 0;
    pillars.forEach(function (p) {
      for (var i = 0; i < p.hide.length; i++) {
        if (X.GAN_WX[p.hide[i]] === dayWX) { roots++; return; }
      }
    });
    var deDi = false;
    for (var j = 0; j < pillars[2].hide.length; j++) {
      if (X.GAN_WX[pillars[2].hide[j]] === dayWX) { deDi = true; break; }
    }
    return { dayWX: dayWX, yin: yin, support: support, ratio: ratio, label: label, deling: deling, roots: roots, deDi: deDi };
  }

  function favorableOf(st, scores, total) {
    var dayWX = st.dayWX;
    var yin = st.yin;
    var bi = dayWX;
    var guan = keWo(dayWX);
    var cai = woKe(dayWX);
    var shi = woSheng(dayWX);
    var yong, xi, ji, reason;
    function has(el) { return scores[el] / total >= 0.08; }

    if (st.label === '身强') {
      var cands = [guan, cai, shi];
      yong = cands.filter(has)[0];
      if (!yong) yong = cands.slice().sort(function (a, b) { return scores[b] - scores[a]; })[0];
      xi = cands.filter(function (el) { return el !== yong; })
        .sort(function (a, b) { return scores[b] - scores[a]; })[0];
      ji = scores[yin] >= scores[bi] ? yin : bi;
      reason = '日主' + dayWX + '气偏强，生扶占 ' + pct(st.ratio) + '。宜取克泄耗为用：「' +
        yong + '」为用神，「' + xi + '」为喜神，忌「' + ji + '」再来生扶。';
    } else if (st.label === '身弱') {
      var cands2 = [yin, bi];
      yong = cands2.filter(has)[0];
      if (!yong) yong = scores[yin] >= scores[bi] ? yin : bi;
      xi = yong === yin ? bi : yin;
      var drain = [guan, cai, shi].sort(function (a, b) { return scores[b] - scores[a]; });
      ji = drain[0];
      reason = '日主' + dayWX + '气偏弱，生扶仅占 ' + pct(st.ratio) + '。宜取生扶为用：「' +
        yong + '」为用神，「' + xi + '」为喜神，忌「' + ji + '」克泄太过。';
    } else {
      var weakest = X.WX_ORDER.slice().sort(function (a, b) { return scores[a] - scores[b]; })[0];
      var strongest = X.WX_ORDER.slice().sort(function (a, b) { return scores[b] - scores[a]; })[0];
      yong = weakest;
      xi = shengWo(yong);
      ji = strongest;
      if (ji === xi || ji === yong) {
        ji = X.WX_ORDER.filter(function (el) { return el !== yong && el !== xi; })
          .sort(function (a, b) { return scores[b] - scores[a]; })[0];
      }
      reason = '五行相对均衡，生扶占 ' + pct(st.ratio) + '。以偏弱的「' + yong +
        '」补缺为用，「' + xi + '」为喜，忌过旺之「' + ji + '」。';
    }
    return { yong: yong, xi: xi, ji: ji, reason: reason };
  }

  function shishenPowerOf(dayGan, pillars) {
    var power = {};
    var group = {};
    SHISHEN_ORDER.forEach(function (n) { power[n] = 0; });
    Object.keys(X.SHISHEN_GROUP).forEach(function (n) { group[X.SHISHEN_GROUP[n]] = 0; });
    pillars.forEach(function (p, i) {
      if (i !== 2) {
        var ss = shishenOf(dayGan, p.gan);
        power[ss] += STEM_W[i];
        group[X.SHISHEN_GROUP[ss]] += STEM_W[i];
      }
      var w = HIDE_W[p.hide.length] || [1];
      p.hide.forEach(function (h, j) {
        var ss2 = shishenOf(dayGan, h);
        var wt = BRANCH_W[i] * w[j];
        power[ss2] += wt;
        group[X.SHISHEN_GROUP[ss2]] += wt;
      });
    });
    var topSS = SHISHEN_ORDER.slice().sort(function (a, b) { return power[b] - power[a]; });
    var topGroups = Object.keys(group).sort(function (a, b) { return group[b] - group[a]; });
    return { power: power, groupPower: group, topSS: topSS, topGroups: topGroups };
  }

  function dayOfYear(y, m, d) {
    return Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 864e5);
  }
  function equationOfTime(n) {
    var b = 2 * Math.PI * (n - 81) / 364;
    return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  }

  function computeChart(input) {
    var baseSolar;
    if (input.cal === 'lunar') {
      baseSolar = Lunar.fromYmdHms(input.year, input.month, input.day, input.hour, input.minute, 0).getSolar();
    } else {
      baseSolar = Solar.fromYmdHms(input.year, input.month, input.day, input.hour, input.minute, 0);
    }

    var tst = null;
    var finalSolar = baseSolar;
    if (input.lon != null) {
      var by = baseSolar.getYear(), bm = baseSolar.getMonth(), bd = baseSolar.getDay();
      var bh = baseSolar.getHour(), bmi = baseSolar.getMinute();
      var n = dayOfYear(by, bm, bd);
      var delta = (input.lon - 120) * 4 + equationOfTime(n);
      var utc = Date.UTC(by, bm - 1, bd, bh, bmi, 0) + Math.round(delta * 60000);
      var shifted = new Date(utc);
      finalSolar = Solar.fromYmdHms(
        shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate(),
        shifted.getUTCHours(), shifted.getUTCMinutes(), 0
      );
      tst = { delta: delta, solar: finalSolar };
    }

    var lunar = finalSolar.getLunar();
    var ec = lunar.getEightChar();
    ec.setSect(input.sect);

    var pillars = PILLAR_KEYS.map(function (key) {
      return {
        gan: ec['get' + key + 'Gan'](),
        zhi: ec['get' + key + 'Zhi'](),
        hide: ec['get' + key + 'HideGan'](),
        ssGan: ec['get' + key + 'ShiShenGan'](),
        ssZhi: ec['get' + key + 'ShiShenZhi'](),
        nayin: ec['get' + key + 'NaYin'](),
        dishi: ec['get' + key + 'DiShi'](),
        xunkong: ec['get' + key + 'XunKong'](),
        shensha: []
      };
    });

    var dayGan = pillars[2].gan;
    var dayZhi = pillars[2].zhi;
    var yearZhi = pillars[0].zhi;
    pillars.forEach(function (p, i) {
      p.shensha = shenshaOfPillar(dayGan, yearZhi, dayZhi, p, i === 2);
    });

    var elData = elementScores(pillars, dayGan);
    var st = strengthOf(dayGan, pillars, elData);
    var fav = favorableOf(st, elData.scores, elData.total);
    var ssData = shishenPowerOf(dayGan, pillars);

    var yun = ec.getYun(input.gender);
    var startSolar = yun.getStartSolar();
    var startYun = {
      year: yun.getStartYear(),
      month: yun.getStartMonth(),
      day: yun.getStartDay(),
      ymd: startSolar.getYear() + '年' + startSolar.getMonth() + '月' + startSolar.getDay() + '日',
      forward: yun.isForward()
    };

    var daYun = [];
    var raw = yun.getDaYun(9);
    for (var i = 1; i < raw.length; i++) {
      var dz = raw[i];
      var gz = dz.getGanZhi();
      if (!gz) continue;
      daYun.push({
        gz: gz,
        gan: gz.charAt(0),
        zhi: gz.charAt(1),
        startAge: dz.getStartAge(),
        endAge: dz.getEndAge(),
        startYear: dz.getStartYear(),
        endYear: dz.getEndYear(),
        current: NOW_YEAR >= dz.getStartYear() && NOW_YEAR <= dz.getEndYear()
      });
    }
    var currentDayun = null;
    daYun.forEach(function (d) { if (d.current) currentDayun = d; });

    var relations = [];
    for (var a = 0; a < 4; a++) {
      for (var b = a + 1; b < 4; b++) {
        zhiRelations(pillars[a].zhi, pillars[b].zhi).forEach(function (r) {
          if (relations.indexOf(r) < 0) relations.push(r);
        });
      }
    }

    var shenshaUnion = [];
    pillars.forEach(function (p) {
      p.shensha.forEach(function (n) { if (shenshaUnion.indexOf(n) < 0) shenshaUnion.push(n); });
    });
    shenshaUnion.sort(function (a, b) { return SHENSHA_ORDER.indexOf(a) - SHENSHA_ORDER.indexOf(b); });

    var chart = {
      input: input,
      baseSolar: baseSolar,
      solar: finalSolar,
      lunar: lunar,
      ec: ec,
      pillars: pillars,
      dayGan: dayGan,
      dayZhi: dayZhi,
      yearZhi: yearZhi,
      elData: elData,
      st: st,
      fav: fav,
      ssData: ssData,
      yun: yun,
      startYun: startYun,
      daYun: daYun,
      currentDayun: currentDayun,
      relations: relations,
      shenshaUnion: shenshaUnion,
      tst: tst
    };
    chart.liunian = buildLiunian(chart);
    return chart;
  }

  function buildLiunian(chart) {
    var rows = [];
    for (var i = 0; i < 12; i++) {
      var y = NOW_YEAR + i;
      var gz = Solar.fromYmd(y, 6, 1).getLunar().getYearInGanZhiExact();
      var gan = gz.charAt(0);
      var zhi = gz.charAt(1);
      var parts = [];
      var el = X.GAN_WX[gan];
      if (el === chart.fav.yong || el === chart.fav.xi) parts.push('流年干逢喜用，助力明显');
      else if (el === chart.fav.ji) parts.push('流年干为忌，宜稳守');
      if (zhi === chart.yearZhi) parts.push('值太岁，本命年宜静不宜动');
      if (Math.abs(X.ZHI.indexOf(zhi) - X.ZHI.indexOf(chart.yearZhi)) === 6) parts.push('冲太岁，凡事宜缓');
      var rels = zhiRelations(zhi, chart.dayZhi);
      var hasChong = false, hasHe = false;
      rels.forEach(function (r) {
        if (r.indexOf('冲') >= 0) hasChong = true;
        if (r.indexOf('合') >= 0) hasHe = true;
      });
      if (hasChong) parts.push('冲动日支，变动较多');
      else if (hasHe) parts.push('合动日支，人缘与感情有机缘');
      if (!parts.length) parts.push('平和之年，按部就班');
      rows.push({
        year: y,
        gz: gz,
        ss: shishenOf(chart.dayGan, gan),
        note: parts.join('；'),
        current: y === NOW_YEAR
      });
    }
    return rows;
  }

  /* ---------------- 表单 ---------------- */
  function readYear() {
    var v = parseInt($('#birth-year').value, 10);
    return isNaN(v) ? NaN : v;
  }

  function lunarMonthsOf(year) {
    if (lunarYearCache[year]) return lunarYearCache[year];
    var months = LunarYear.fromYear(year).getMonths();
    var list = months.filter(function (m) { return m.getYear() === year; });
    if (!list.length) list = months;
    lunarYearCache[year] = list;
    return list;
  }

  function lunarMonthLabel(mv) {
    return (mv < 0 ? '闰' : '') + X.LUNAR_MONTHS[Math.abs(mv) - 1];
  }

  function selectedLunarMonth() {
    var y = readYear();
    var mv = parseInt($('#birth-month').value, 10);
    if (isNaN(y) || y < 1900 || y > 2100 || isNaN(mv)) return null;
    var months = lunarMonthsOf(y);
    for (var i = 0; i < months.length; i++) {
      if (months[i].getMonth() === mv) return months[i];
    }
    return null;
  }

  function fillHours() {
    var sel = $('#birth-hour');
    var html = '<option value="">时辰</option>';
    for (var h = 0; h < 24; h++) {
      html += '<option value="' + h + '">' + pad2(h) + ' 时 · ' + shichenNameOfHour(h) + '时</option>';
    }
    sel.innerHTML = html;
  }

  function fillMinutes() {
    var sel = $('#birth-minute');
    var html = '<option value="">分</option>';
    for (var m = 0; m < 60; m++) html += '<option value="' + m + '">' + pad2(m) + ' 分</option>';
    sel.innerHTML = html;
  }

  function updateShichenHint() {
    var el = $('#shichen-hint');
    var v = $('#birth-hour').value;
    if (v === '') {
      el.textContent = '请选择出生时辰';
      return;
    }
    var h = parseInt(v, 10);
    var idx = shichenIndexOfHour(h);
    var text = '时辰：' + X.SHICHEN_NAMES[idx] + '时（' + shichenRange(idx) + '）';
    if (h === 23) text += ' · 晚子时，日柱流派见高级选项';
    else if (h === 0) text += ' · 早子时';
    el.textContent = text;
  }

  function fillSolarMonths() {
    var sel = $('#birth-month');
    var monthEl = $('#birth-month');
    monthEl.disabled = false;
    var prev = monthEl.value;
    var html = '<option value="">月</option>';
    for (var m = 1; m <= 12; m++) html += '<option value="' + m + '">' + m + ' 月</option>';
    sel.innerHTML = html;
    if (prev) sel.value = prev;
    fillSolarDays();
  }

  function fillSolarDays() {
    var y = readYear();
    var mo = parseInt($('#birth-month').value, 10);
    var count = 31;
    if (!isNaN(mo)) {
      if (!isNaN(y) && y >= 1900 && y <= 2100) {
        count = new Date(Date.UTC(y, mo, 0)).getUTCDate();
      } else {
        count = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1] || 31;
      }
    }
    var sel = $('#birth-day');
    var prev = parseInt(sel.value, 10);
    var html = '<option value="">日</option>';
    for (var d = 1; d <= count; d++) html += '<option value="' + d + '">' + d + ' 日</option>';
    sel.innerHTML = html;
    if (!isNaN(prev) && prev <= count) sel.value = String(prev);
    if (!isNaN(y) && y >= 1900 && y <= 2100 && !isNaN(mo)) {
      $('#date-hint').textContent = '公历 ' + y + ' 年 ' + mo + ' 月 · 共 ' + count + ' 天';
    } else {
      $('#date-hint').textContent = '请输入 1900–2100 年之间的年份';
    }
  }

  function fillLunarMonths() {
    var y = readYear();
    var monthEl = $('#birth-month');
    var dayEl = $('#birth-day');
    if (isNaN(y) || y < 1900 || y > 2100) {
      monthEl.disabled = true;
      dayEl.disabled = true;
      monthEl.innerHTML = '<option value="">先输年份</option>';
      dayEl.innerHTML = '<option value="">先选月份</option>';
      $('#date-hint').textContent = '请输入 1900–2100 年之间的年份，再选择农历月份';
      return;
    }
    monthEl.disabled = false;
    var prev = monthEl.value;
    var months = lunarMonthsOf(y);
    var html = '<option value="">月</option>';
    months.forEach(function (m) {
      var mv = m.getMonth();
      html += '<option value="' + mv + '">' + lunarMonthLabel(mv) + '</option>';
    });
    monthEl.innerHTML = html;
    var found = false;
    if (prev) {
      months.forEach(function (m) { if (String(m.getMonth()) === prev) found = true; });
      if (found) monthEl.value = prev;
    }
    fillLunarDays();
  }

  function fillLunarDays() {
    var monthEl = $('#birth-month');
    var dayEl = $('#birth-day');
    var m = selectedLunarMonth();
    if (!m) {
      dayEl.disabled = true;
      dayEl.innerHTML = '<option value="">先选月份</option>';
      var y = readYear();
      if (!isNaN(y) && y >= 1900 && y <= 2100) {
        $('#date-hint').textContent = '请选择农历月份后，再选择日期';
      }
      return;
    }
    dayEl.disabled = false;
    var prev = parseInt(dayEl.value, 10);
    var count = m.getDayCount();
    var html = '<option value="">日</option>';
    for (var d = 1; d <= count; d++) html += '<option value="' + d + '">' + X.LUNAR_DAYS[d - 1] + '</option>';
    dayEl.innerHTML = html;
    if (!isNaN(prev) && prev <= count) dayEl.value = String(prev);
    $('#date-hint').textContent = '农历 ' + lunarMonthLabel(m.getMonth()) + ' · 共 ' + count + ' 天';
  }

  function syncCalendarFields() {
    if (state.cal === 'solar') fillSolarDays();
    else fillLunarMonths();
  }

  function initTST() {
    var toggle = $('#tst-toggle');
    var fields = $('#tst-fields');
    toggle.addEventListener('change', function () {
      fields.hidden = !toggle.checked;
    });
    var city = $('#city-select');
    var html = '<option value="">— 选择自动填入 —</option>';
    X.CITIES.forEach(function (c) {
      html += '<option value="' + c.lon + '">' + esc(c.name) + ' · ' + c.lon + '°E</option>';
    });
    city.innerHTML = html;
    city.addEventListener('change', function () {
      if (city.value) $('#birth-lon').value = city.value;
    });
  }

  function readForm() {
    var year = readYear();
    if (isNaN(year) || year < 1900 || year > 2100) {
      showError('请输入 1900–2100 年之间的出生年份。');
      return null;
    }
    var monthRaw = $('#birth-month').value;
    if (!monthRaw) { showError('请选择出生月份。'); return null; }
    var dayRaw = $('#birth-day').value;
    if (!dayRaw) { showError('请选择出生日。'); return null; }
    var hourRaw = $('#birth-hour').value;
    if (hourRaw === '') { showError('请选择出生时辰。'); return null; }
    var minuteRaw = $('#birth-minute').value;
    if (minuteRaw === '') { showError('请选择出生分钟。'); return null; }

    var month = parseInt(monthRaw, 10);
    var day = parseInt(dayRaw, 10);
    var hour = parseInt(hourRaw, 10);
    var minute = parseInt(minuteRaw, 10);

    if (state.cal === 'solar') {
      var days = new Date(Date.UTC(year, month, 0)).getUTCDate();
      if (month < 1 || month > 12 || day < 1 || day > days) {
        showError('公历日期无效，请重新选择。');
        return null;
      }
    } else {
      var lunarMonth = selectedLunarMonth();
      if (!lunarMonth) { showError('农历月份无效，请重新选择。'); return null; }
      if (day < 1 || day > lunarMonth.getDayCount()) {
        showError('农历日期无效，请重新选择。');
        return null;
      }
    }

    var lon = null;
    if ($('#tst-toggle').checked) {
      var lonVal = parseFloat($('#birth-lon').value);
      if (isNaN(lonVal) || lonVal < 73 || lonVal > 135) {
        showError('开启真太阳时后，请填写 73–135 之间的出生地经度。');
        return null;
      }
      lon = lonVal;
    }

    var sectEl = $('input[name="late-zi"]:checked');
    var sect = sectEl && sectEl.value === '2' ? 2 : 1;
    var name = $('#input-name').value.trim().slice(0, 12);

    return {
      name: name,
      gender: state.gender,
      cal: state.cal,
      year: year,
      month: month,
      day: day,
      hour: hour,
      minute: minute,
      lon: lon,
      sect: sect
    };
  }

  /* ---------------- 报告渲染 ---------------- */
  function infoItem(label, valueHTML) {
    return '<div class="info-item"><span>' + label + '</span><strong>' + valueHTML + '</strong></div>';
  }

  function readingCardHTML(card) {
    var html = '<article class="scroll-card reading-card' + (card.wide ? ' wide' : '') + '">';
    html += '<h3>' + esc(card.title) + '</h3>';
    if (card.tags && card.tags.length) {
      html += '<div class="tag-row">' + card.tags.map(function (t) {
        return '<span class="mini-tag">' + esc(t) + '</span>';
      }).join('') + '</div>';
    }
    (card.paras || []).forEach(function (p, i) {
      html += '<p' + (i === 0 ? ' class="lead"' : '') + '>' + p + '</p>';
    });
    if (card.extra) html += card.extra;
    if (card.note) html += '<p class="sub-note">' + esc(card.note) + '</p>';
    html += '</article>';
    return html;
  }

  function buildReadings(chart) {
    var dm = X.DAY_MASTER[chart.dayGan];
    var dayWX = chart.st.dayWX;
    var fav = chart.fav;
    var st = chart.st;
    var cards = [];

    // 性格
    var top2 = chart.ssData.topSS.slice(0, 2);
    var ssText = top2.map(function (ss) {
      return '<strong>' + ss + '</strong>：' + esc(X.SHISHEN_PROFILE[ss].text);
    }).join(' ');
    var strengthText = '命局生扶（比劫与印星）占 ' + pct(st.ratio) + '，判为' + st.label + '。' +
      (st.deling ? '得月令之助，' : '未得月令，') +
      (st.roots > 0 ? '地支' + st.roots + '处通根，' : '地支无根，') +
      (st.label === '身强' ? '主见足、承压力强，行事宜收放有度，多听他人。'
        : st.label === '身弱' ? '根基待固，宜借团队与贵人之力，先稳后进。'
          : '刚柔相济，顺势而为即可。');
    cards.push({
      title: '性格心性',
      tags: [dm.title, st.label].concat(top2.map(function (ss) { return ss + ' · ' + X.SHISHEN_PROFILE[ss].tag; })),
      paras: [esc(dm.text), ssText, strengthText]
    });

    // 事业
    var group = chart.ssData.topGroups[0];
    var career = X.CAREER_BY_GROUP[group];
    var yongIndustries = X.WX_INFO[fav.yong].industries;
    cards.push({
      title: '事业方向',
      tags: [group + '主气', career.title, fav.yong + '为用'],
      paras: [
        '<strong>' + esc(career.title) + '</strong>。' + esc(career.text),
        '从喜用五行看，「' + fav.yong + '」为用、「' + fav.xi + '」为喜，适合贴近' +
          esc(yongIndustries.slice(0, 4).join('、')) + '等行业方向；发展方位以' +
          esc(X.WX_INFO[fav.yong].dir) + '为佳。'
      ]
    });

    // 财运
    var zheng = chart.ssData.power['正财'] || 0;
    var pian = chart.ssData.power['偏财'] || 0;
    var caiEl = woKe(dayWX);
    var caiShare = chart.elData.scores[caiEl] / chart.elData.total;
    var caiLevel = caiShare >= 0.2 ? '财气较旺，对机会与资源敏感，理财更需先立框架' :
      caiShare >= 0.12 ? '财星有气，凭专业与经营可得' : '财星偏弱，钱财宜以专业与长期积累为主';
    var caiStyle = pian > zheng * 1.3 ?
      '偏财胜于正财：善抓机会、人脉活络，适合多元开源；须设止损，忌借贷加杠杆。' :
      zheng > pian * 1.3 ?
        '正财胜于偏财：务实守信、积累型财路，适合把一件事做深做透。' :
        '正财与偏财相近：既能守成也敢开拓，宜主业为根基、副业小步试水。';
    var caiStrength = st.label === '身强' && caiShare >= 0.12 ? '身强任财，主动经营有利，但忌贪多求快。' :
      st.label === '身弱' && caiShare >= 0.2 ? '身弱财旺，宜借团队、平台与贵人，忌独揽风险。' :
        '守住现金流，先稳后进，财自会随能力而来。';
    var caiPara = caiStyle + caiStrength;
    if (chart.ssData.power['比肩'] + chart.ssData.power['劫财'] >= 1.5) {
      caiPara += '命局比劫亦不弱，合作与借贷往来务必立字据、明账目。';
    }
    var caiDetail = (zheng > 0.05 ? '正财 ' + zheng.toFixed(1) : '正财不显') +
      (pian > 0.05 ? '、偏财 ' + pian.toFixed(1) : '、偏财不显');
    cards.push({
      title: '财运格局',
      tags: [caiShare >= 0.2 ? '财气旺' : caiShare >= 0.12 ? '财有气' : '财星弱', st.label, '积累为上'],
      paras: [caiLevel + '。以十神论，命局' + caiDetail + '（相对权重）。', caiPara]
    });

    // 感情
    var spouseNames = chart.input.gender === 1 ? ['正财', '偏财'] : ['正官', '七杀'];
    var spouseLabel = chart.input.gender === 1 ? '财星' : '官杀';
    var spouseTraditional = chart.input.gender === 1 ? '男命以财为妻星' : '女命以官杀为夫星';
    var spousePower = spouseNames.map(function (n) { return { name: n, p: chart.ssData.power[n] || 0 }; })
      .sort(function (a, b) { return b.p - a.p; });
    var dom = spousePower[0].p > 0 ? spousePower[0].name : '';
    var spouseFeel = {
      正财: '感情重承诺与日常经营，伴侣多务实稳健。',
      偏财: '缘分机会较为活络，伴侣个性鲜明，相识容易相处需用心。',
      正官: '伴侣多正派有担当，重名分与承诺。',
      七杀: '感情有张力、有戏剧性，伴侣个性鲜明，磨合是必修课。'
    };
    var spousePara = dom ? '传统以' + spouseLabel + '论配偶星（' + spouseTraditional + '），命局以「' +
      dom + '」为显：' + spouseFeel[dom] :
      '传统以' + spouseLabel + '论配偶星（' + spouseTraditional + '），本命配偶星不显。感情多凭后天选择与相处经营，不必拘泥「命中注定」。';
    var dayMainGan = chart.pillars[2].hide[0];
    var daySS = shishenOf(chart.dayGan, dayMainGan);
    var palacePara = '夫妻宫（日支）为「' + chart.dayZhi + '」，主气' + dayMainGan + '为' +
      daySS + '：' + X.SHISHEN_PROFILE[daySS].text;
    var dayRels = [];
    chart.pillars.forEach(function (p, i) {
      if (i === 2) return;
      zhiRelations(p.zhi, chart.dayZhi).forEach(function (r) { dayRels.push(r); });
    });
    var loveRel = '日支安静，感情节奏多由自己掌握。';
    dayRels.forEach(function (r) {
      if (r.indexOf('冲') >= 0) loveRel = '日支逢冲，聚少离多或环境变动较多，沟通与陪伴是长期功课。';
    });
    if (loveRel === '日支安静，感情节奏多由自己掌握。') {
      dayRels.forEach(function (r) {
        if (r.indexOf('六合') >= 0) loveRel = '日支得合，感情黏性与人缘较好，也需留意界限与分寸。';
      });
    }
    var peach = chart.shenshaUnion.indexOf('桃花') >= 0 ? '命带桃花，人缘与魅力是加分项，异性缘与社交机会较多。' : '';
    cards.push({
      title: '感情姻缘',
      tags: [spouseTraditional, dom ? dom + '为显' : '配偶星不显', '夫妻宫 · ' + chart.dayZhi],
      paras: [spousePara, palacePara, loveRel + peach],
      note: '传统命理按「男看财星、女看官杀」论配偶，此法源于古代社会分工，仅作文化参照。无论性别与性向，感情的根基都在尊重、沟通与双方的实际选择。'
    });

    // 健康
    var weakEl = X.WX_ORDER.slice().sort(function (a, b) {
      return chart.elData.scores[a] - chart.elData.scores[b];
    })[0];
    var strongEl = X.WX_ORDER.slice().sort(function (a, b) {
      return chart.elData.scores[b] - chart.elData.scores[a];
    })[0];
    cards.push({
      title: '健康调养',
      tags: [weakEl + '偏弱', strongEl + '偏旺', '养生参考'],
      paras: [
        '五行之中，「' + weakEl + '」气最弱，传统对应' + esc(X.WX_INFO[weakEl].organ) +
          '，日常宜留意休息与情志调节；「' + strongEl + '」气偏旺，' +
          esc(X.WX_INFO[strongEl].organ) + '亦宜随季节调养。',
        '作息有常、饮食有度、劳逸结合，是最稳妥的养生；身体的信号，比任何命理都更值得相信。'
      ],
      note: '五行配脏腑仅为传统类比，不构成诊断或医疗建议；身体不适请及时就医。'
    });

    // 开运
    var yi = X.WX_INFO[fav.yong];
    var xi = X.WX_INFO[fav.xi];
    var luckItems = [
      ['幸运色', yi.colors.slice(0, 2).join('、') + (fav.xi !== fav.yong ? '；辅以' + xi.colors[0] : '')],
      ['适宜方位', yi.dir + (fav.xi !== fav.yong && xi.dir !== yi.dir ? '；次选' + xi.dir : '')],
      ['有利季节', yi.season + '（' + fav.yong + '旺之时）'],
      ['数字参考', ELEMENT_NUMBERS[fav.yong] + '（' + fav.yong + '）' +
        (fav.xi !== fav.yong ? '，' + ELEMENT_NUMBERS[fav.xi] + '（' + fav.xi + '）' : '')],
      ['行业倾向', yi.industries.slice(0, 4).join('、')],
      ['行动提示', '多亲近' + yi.traits + '的人与环境，把' + fav.yong + '、' + fav.xi +
        '的意象落在日程与习惯里；开运的本质是借意象调整状态。']
    ];
    var luckExtra = '<div class="open-luck-grid">' + luckItems.map(function (it) {
      return '<div class="luck-item"><span>' + esc(it[0]) + '</span><strong>' + esc(it[1]) + '</strong></div>';
    }).join('') + '</div>' +
      '<p class="luck-tip">喜用只是方向，不是保证。选对方向、配色与节奏，提醒自己保持清醒与行动；真正的运气，藏在日复一日的选择里。</p>';
    cards.push({
      title: '开运指引',
      tags: ['用神 ' + fav.yong, '喜神 ' + fav.xi, '忌神 ' + fav.ji],
      wide: true,
      extra: luckExtra
    });

    return cards;
  }

  function dayunCardHTML(d, chart) {
    var ss = shishenOf(chart.dayGan, d.gan);
    var el = X.GAN_WX[d.gan];
    var tone = '';
    if (el === chart.fav.yong || el === chart.fav.xi) {
      tone = ' <span class="fav">运逢喜用，宜主动进取。</span>';
    } else if (el === chart.fav.ji) {
      tone = ' <span class="bad">运逢忌神，宜稳守蓄力。</span>';
    }
    var relNote = '';
    zhiRelations(d.zhi, chart.dayZhi).forEach(function (r) {
      if (r.indexOf('冲') >= 0) relNote = ' <span class="bad">地支冲日支，变动较多。</span>';
    });
    return '<article class="dayun-card' + (d.current ? ' current' : '') + '">' +
      (d.current ? '<span class="now-badge">当前</span>' : '') +
      '<div class="dy-head"><span class="dy-gz">' + gzHTML(d.gz) + '</span><span class="dy-ss">' + esc(ss) + '</span></div>' +
      '<p class="dy-age">' + d.startAge + ' – ' + d.endAge + ' 岁（虚岁）</p>' +
      '<p class="dy-years">' + d.startYear + ' – ' + d.endYear + '</p>' +
      '<p class="dy-note">' + esc(X.SHISHEN_LUCK[ss]) + tone + relNote + '</p>' +
      '</article>';
  }

  function reportHTML(chart) {
    var i = chart.input;
    var lunar = chart.lunar;
    var genderText = i.gender === 1 ? '男命 · 乾造' : '女命 · 坤造';
    var title = (i.name ? esc(i.name) + ' · ' : '') + chart.dayGan + chart.st.dayWX + '日主命盘';

    var sub1 = '公历：' + formatSolar(chart.baseSolar) + '（' + genderText + '）';
    if (chart.tst) {
      sub1 += ' ｜ 真太阳时校正：' + formatSolar(chart.solar) +
        '（' + (chart.tst.delta >= 0 ? '+' : '') + chart.tst.delta.toFixed(1) + ' 分钟）';
    }
    var sub2 = '农历：' + lunar.getYearInGanZhi() + '年' + lunar.getMonthInChinese() + '月' +
      lunar.getDayInChinese() + ' ｜ 生肖：' + X.SHENGXIAO[X.ZHI.indexOf(chart.yearZhi)] +
      '（以立春为界）';
    if (lunar.getHour() === 23 || chart.solar.getHour() === 23) {
      sub2 += ' ｜ 晚子时：' + (i.sect === 1 ? '子时换日' : '子时不换日') + '（流派' + i.sect + '）';
    }

    var head = '<div class="scroll-card report-head">' +
      '<div><p class="report-kicker">玄机阁 · 子平命盘</p>' +
      '<h2 class="report-title">' + title + '</h2>' +
      '<p class="report-sub">' + sub1 + '<br>' + sub2 + '</p></div>' +
      '<div class="report-actions no-print">' +
      '<button class="btn-ghost" type="button" id="print-btn">打印 / 存为 PDF</button>' +
      '<button class="btn-ghost" type="button" id="copy-btn">复制文本</button>' +
      '</div></div>';

    var yun = chart.yun;
    var startYun = chart.startYun;
    var qiYunText = (startYun.year === 0 && startYun.month === 0) ?
      '出生即起运（' + startYun.ymd + '）' :
      '出生后 ' + startYun.year + ' 年 ' + startYun.month + ' 个月（' + startYun.ymd + '）';
    var timeBasis = chart.tst ?
      '真太阳时（东经 ' + i.lon.toFixed(2) + '°，校正 ' + (chart.tst.delta >= 0 ? '+' : '') +
        chart.tst.delta.toFixed(1) + ' 分）' : '北京时间（未校正）';
    var info = '<div class="scroll-card"><div class="info-grid">' +
      infoItem('公历', formatSolar(chart.solar)) +
      infoItem('农历', lunar.getYearInGanZhi() + '年' + lunar.getMonthInChinese() + '月' + lunar.getDayInChinese()) +
      infoItem('生肖', X.SHENGXIAO[X.ZHI.indexOf(chart.yearZhi)] + ' · ' + chart.yearZhi + '年') +
      infoItem('日主', chart.dayGan + chart.st.dayWX + '（' + X.GAN_YY[chart.dayGan] + '干）') +
      infoItem('命局', chart.st.label + ' · 生扶 ' + pct(chart.st.ratio)) +
      infoItem('月令', chart.pillars[1].zhi + '月 · ' + chart.pillars[1].hide[0] +
        X.GAN_WX[chart.pillars[1].hide[0]] + '（' + shishenOf(chart.dayGan, chart.pillars[1].hide[0]) + '）') +
      infoItem('起运', qiYunText) +
      infoItem('大运', (startYun.forward ? '顺排' : '逆排') + (chart.currentDayun ? ' · 当前「' + chart.currentDayun.gz + '」' : '')) +
      infoItem('胎元', chart.ec.getTaiYuan()) +
      infoItem('命宫', chart.ec.getMingGong()) +
      infoItem('身宫', chart.ec.getShenGong()) +
      infoItem('时间基准', timeBasis) +
      '</div></div>';

    var headRow = '<tr><th></th>' + PILLAR_NAMES.map(function (n) { return '<th>' + n + '</th>'; }).join('') + '</tr>';
    function colCells(fn) {
      return chart.pillars.map(function (p, idx) {
        return '<td' + (idx === 2 ? ' class="day-col"' : '') + '>' + fn(p, idx) + '</td>';
      }).join('');
    }
    var rows = '';
    rows += '<tr class="row-shishen"><th>十神</th>' + colCells(function (p, idx) {
      return idx === 2 ? '<span class="day-master">日主</span>' : esc(p.ssGan);
    }) + '</tr>';
    rows += '<tr><th>天干</th>' + colCells(function (p) {
      return '<span class="gan-zhi ' + wxCls(X.GAN_WX[p.gan]) + '">' + p.gan + '</span>';
    }) + '</tr>';
    rows += '<tr><th>地支</th>' + colCells(function (p) {
      return '<span class="gan-zhi ' + wxCls(X.ZHI_WX[p.zhi]) + '">' + p.zhi + '</span>';
    }) + '</tr>';
    rows += '<tr><th>藏干</th>' + colCells(function (p) {
      return p.hide.map(function (h, j) {
        return '<span class="hide-item"><b class="' + wxCls(X.GAN_WX[h]) + '">' + h + '</b><small>' +
          esc(p.ssZhi[j] || '') + '</small></span>';
      }).join('');
    }) + '</tr>';
    rows += '<tr><th>纳音</th>' + colCells(function (p) { return esc(p.nayin); }) + '</tr>';
    rows += '<tr><th>星运</th>' + colCells(function (p) { return esc(p.dishi); }) + '</tr>';
    rows += '<tr><th>旬空</th>' + colCells(function (p) { return esc(p.xunkong); }) + '</tr>';
    rows += '<tr><th>神煞</th>' + colCells(function (p) {
      if (!p.shensha.length) return '<span class="cell-note">—</span>';
      return p.shensha.map(function (n) {
        var infoS = X.SHENSHA_INFO[n] || { level: '平', desc: '' };
        return '<span class="chip-shensha' + (infoS.level === '厉' ? ' li' : '') + '" title="' +
          esc(infoS.desc) + '">' + n + '</span>';
      }).join('');
    }) + '</tr>';
    var pillarsCard = '<div class="scroll-card">' +
      '<div class="section-head"><h2>四柱命盘</h2><span class="section-note">十神以日干为参照 · 藏干附十神</span></div>' +
      '<div class="chart-table-wrap"><table class="pillars"><thead>' + headRow + '</thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="wx-note">注：日柱为命主自身；藏干十神以日干为参照；旬空列示各柱所在旬之空亡。</p></div>';

    var wxRows = X.WX_ORDER.map(function (el) {
      var share = chart.elData.scores[el] / chart.elData.total;
      var width = (share * 100).toFixed(1);
      var tags = '';
      if (el === chart.fav.yong) tags += '<span class="wx-tag">用</span>';
      if (el === chart.fav.xi) tags += '<span class="wx-tag xi">喜</span>';
      return '<div class="wx-row">' +
        '<span class="wx-name ' + wxCls(el) + '">' + el + '</span>' +
        '<div class="wx-track"><div class="wx-fill" data-w="' + width + '" style="background:' +
          X.WX_INFO[el].color + '"></div></div>' +
        '<span class="wx-val">' + width + '%' + tags + '</span></div>';
    }).join('');
    var wxCard = '<div class="scroll-card">' +
      '<div class="section-head"><h2>五行能量</h2><span class="section-note">按天干地支藏干加权</span></div>' +
      wxRows +
      '<p class="wx-note">' + esc(chart.fav.reason) + '</p></div>';

    var strengthLong = '生扶之力占 ' + pct(chart.st.ratio) + '，日主' + chart.st.label + '。' +
      (chart.st.deling ? '得月令之助，' : '未得月令，') +
      (chart.st.roots > 0 ? '地支' + chart.st.roots + '处通根，' : '地支无根，') +
      (chart.st.label === '身强' ? '气场足、承压好，行事宜收放有度。'
        : chart.st.label === '身弱' ? '宜借印比之势，稳扎稳打。' : '刚柔相济，顺势而为。');
    var favorPills = '<span class="pill-wx ' + wxCls(chart.fav.yong) + '">用神 · ' + chart.fav.yong + '</span>' +
      '<span class="pill-wx ' + wxCls(chart.fav.xi) + '">喜神 · ' + chart.fav.xi + '</span>' +
      '<span class="pill-wx ' + wxCls(chart.fav.ji) + '">忌神 · ' + chart.fav.ji + '</span>';
    var groupText = '以「<span class="ov-strong">' + chart.ssData.topGroups[0] + '</span>」为主气（' +
      esc(X.CAREER_BY_GROUP[chart.ssData.topGroups[0]].title) + '），' +
      chart.ssData.topSS.slice(0, 2).map(function (ss) {
        return ss + '（' + X.SHISHEN_PROFILE[ss].tag + '）';
      }).join('、') + '次之。';
    var relText = chart.relations.length ? chart.relations.join('、') : '四支之间无冲合刑害，格局平稳。';
    var shenshaText = chart.shenshaUnion.length ? chart.shenshaUnion.join('、') : '无明显神煞。';
    var overviewCard = '<div class="scroll-card">' +
      '<div class="section-head"><h2>命局概览</h2><span class="section-note">强弱与喜忌</span></div>' +
      '<dl class="overview">' +
      '<div class="ov-item"><dt>日主强弱</dt><dd>' + strengthLong + '</dd></div>' +
      '<div class="ov-item"><dt>喜用之神</dt><dd>' + favorPills + '</dd></div>' +
      '<div class="ov-item"><dt>十神气象</dt><dd>' + groupText + '</dd></div>' +
      '<div class="ov-item"><dt>地支关系</dt><dd>' + esc(relText) + '</dd></div>' +
      '<div class="ov-item"><dt>命带神煞</dt><dd>' + esc(shenshaText) + '</dd></div>' +
      '</dl></div>';

    var readings = buildReadings(chart).map(readingCardHTML).join('');
    var readingGrid = '<div class="reading-grid" style="margin-bottom:28px">' + readings + '</div>';

    var dayunMeta = ((startYun.year === 0 && startYun.month === 0) ?
      '出生即起运（' + startYun.ymd + '）' :
      '出生后约 ' + startYun.year + ' 年 ' + startYun.month + ' 个月 ' + startYun.day +
      ' 天起运（' + startYun.ymd + '）') +
      ' · 大运' + (startYun.forward ? '顺排' : '逆排') +
      ' · 每步 10 年 · 年龄以虚岁计';
    var dayunCard = '<div class="scroll-card">' +
      '<div class="section-head"><h2>大运排布</h2><span class="section-note">十年一运</span></div>' +
      '<p class="dayun-meta">' + dayunMeta + '</p>' +
      '<div class="dayun-track">' + chart.daYun.map(function (d) { return dayunCardHTML(d, chart); }).join('') + '</div>' +
      '</div>';

    var liunianRows = chart.liunian.map(function (r) {
      return '<tr' + (r.current ? ' class="current"' : '') + '>' +
        '<td>' + r.year + (r.current ? '<span class="lz-badge">今年</span>' : '') + '</td>' +
        '<td>' + gzHTML(r.gz) + '</td>' +
        '<td>' + esc(r.ss) + '</td>' +
        '<td>' + esc(r.note) + '</td></tr>';
    }).join('');
    var liunianCard = '<div class="scroll-card">' +
      '<div class="section-head"><h2>流年运势</h2><span class="section-note">未来十二年</span></div>' +
      '<div class="chart-table-wrap"><table class="liunian"><thead><tr><th>年份</th><th>流年干支</th><th>十神</th><th>提要</th></tr></thead>' +
      '<tbody>' + liunianRows + '</tbody></table></div></div>';

    var foot = '<p class="report-foot">玄机阁 · 排盘于 ' + new Date().toLocaleString('zh-CN') +
      '<br>内容属传统文化参考与娱乐用途，不构成任何专业建议；命理不代选择，行止由心。</p>';

    return head + info + pillarsCard +
      '<div class="duo-grid" style="margin-bottom:28px">' + wxCard + overviewCard + '</div>' +
      readingGrid +
      '<div class="luck-layout">' + dayunCard + liunianCard + '</div>' +
      foot;
  }

  function animateBars(root) {
    var fills = $$('.wx-fill', root);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        fills.forEach(function (f) { f.style.width = f.getAttribute('data-w') + '%'; });
      });
    });
  }

  function scrollCurrentDayun(root) {
    var track = $('.dayun-track', root);
    if (!track) return;
    var cur = $('.dayun-card.current', track);
    if (!cur) return;
    requestAnimationFrame(function () {
      var trect = track.getBoundingClientRect();
      var crect = cur.getBoundingClientRect();
      var delta = (crect.left - trect.left) - (track.clientWidth - cur.clientWidth) / 2;
      track.scrollLeft += delta;
    });
  }

  function renderBazi(chart) {
    var box = $('#bazi-result');
    box.innerHTML = reportHTML(chart);
    box.hidden = false;
    animateBars(box);
    scrollCurrentDayun(box);

    var printBtn = $('#print-btn');
    if (printBtn) printBtn.addEventListener('click', function () { window.print(); });
    var copyBtn = $('#copy-btn');
    if (copyBtn) copyBtn.addEventListener('click', copyReport);

    if (!window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTimeout(function () {
        box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
  }

  function copyReport() {
    var box = $('#bazi-result');
    if (!box || box.hidden) { toast('请先排盘'); return; }
    var actions = $$('.report-actions', box);
    actions.forEach(function (a) { a.style.display = 'none'; });
    var text = box.innerText.trim();
    actions.forEach(function (a) { a.style.display = ''; });
    if (!text) { toast('暂无可复制的文本'); return; }
    copyText(text, '已复制命盘文本');
  }

  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? okMsg : '复制失败，请手动选择文字复制');
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg); }, fallback);
    } else {
      fallback();
    }
  }

  /* ---------------- 易经占卜 ---------------- */
  function minLinesHTML(binary) {
    var html = '';
    for (var i = 5; i >= 0; i--) {
      html += '<span class="mh' + (binary.charAt(i) === '1' ? '' : ' yin') + '"></span>';
    }
    return html;
  }

  function initHexGrid() {
    var grid = $('#hex-grid');
    if (!grid) return;
    grid.innerHTML = HEXS.map(function (h) {
      return '<button class="hex-cell" type="button" data-bits="' + h.binary + '" aria-label="第' +
        h.no + '卦 ' + esc(h.fullName) + '">' +
        '<span class="mini-hex" aria-hidden="true">' + minLinesHTML(h.binary) + '</span>' +
        '<span class="hex-cell-name">' + esc(h.fullName) + '</span></button>';
    }).join('');
    grid.addEventListener('click', function (e) {
      var cell = e.target && e.target.closest ? e.target.closest('.hex-cell') : null;
      if (!cell) return;
      var h = HEX_BY_BITS[cell.getAttribute('data-bits')];
      if (h) openHexModal(h);
    });
  }

  function openHexModal(h) {
    modalLastFocus = document.activeElement;
    var body = $('#hex-modal-body');
    var lineRows = h.lines.slice().reverse().map(function (l) {
      return '<div class="modal-line"><span class="ml-label">' + esc(l.label) + '</span>' +
        '<span class="ml-text">' + esc(l.text) + '<span class="ml-plain">' + esc(l.plain) + '</span></span></div>';
    }).join('');
    body.innerHTML =
      '<div class="hex-modal-head">' +
      '<span class="hm-order">第 ' + h.no + ' 卦 · ' + h.symbol + '</span>' +
      '<h3 id="hex-modal-title">' + esc(h.fullName) + '</h3>' +
      '<p class="hm-sub">上' + esc(h.upper.name) + '（' + esc(h.upper.nature) + '） · 下' +
      esc(h.lower.name) + '（' + esc(h.lower.nature) + '）</p>' +
      '<div><span class="fortune-badge">' + esc(h.fortune) + '</span></div></div>' +
      '<div class="modal-judgement"><b>卦辞</b>　' + esc(h.judgement) + '</div>' +
      '<p class="modal-summary"><b>象意</b>　' + esc(h.summary) + '</p>' +
      '<p class="modal-summary"><b>释读</b>　' + esc(h.omen) + '</p>' +
      '<p class="modal-summary"><b>建议</b>　' + esc(h.advice) + '</p>' +
      '<div class="modal-lines">' + lineRows + '</div>';
    var modal = $('#hex-modal');
    modal.hidden = false;
    document.body.classList.add('modal-open');
    var closeBtn = $('.modal-close', modal);
    if (closeBtn) closeBtn.focus();
  }

  function closeHexModal() {
    var modal = $('#hex-modal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove('modal-open');
    if (modalLastFocus && modalLastFocus.focus) modalLastFocus.focus();
  }

  function initModal() {
    var modal = $('#hex-modal');
    if (!modal) return;
    modal.addEventListener('click', function (e) {
      if (e.target && e.target.getAttribute && e.target.getAttribute('data-close')) closeHexModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modal.hidden) closeHexModal();
    });
  }

  function hexFigureHTML(hex, bits, moving, role, primary) {
    var rows = '';
    for (var i = 5; i >= 0; i--) {
      var yang = bits.charAt(i) === '1';
      var isMoving = !!moving[i];
      rows += '<div class="yao-row' + (isMoving ? ' is-moving' : '') + '">' +
        '<span class="yao-label">' + esc(hex.lines[i].label) + '</span>' +
        '<span class="yao' + (yang ? '' : ' yin') + '">' +
        '<span class="bar"></span>' + (yang ? '' : '<span class="bar"></span>') + '</span>' +
        '<span class="move-mark">' + (isMoving ? (yang ? '○' : '×') : '') + '</span>' +
        '</div>';
    }
    return '<div class="hex-figure' + (primary ? ' primary' : '') + '">' +
      '<span class="hex-fig-role">' + role + '</span>' +
      '<div class="hex-lines">' + rows + '</div>' +
      '<p class="hex-name">' + esc(hex.fullName) + '</p>' +
      '<p class="hex-sub">上' + esc(hex.upper.name) + '下' + esc(hex.lower.name) +
        ' · 第' + hex.no + '卦</p>' +
      '<span class="fortune-badge">' + esc(hex.fortune) + '</span>' +
      '</div>';
  }

  function flipBits(bits, moving) {
    var out = '';
    for (var i = 0; i < bits.length; i++) {
      out += moving[i] ? (bits.charAt(i) === '1' ? '0' : '1') : bits.charAt(i);
    }
    return out;
  }

  function castTime() {
    var solar = Solar.fromDate(new Date());
    var lunar = solar.getLunar();
    var yearZhi = lunar.getYearZhi();
    var yz = X.ZHI.indexOf(yearZhi) + 1;
    var monthNum = Math.abs(lunar.getMonth());
    var dayNum = lunar.getDay();
    var hourNum = Math.floor(((lunar.getHour() + 1) % 24) / 2) + 1;
    var sum = yz + monthNum + dayNum;
    var upperNum = sum % 8 || 8;
    var lowerNum = (sum + hourNum) % 8 || 8;
    var moveNum = (sum + hourNum) % 6 || 6;
    var upperName = X.TRIGRAM_BY_NUM[upperNum - 1];
    var lowerName = X.TRIGRAM_BY_NUM[lowerNum - 1];
    var bits = TRIGRAM_BITS[lowerName] + TRIGRAM_BITS[upperName];
    var hex = HEX_BY_BITS[bits];
    if (!hex) throw new Error('卦象匹配失败');
    var moving = {};
    moving[moveNum - 1] = true;
    var meta = '起卦时间：公历 ' + formatSolar(solar) + ' · 农历' + lunar.getYearInGanZhi() + '年' +
      lunar.getMonthInChinese() + '月' + lunar.getDayInChinese() + ' ' + shichenNameOfHour(lunar.getHour()) + '时' +
      '<br>年支' + yearZhi + '（' + yz + '）＋月（' + monthNum + '）＋日（' + dayNum + '）＝' + sum +
      '；加时（' + hourNum + '）＝' + (sum + hourNum) + '。上卦取' + upperNum + '为' + upperName +
      '，下卦取' + lowerNum + '为' + lowerName + '，第' + moveNum + '爻动。';
    return { method: 'time', hex: hex, bits: bits, moving: moving, meta: meta };
  }

  function castCoins() {
    var moving = {};
    var bitsArr = [];
    var log = [];
    var names = { 6: '老阴（交）', 7: '少阳（单）', 8: '少阴（拆）', 9: '老阳（重）' };
    for (var i = 0; i < 6; i++) {
      var backs = 0;
      for (var j = 0; j < 3; j++) { if (Math.random() < 0.5) backs++; }
      var v = backs === 0 ? 6 : backs === 1 ? 7 : backs === 2 ? 8 : 9;
      if (v === 6 || v === 9) moving[i] = true;
      bitsArr.push(v % 2 === 1 ? '1' : '0');
      log.push((i + 1) + '爻 ' + backs + '背' + (3 - backs) + '字 → ' + v + ' ' + names[v]);
    }
    var bits = bitsArr.join('');
    var hex = HEX_BY_BITS[bits];
    if (!hex) throw new Error('卦象匹配失败');
    var meta = '摇卦时间：' + formatSolar(Solar.fromDate(new Date())) +
      ' · 三枚铜钱，自下而上摇六次<br>' + log.join(' · ');
    return { method: 'coin', hex: hex, bits: bits, moving: moving, meta: meta };
  }

  function renderCast(result) {
    var hex = result.hex;
    var movingIdx = Object.keys(result.moving).map(Number).sort(function (a, b) { return a - b; });
    var changedBits = flipBits(result.bits, result.moving);
    var changed = movingIdx.length ? HEX_BY_BITS[changedBits] : null;
    var mutualBits = hex.binary.charAt(1) + hex.binary.charAt(2) + hex.binary.charAt(3) +
      hex.binary.charAt(2) + hex.binary.charAt(3) + hex.binary.charAt(4);
    var mutual = HEX_BY_BITS[mutualBits];

    var q = $('#yq-question').value.trim();
    var questionHTML = q ? '<p class="cast-question">所问：' + esc(q) + '</p>' : '';

    var compare = '<div class="hex-compare">' +
      hexFigureHTML(hex, result.bits, result.moving, '本卦', true) +
      (changed ? '<span class="hex-arrow" aria-hidden="true">→</span>' +
        hexFigureHTML(changed, changedBits, {}, '变卦', false) : '') +
      '</div>';
    var mutualNote = '<p class="mutual-note">互卦「' + esc(mutual.fullName) + '」：' + esc(mutual.summary) + '</p>';

    var verdict = '<div class="cast-verdict"><h3>卦象断语</h3>' +
      '<p><b>卦辞</b>　' + esc(hex.judgement) + '</p>' +
      '<p>' + esc(hex.omen) + '</p>' +
      '<p>' + esc(hex.advice) + '</p>' +
      (changed ? '<p><b>变卦</b>「' + esc(changed.fullName) + '」：' + esc(changed.summary) + '</p>'
        : '<p>六爻安静，无动爻，以本卦卦辞与卦象断之。</p>') +
      '</div>';

    var moveBox = '';
    if (movingIdx.length) {
      var movingLines = movingIdx.map(function (i) {
        return { label: hex.lines[i].label, text: hex.lines[i].text, plain: hex.lines[i].plain };
      });
      moveBox = '<div class="move-box"><h3>动爻 · ' +
        movingLines.map(function (l) { return esc(l.label); }).join('、') + '</h3>' +
        movingLines.map(function (l) {
          return '<p class="move-line"><b>' + esc(l.label) + '</b>　' + esc(l.text) +
            '<span class="plain">　白话：' + esc(l.plain) + '</span></p>';
        }).join('') +
        '<p class="move-line"><span class="plain">' +
        (movingLines.length > 1 ? '多爻发动，变卦所示趋势更值得留意。' : '一爻独发，以该爻爻辞为断事之要。') +
        (changed ? '变卦「' + esc(changed.fullName) + '」为事态趋向。' : '') +
        '</span></p></div>';
    }

    var domains = '<div class="domain-details">' + X.YIJING_DOMAINS.map(function (dm, idx) {
      var d = hex.readings && hex.readings[dm[0]];
      if (!d) return '';
      return '<details' + (idx === 0 ? ' open' : '') + '><summary>' + dm[1] +
        '<span class="dd-fortune">' + esc(d.fortune) + '</span></summary>' +
        '<div class="dd-body"><p>' + esc(d.omen) + '</p>' +
        '<p class="dd-advice">建议：' + esc(d.advice) + '</p></div></details>';
    }).join('') + '</div>';

    var html = '<div class="scroll-card">' +
      '<div class="card-head"><span class="ornament" aria-hidden="true">◆</span><h2>卦象 · ' +
      (result.method === 'coin' ? '六爻' : '梅花') + '</h2><p class="cast-meta">' + result.meta + '</p></div>' +
      questionHTML + compare + mutualNote + '</div>' +
      '<div class="scroll-card">' + verdict + moveBox + domains + '</div>';

    var box = $('#yq-result');
    box.innerHTML = html;
    box.hidden = false;
    if (!window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTimeout(function () { box.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 80);
    }
  }

  function updateCastHint() {
    var hint = $('#cast-hint');
    hint.textContent = state.method === 'time' ?
      '以当下农历年月日时数起卦，动爻依总数取余而定。' :
      '模拟三枚铜钱摇卦六次，由下而上成卦；三背为老阳、三字为老阴。';
  }

  function initCast() {
    $('#cast-btn').addEventListener('click', function () {
      try {
        var result = state.method === 'coin' ? castCoins() : castTime();
        renderCast(result);
      } catch (err) {
        toast('起卦失败：' + (err && err.message ? err.message : '请重试'));
      }
    });
    updateCastHint();
  }

  /* ---------------- 页面交互 ---------------- */
  function initTabs() {
    $$('.tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var name = btn.getAttribute('data-tab');
        $$('.tab').forEach(function (b) {
          var active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        $$('.panel').forEach(function (p) {
          p.classList.toggle('active', p.id === 'panel-' + name);
        });
      });
    });
  }

  function initSegments() {
    $$('#gender-seg button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.gender = parseInt(btn.getAttribute('data-gender'), 10);
        $$('#gender-seg button').forEach(function (b) { b.classList.toggle('active', b === btn); });
      });
    });

    $$('#calendar-seg button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (state.cal === btn.getAttribute('data-cal')) return;
        state.cal = btn.getAttribute('data-cal');
        $$('#calendar-seg button').forEach(function (b) { b.classList.toggle('active', b === btn); });
        $('#birth-month').value = '';
        $('#birth-day').value = '';
        if (state.cal === 'solar') fillSolarMonths();
        else fillLunarMonths();
      });
    });

    $$('#cast-method-seg button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.method = btn.getAttribute('data-method');
        $$('#cast-method-seg button').forEach(function (b) { b.classList.toggle('active', b === btn); });
        updateCastHint();
      });
    });
  }

  function initDateSelects() {
    fillHours();
    fillMinutes();
    fillSolarMonths();
    updateShichenHint();

    $('#birth-year').addEventListener('input', syncCalendarFields);
    $('#birth-year').addEventListener('change', syncCalendarFields);
    $('#birth-month').addEventListener('change', function () {
      if (state.cal === 'solar') fillSolarDays();
      else fillLunarDays();
    });
    $('#birth-hour').addEventListener('change', updateShichenHint);
  }

  function initBaziForm() {
    $('#bazi-form').addEventListener('submit', function (e) {
      e.preventDefault();
      clearError();
      var input = readForm();
      if (!input) return;
      var chart;
      try {
        chart = computeChart(input);
      } catch (err) {
        showError('排盘失败：' + (err && err.message ? err.message : '请检查出生信息后重试。'));
        return;
      }
      renderBazi(chart);
    });
  }

  function init() {
    initTabs();
    initSegments();
    initDateSelects();
    initTST();
    initBaziForm();
    initCast();
    initHexGrid();
    initModal();
  }

  init();
})();
