/* Robo-ruka – televize: 3D scéna, spojení s tabletem, úrovně, provádění programu (ES5)
   Autor: KSWDZA_AI, 20.12.2026 */
var TV = (function () {
  var peer, conn = null, code, scene, idTries = 0;
  var running = false, runId = 0, level = LV.get(lsGet(APP.KEY_LEVEL)) || LV.LEVELS[0], hint = -1, t0 = 0, lastJ = { at: 0, t: 0 }, said = [], lastHeld = null;

  // vzhled: ?vzhled=dilna|hracka|lab, televize si ho pamatuje
  function pickLook() {
    var m = /[?&]vzhled=(\w+)/.exec(location.search), l = m && LOOKS[m[1]] ? m[1] : lsGet(APP.KEY_LOOK);
    if (!LOOKS[l]) l = 'dilna';
    lsSet(APP.KEY_LOOK, l); return l;
  }

  // scéna se při přepnutí vzhledu postaví znovu (kamera zůstane, rameno jde domů)
  function makeScene(look) {
    var cam = null;
    if (scene) { cam = scene.camState(); scene.destroy(); }
    scene = RobotScene.create($('tvStage'), { autoScale: true, look: look, cam: cam, level: level });
    window.rrScene = scene;   // pro ladění v konzoli
    window.rrTV = { run: function (p, n) { run(p, n); }, level: function (id) { setLevel(LV.get(id)); } };
    // úhly kloubů dole: nejvýš 10× za sekundu (slabá TV), poslední stav se vykreslí vždy
    scene.onChange = function (J, h) {
      if (h !== lastHeld) { lastHeld = h; drawSense(); }
      var now = Date.now(); clearTimeout(lastJ.t);
      if (now - lastJ.at > 100) { lastJ.at = now; drawJoints(J); } else lastJ.t = setTimeout(function () { drawJoints(J); }, 120);
    };
    scene.onFps = function (f, s) { $('tvFps').textContent = f + ' FPS' + (s < 1 ? ' · ' + Math.round(s * 100) + ' %' : ''); };
    scene.onPop = function () { setTimeout(drawSense, 0); };
    drawJoints(scene.joints()); drawSense();
  }
  function setLook(l) {
    if (!LOOKS[l] || !scene) return;
    if (l !== scene.look) {
      if (running) finish({ msg: 'Program zastaven kvůli změně vzhledu.', stop: true });
      hideBig(); makeScene(l); lsSet(APP.KEY_LOOK, l);
      $('tvStatus').textContent = 'Vzhled: ' + LOOKS[l].name;
    }
    sendState();
  }

  function start() {
    show('home', false); show('tv');
    $('tvStatus').textContent = 'Načítám…';
    loadLibs(['three', 'peer', 'qr'], function (r) {
      if (!r.three || !hasWebGL()) { big('Tahle televize neumí 3D grafiku (WebGL).', 'Zkus na úvodní obrazovce Test televize.', 'bad'); return; }
      makeScene(pickLook());
      drawLevel();
      $('tvStatus').textContent = 'Čekám na tablet.';
      if (!r.peer || typeof Peer === 'undefined') { $('tvNet').textContent = 'Nenačetla se knihovna pro spojení (PeerJS). Je televize online? Zkus Test televize.'; return; }
      openPeer();
    });
    document.addEventListener('keydown', onKey);
  }

  // ovladač televize: šipky otáčí kamerou, +/− přibližuje
  function onKey(e) {
    if (!scene) return;
    var k = e.keyCode, d = { 37: 'left', 39: 'right', 38: 'up', 40: 'down', 187: 'in', 107: 'in', 189: 'out', 109: 'out', 33: 'in', 34: 'out', 427: 'in', 428: 'out', 13: 'home' }[k];
    if (d) { scene.cam(d); e.preventDefault(); }
  }

  function openPeer() {
    code = lsGet(APP.KEY_TV) || randomCode(); lsSet(APP.KEY_TV, code);   // televize si kód pamatuje, tablet se po restartu připojí sám
    $('tvCode').textContent = code; $('tvNet').textContent = 'Připojuji se k síti…';
    peer = new Peer(APP.PREFIX + code);
    peer.on('open', function () { $('tvNet').textContent = ''; drawQr(); });
    peer.on('connection', onConn);
    peer.on('disconnected', function () { try { peer.reconnect(); } catch (e) { /* další pokus */ } });
    peer.on('error', function (e) {
      if (e.type === 'unavailable-id') {   // stará relace se ještě odhlašuje: chvíli zkoušet stejný kód, pak nový
        peer.destroy(); if (++idTries > 5) { lsSet(APP.KEY_TV, randomCode()); idTries = 0; }
        setTimeout(openPeer, 2000); return;
      }
      if (e.type !== 'peer-unavailable') $('tvNet').textContent = 'Chyba sítě: ' + e.type;
    });
  }
  function drawQr() {
    var url = joinUrl(code);
    if (typeof qrcode === 'undefined') { $('qr').textContent = url; return; }
    var qr = qrcode(0, 'M'); qr.addData(url); qr.make();
    $('qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  }

  function onConn(c) {
    c.on('open', function () {
      if (conn && conn !== c) { try { conn.close(); } catch (e) { /* už je zavřené */ } }   // jen jeden tablet
      conn = c; connected(true); sendState();
    });
    c.on('data', function (m) { if (c === conn) onData(m); });
    c.on('close', function () { if (c === conn) { conn = null; connected(false); } });
  }
  function connected(on) {
    $('tvJoin').className = 'panel join' + (on ? ' small' : '');
    $('tvJoinText').innerHTML = on ? '<b>Tablet připojen</b> · kód ' + esc(code) : 'Naskenuj QR kód tabletem<br>nebo zadej kód <b>' + esc(code) + '</b>';
    if (!running) $('tvStatus').textContent = on ? 'Slož program na tabletu a stiskni Spustit.' : 'Čekám na tablet.';
  }
  function send(m) { if (conn && conn.open) { try { conn.send(m); } catch (e) { /* vyřeší close */ } } }
  function sendState() { send({ t: 'state', level: level.id, running: running, hints: level.hints.length, look: scene ? scene.look : '' }); }

  function onData(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'run') return run(m.prog, m.n);
    if (m.t === 'stop') { if (running) finish({ msg: 'Program zastaven.', stop: true }); return; }
    if (m.t === 'reset') { stopRun(); scene.reset(); hideBig(); hideSay(); drawSense(); $('tvStatus').textContent = 'Rameno je zpátky doma.'; return; }
    if (m.t === 'cam' && typeof m.dir === 'string') return scene.cam(m.dir);
    if (m.t === 'hint') { hint = (hint + 1) % level.hints.length; showHint(); }
    if (m.t === 'look' && typeof m.look === 'string') setLook(m.look);
    if (m.t === 'level' && LV.get(m.id)) setLevel(LV.get(m.id));
  }
  function showHint() {
    var h = level.hints[hint];
    $('tvHint').textContent = 'Nápověda ' + (hint + 1) + '/' + level.hints.length + ': ' + h;
    send({ t: 'hint', i: hint, n: level.hints.length, text: h });
  }

  // ---- úrovně ----
  function setLevel(l) {
    stopRun(); hideBig(); hideSay();
    level = l; hint = -1; lsSet(APP.KEY_LEVEL, l.id);
    scene.setLevel(l); drawLevel(); drawSense();
    $('tvStatus').textContent = 'Úroveň ' + l.id + ': ' + l.title;
    sendState();
  }
  function drawLevel() {
    $('tvLevelLbl').textContent = 'Kapitola ' + level.chapter.n + ' · ' + level.chapter.title + ' · úroveň ' + level.id;
    $('tvMissionTitle').textContent = level.title;
    $('tvGoal').textContent = level.goal;
    $('tvHint').textContent = '';
  }
  // senzory na televizi: co drží chapadlo, kolik balónků prasklo
  function drawSense() {
    if (!scene) return;
    var w = scene.world(), S = scene.sense(), h = '';
    if (w.balloons.n) h += '<span class="schip">🎈 ' + w.balloons.popped + ' / ' + w.balloons.n + '</span>';
    if (S.held) h += '<span class="schip"><i style="background:' + COLORS[S.color].hex + '"></i>' + COLORS[S.color].name + ' · ' + S.size + ' cm · ' + S.weight + ' g</span>';
    else if (level.chapter.n >= 4) h += '<span class="schip dim">Senzory: chapadlo je prázdné</span>';
    $('tvSense').innerHTML = h;
  }
  function say(v) {
    $('tvSay').innerHTML = '<span>🤖</span> ' + esc(fmtVal(v));
    $('tvSay').className = 'panel say';
  }
  function hideSay() { $('tvSay').className = 'panel say hidden'; }
  function fmtVal(v) {
    if (typeof v === 'boolean') return v ? 'ano' : 'ne';
    if (typeof v === 'number') return String(Math.round(v * 100) / 100).replace('.', ',');
    if (COLORS[v]) return COLORS[v].name;
    if (v === 'none') return 'nic';
    return String(v);
  }

  // ---- kontrola programu z tabletu ----
  var OPS = { jointBy: 1, jointTo: 1, home: 1, open: 1, close: 1, wait: 1, speed: 1, repeat: 1, goto: 1, down: 1, up: 1, 'if': 1, 'while': 1, set: 1, change: 1, say: 1, call: 1 };
  var EXPR = { n: 1, s: 1, bool: 1, 'var': 1, math: 1, cmp: 1, and: 1, or: 1, not: 1, sense: 1, count: 1 };
  function str(v, n) { return typeof v === 'string' ? v.slice(0, n || 40) : ''; }
  function cleanE(e, d) {
    if (!e || typeof e !== 'object' || !EXPR[e.k] || d > 12) return { k: 'n', v: 0 };
    var c = { k: e.k };
    if (e.k === 'n') c.v = num(e.v, 0);
    else if (e.k === 's') c.v = str(e.v);
    else if (e.k === 'bool') c.v = !!e.v;
    else if (e.k === 'var') c.n = str(e.n);
    else if (e.k === 'sense') c.s = str(e.s, 10);
    else if (e.k === 'not') c.a = cleanE(e.a, d + 1);
    else if (e.k === 'count') c.x = cleanE(e.x, d + 1);
    else { c.o = str(e.o, 10); c.a = cleanE(e.a, d + 1); c.b = cleanE(e.b, d + 1); }
    return c;
  }
  function clean(list, d) {
    if (!(list instanceof Array) || d > 10) return [];
    var out = [];
    for (var i = 0; i < list.length && i < 300; i++) {
      var s = list[i];
      if (!s || !OPS[s.op]) continue;
      var c = { op: s.op, id: str(s.id) };
      if (s.op === 'jointBy' || s.op === 'jointTo') c.j = clamp(Math.round(num(s.j, 1)), 1, 6);
      if (s.x) c.x = cleanE(s.x, 0);
      if (s.op === 'speed') c.v = clamp(num(s.v, 60), 10, 200);
      if (s.op === 'set' || s.op === 'change') c.n = str(s.n);
      if (s.op === 'while') c.until = !!s.until;
      if (s.body) c.body = clean(s.body, d + 1);
      if (s.op === 'if') {
        c.c = []; c.b = [];
        for (var k = 0; s.c instanceof Array && k < s.c.length && k < 20; k++) { c.c.push(cleanE(s.c[k], 0)); c.b.push(clean(s.b && s.b[k], d + 1)); }
        c.els = s.els ? clean(s.els, d + 1) : null;
      }
      if (s.op === 'call') { c.f = str(s.f); c.a = []; for (k = 0; s.a instanceof Array && k < s.a.length && k < 10; k++) c.a.push(cleanE(s.a[k], 0)); }
      out.push(c);
    }
    return out;
  }
  function cleanProg(p) {
    var r = { main: [], fns: {} };
    if (!p || typeof p !== 'object') return r;
    if (p instanceof Array) { r.main = clean(p, 0); return r; }
    r.main = clean(p.main, 0);
    var n = 0;
    for (var f in p.fns) if (p.fns.hasOwnProperty(f) && n++ < 30) {
      var fn = p.fns[f], ps = [];
      for (var i = 0; fn && fn.p instanceof Array && i < fn.p.length && i < 10; i++) ps.push(str(fn.p[i]));
      r.fns[str(f)] = { p: ps, body: clean(fn && fn.body, 0) };
    }
    return r;
  }

  // ---- provádění programu ----
  function run(raw, nBlocks) {
    stopRun(); hideBig(); hideSay();
    var P = cleanProg(raw);
    scene.reset(); said = []; drawSense();
    if (!P.main.length) { $('tvStatus').textContent = 'Program je prázdný.'; send({ t: 'end', ok: false, msg: 'Program je prázdný. Připoj bloky pod „Když spustím“.' }); return; }
    running = true; var my = ++runId; t0 = Date.now();
    var globals = {}, steps = 0, depth = 0;
    var stack = [{ list: P.main, i: 0, scope: null }];
    send({ t: 'running' });

    function holder(n, sc) { return sc && sc.hasOwnProperty(n) ? sc : globals; }
    function ev(e, sc) {
      var a, b;
      switch (e.k) {
        case 'n': case 's': case 'bool': return e.v;
        case 'var': a = holder(e.n, sc)[e.n]; return a === undefined ? 0 : a;
        case 'math':
          a = num(ev(e.a, sc), 0); b = num(ev(e.b, sc), 0);
          var r = e.o === 'MINUS' ? a - b : e.o === 'MULTIPLY' ? a * b : e.o === 'DIVIDE' ? a / b : e.o === 'POWER' ? Math.pow(a, b) : a + b;
          return isFinite(r) ? r : 0;
        case 'cmp':
          a = ev(e.a, sc); b = ev(e.b, sc);
          if (typeof a === 'number' || typeof b === 'number') { a = num(a, NaN); b = num(b, NaN); }
          else { a = String(a); b = String(b); }
          switch (e.o) { case 'NEQ': return a !== b; case 'LT': return a < b; case 'LTE': return a <= b; case 'GT': return a > b; case 'GTE': return a >= b; default: return a === b; }
        case 'and': return !!ev(e.a, sc) && !!ev(e.b, sc);
        case 'or': return !!ev(e.a, sc) || !!ev(e.b, sc);
        case 'not': return !ev(e.a, sc);
        case 'sense': a = scene.sense(); return e.s in a ? a[e.s] : 0;
        case 'count': return scene.count(String(ev(e.x, sc)).toUpperCase());
      }
      return 0;
    }
    function fail(err, id) { finish({ err: err, id: id }); }
    function later(ms) { setTimeout(next, ms); }
    function next() {
      if (my !== runId) return;
      var top = stack[stack.length - 1];
      if (!top) { finish({ blocks: nBlocks }); return; }
      if (top.i >= top.list.length) {
        if (top.left !== undefined && --top.left > 0) { top.i = 0; later(0); return; }
        if (top.w) { var go = !!ev(top.w.x, top.scope); if (top.w.until) go = !go; if (go) { if (++steps > 5000) { fail('Program je moc dlouhý (víc než 5000 kroků). Neopakuje se donekonečna?', top.w.id); return; } top.i = 0; later(0); return; } }
        if (top.call) depth--;
        stack.pop(); later(0); return;
      }
      var st = top.list[top.i++], sc = top.scope, v, k;
      if (++steps > 5000) { fail('Program je moc dlouhý (víc než 5000 kroků). Neopakuje se donekonečna?', st.id); return; }
      send({ t: 'step', id: st.id });
      switch (st.op) {
        case 'repeat':
          v = clamp(Math.round(num(ev(st.x, sc), 0)), 0, 200);
          if (v > 0 && st.body.length) stack.push({ list: st.body, i: 0, scope: sc, left: v });
          later(60); return;
        case 'while':
          v = !!ev(st.x, sc); if (st.until) v = !v;
          if (v && st.body.length) stack.push({ list: st.body, i: 0, scope: sc, w: st });
          else if (v) { fail('Opakování nemá uvnitř žádné bloky, točilo by se donekonečna.', st.id); return; }
          later(60); return;
        case 'if':
          for (k = 0; k < st.c.length; k++) if (ev(st.c[k], sc)) { if (st.b[k].length) stack.push({ list: st.b[k], i: 0, scope: sc }); break; }
          if (k === st.c.length && st.els && st.els.length) stack.push({ list: st.els, i: 0, scope: sc });
          later(60); return;
        case 'set': holder(st.n, sc)[st.n] = ev(st.x, sc); later(60); return;
        case 'change': var h = holder(st.n, sc); h[st.n] = num(h[st.n], 0) + num(ev(st.x, sc), 0); later(60); return;
        case 'say': v = ev(st.x, sc); said.push(v); say(v); $('tvStatus').textContent = 'Robot říká: ' + fmtVal(v); later(900); return;
        case 'call':
          var fn = P.fns[st.f];
          if (!fn) { fail('Blok „' + st.f + '“ neexistuje.', st.id); return; }
          if (++depth > 60) { fail('Blok volá sám sebe moc hluboko (víc než 60×). Zastaví se někdy?', st.id); return; }
          var loc = {};
          for (k = 0; k < fn.p.length; k++) loc[fn.p[k]] = k < st.a.length ? ev(st.a[k], sc) : 0;
          stack.push({ list: fn.body, i: 0, scope: loc, call: true });
          later(60); return;
      }
      $('tvStatus').textContent = describe(st, sc);
      exec(st, sc, function (err) {
        if (my !== runId) return;
        if (err) { fail(err, st.id); return; }
        drawSense();
        later(150);   // krátká pauza, aby šlo sledovat, který blok běží
      });
    }
    function exec(st, sc, cb) {
      var J = scene.joints(), k;
      switch (st.op) {
        case 'jointBy': J[st.j - 1] += num(ev(st.x, sc), 0); scene.moveJoints(J, cb); return;
        case 'jointTo': J[st.j - 1] = num(ev(st.x, sc), 0); scene.moveJoints(J, cb); return;
        case 'home': for (k = 0; k < 6; k++) J[k] = 0; scene.moveJoints(J, cb); return;
        case 'open': scene.grip(false, cb); return;
        case 'close': scene.grip(true, cb); return;
        case 'goto': scene.goto(String(ev(st.x, sc)).toUpperCase(), cb); return;
        case 'down': scene.down(cb); return;
        case 'up': scene.up(cb); return;
        case 'wait': scene.wait(clamp(num(ev(st.x, sc), 1), 0, 10), cb); return;
        case 'speed': scene.setSpeed(st.v); setTimeout(function () { cb(null); }, 100); return;
      }
      cb(null);
    }
    function describe(st, sc) {
      var j = st.j ? JOINTS[st.j - 1] : null;
      switch (st.op) {
        case 'jointBy': return 'Otáčím kloub ' + j.n + ' (' + j.name + ') o ' + fmtDeg(num(ev(st.x, sc), 0));
        case 'jointTo': return 'Nastavuji kloub ' + j.n + ' (' + j.name + ') na ' + fmtDeg(num(ev(st.x, sc), 0));
        case 'home': return 'Jedu domů';
        case 'open': return 'Otevírám chapadlo';
        case 'close': return 'Zavírám chapadlo';
        case 'goto': return 'Jedu nad místo ' + String(ev(st.x, sc)).toUpperCase();
        case 'down': return 'Spouštím se dolů';
        case 'up': return 'Zvedám se';
        case 'wait': return 'Čekám ' + String(num(ev(st.x, sc), 1)).replace('.', ',') + ' s';
        case 'speed': return st.v < 45 ? 'Pojedu pomalu' : st.v > 90 ? 'Pojedu rychle' : 'Pojedu normálně';
      }
      return '';
    }
    next();
  }
  function blocksTxt(n) { return n + (n === 1 ? ' blok' : n < 5 ? ' bloky' : ' bloků'); }
  function stopRun() { runId++; running = false; if (scene) scene.stop(); }
  function finish(r) {
    stopRun();
    var my = runId, tries = 0;
    // kostka po puštění ještě padá: počkat, než dopadne
    (function check() {
      if (my !== runId) return;
      if (scene.busy() && tries++ < 30) { setTimeout(check, 50); return; }
      var secs = String(Math.round((Date.now() - t0) / 100) / 10).replace('.', ','), out;
      drawSense();
      if (r.err) { out = { ok: false, msg: r.err, id: r.id }; big('Ups!', r.err, 'bad'); }
      else if (r.stop) out = { ok: false, msg: r.msg };
      else {
        var W = scene.world(); W.said = said;
        var res = level.check(W, scene.initial());
        if (res === true) {
          var n = num(r.blocks, 99), st = LV.stars(level, n), stars = '⭐⭐⭐'.slice(0, st);
          out = { ok: true, stars: st, level: level.id, msg: 'Splněno! ' + stars + ' Čas ' + secs + ' s, bloků ' + n + (st < 3 ? '. Na tři hvězdičky stačí ' + blocksTxt(level.par) + '.' : '.') };
          big('Splněno! ' + stars, 'Čas ' + secs + ' s · bloků ' + n, 'good');
        } else out = { ok: false, msg: res || 'Úkol zatím není splněný. Zkus to znovu!' };
      }
      $('tvStatus').textContent = out.msg;
      out.t = 'end'; send(out);
    })();
  }

  function drawJoints(J) {
    var h = '';
    for (var i = 0; i < 6; i++) {
      var j = JOINTS[i];
      h += '<div class="jchip"><span class="jdot" style="background:' + j.color + ';color:' + (j.dark ? '#222' : '#fff') + '">' + j.n + '</span>' + j.name + ' <b>' + fmtDeg(J[i]) + '</b></div>';
    }
    $('tvJoints').innerHTML = h;
  }
  function big(title, text, cls) {
    var e = $('tvBig'); e.className = 'big ' + (cls || '');
    e.innerHTML = '<div class="bigT">' + esc(title) + '</div><div class="bigX">' + esc(text) + '</div>';
    clearTimeout(big.t); if (cls !== 'bad' || scene) big.t = setTimeout(hideBig, 6000);
  }
  function hideBig() { $('tvBig').className = 'big hidden'; }

  return { start: start };
})();
