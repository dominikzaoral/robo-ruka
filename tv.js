/* Robo-ruka – televize: 3D scéna, spojení s tabletem, provádění programu (ES5)
   Autor: KSWDZA_AI, 20.12.2026 */
var TV = (function () {
  var peer, conn = null, code, scene, idTries = 0;
  var running = false, runId = 0, mission = MISSIONS[0], hint = -1, t0 = 0, lastJ = { at: 0, t: 0 };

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
    scene = RobotScene.create($('tvStage'), { autoScale: true, look: look, cam: cam });
    window.rrScene = scene;   // pro ladění v konzoli
    // úhly kloubů dole: nejvýš 10× za sekundu (slabá TV), poslední stav se vykreslí vždy
    scene.onChange = function (J) {
      var now = Date.now(); clearTimeout(lastJ.t);
      if (now - lastJ.at > 100) { lastJ.at = now; drawJoints(J); } else lastJ.t = setTimeout(function () { drawJoints(J); }, 120);
    };
    scene.onFps = function (f, s) { $('tvFps').textContent = f + ' FPS' + (s < 1 ? ' · ' + Math.round(s * 100) + ' %' : ''); };
    drawJoints(scene.joints());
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
      $('tvMissionTitle').textContent = mission.title;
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
  function sendState() { send({ t: 'state', mission: mission.title, running: running, hints: mission.hints.length, look: scene ? scene.look : '' }); }

  function onData(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'run') return run(m.prog);
    if (m.t === 'stop') { if (running) finish({ msg: 'Program zastaven.', stop: true }); return; }
    if (m.t === 'reset') { stopRun(); scene.reset(); hideBig(); $('tvStatus').textContent = 'Rameno je zpátky doma.'; return; }
    if (m.t === 'cam' && typeof m.dir === 'string') return scene.cam(m.dir);
    if (m.t === 'hint') { hint = (hint + 1) % mission.hints.length; showHint(); }
    if (m.t === 'look' && typeof m.look === 'string') setLook(m.look);
  }
  function showHint() {
    var h = mission.hints[hint];
    $('tvHint').textContent = 'Nápověda ' + (hint + 1) + '/' + mission.hints.length + ': ' + h;
    send({ t: 'hint', i: hint, n: mission.hints.length, text: h });
  }

  // ---- provádění programu ----
  var OPS = { jointBy: 1, jointTo: 1, home: 1, open: 1, close: 1, wait: 1, speed: 1, repeat: 1 };
  function clean(list, depth) {   // program z tabletu se kontroluje, než se provede
    if (!(list instanceof Array) || depth > 8) return [];
    var out = [];
    for (var i = 0; i < list.length && i < 200; i++) {
      var s = list[i];
      if (!s || !OPS[s.op]) continue;
      var c = { op: s.op, id: typeof s.id === 'string' ? s.id.slice(0, 40) : '' };
      if (s.op === 'jointBy' || s.op === 'jointTo') { c.j = clamp(Math.round(num(s.j, 1)), 1, 6); c.deg = clamp(num(s.deg, 0), -720, 720); }
      if (s.op === 'wait') c.s = clamp(num(s.s, 1), 0, 10);
      if (s.op === 'speed') c.v = clamp(num(s.v, 60), 10, 200);
      if (s.op === 'repeat') { c.n = clamp(Math.round(num(s.n, 1)), 0, 50); c.body = clean(s.body, depth + 1); }
      out.push(c);
    }
    return out;
  }
  function countBlocks(list) { var n = 0; for (var i = 0; i < list.length; i++) { n++; if (list[i].body) n += countBlocks(list[i].body); } return n; }

  function run(raw) {
    stopRun(); hideBig();
    var prog = clean(raw, 0);
    scene.reset();
    if (!prog.length) { $('tvStatus').textContent = 'Program je prázdný.'; send({ t: 'end', ok: false, msg: 'Program je prázdný. Připoj bloky pod „Když spustím“.' }); return; }
    running = true; var my = ++runId; t0 = Date.now();
    var blocks = countBlocks(prog), steps = 0;
    var stack = [{ list: prog, i: 0, left: 1 }];
    send({ t: 'running' });
    function next() {
      if (my !== runId) return;
      var top = stack[stack.length - 1];
      if (!top) { finish({ blocks: blocks }); return; }
      if (top.i >= top.list.length) {
        if (--top.left > 0) top.i = 0; else stack.pop();
        next(); return;
      }
      var st = top.list[top.i++];
      if (st.op === 'repeat') { if (st.n > 0 && st.body.length) stack.push({ list: st.body, i: 0, left: st.n }); next(); return; }
      if (++steps > 1000) { finish({ err: 'Program je moc dlouhý (víc než 1000 kroků).', id: st.id }); return; }
      send({ t: 'step', id: st.id });
      $('tvStatus').textContent = describe(st);
      exec(st, function (err) {
        if (my !== runId) return;
        if (err) { finish({ err: err, id: st.id }); return; }
        setTimeout(next, 150);   // krátká pauza, aby šlo sledovat, který blok běží
      });
    }
    next();
  }
  function exec(st, cb) {
    var J = scene.joints(), k;
    if (st.op === 'jointBy') { J[st.j - 1] += st.deg; scene.moveJoints(J, cb); }
    else if (st.op === 'jointTo') { J[st.j - 1] = st.deg; scene.moveJoints(J, cb); }
    else if (st.op === 'home') { for (k = 0; k < 6; k++) J[k] = 0; scene.moveJoints(J, cb); }
    else if (st.op === 'open') scene.grip(false, cb);
    else if (st.op === 'close') scene.grip(true, cb);
    else if (st.op === 'wait') scene.wait(st.s, cb);
    else if (st.op === 'speed') { scene.setSpeed(st.v); setTimeout(function () { cb(null); }, 100); }
    else cb(null);
  }
  function describe(st) {
    var j = st.j ? JOINTS[st.j - 1] : null;
    switch (st.op) {
      case 'jointBy': return 'Otáčím kloub ' + j.n + ' (' + j.name + ') o ' + fmtDeg(st.deg);
      case 'jointTo': return 'Nastavuji kloub ' + j.n + ' (' + j.name + ') na ' + fmtDeg(st.deg);
      case 'home': return 'Jedu domů';
      case 'open': return 'Otevírám chapadlo';
      case 'close': return 'Zavírám chapadlo';
      case 'wait': return 'Čekám ' + String(st.s).replace('.', ',') + ' s';
      case 'speed': return st.v < 45 ? 'Pojedu pomalu' : st.v > 90 ? 'Pojedu rychle' : 'Pojedu normálně';
    }
    return '';
  }
  function stopRun() { runId++; running = false; if (scene) scene.stop(); }
  function finish(r) {
    stopRun();
    var s = scene.cubeState(), secs = Math.round((Date.now() - t0) / 100) / 10;
    var out;
    if (r.err) { out = { ok: false, msg: r.err, id: r.id }; big('Ups!', r.err, 'bad'); }
    else if (r.stop) out = { ok: false, msg: r.msg };
    else if (s.onPad) {
      out = { ok: true, msg: 'Splněno! Kostka je na zeleném poli. Čas ' + String(secs).replace('.', ',') + ' s, bloků ' + r.blocks + '.' };
      big('Splněno!', 'Čas ' + String(secs).replace('.', ',') + ' s · bloků ' + r.blocks, 'good');
    }
    else if (s.held) out = { ok: false, msg: 'Program doběhl, ale kostka je pořád v chapadle.' };
    else if (s.moved) out = { ok: false, msg: 'Kostka není na zeleném poli. Zkus to znovu!' };
    else out = { ok: false, msg: 'Program doběhl. Kostka se ani nehnula.' };
    $('tvStatus').textContent = out.msg;
    out.t = 'end'; send(out);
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
