/* Robo-ruka – Test televize: co prohlížeč televize umí (ES5)
   Autor: KSWDZA_AI, 20.12.2026 */
var TVTest = (function () {
  var rows = {}, keys = [];

  function row(id, name, val, ok) {
    rows[id] = { name: name, val: val, ok: ok };
    var h = '', order = ['ua', 'scr', 'es6', 'ls', 'gl', 'rtc', 'net', 'dc', 'fps', 'keys'];
    for (var i = 0; i < order.length; i++) {
      var r = rows[order[i]]; if (!r) continue;
      var cls = r.ok === true ? 'ok' : r.ok === false ? 'bad' : 'wait';
      h += '<tr class="' + cls + '"><td class="st"><span></span></td><td>' + esc(r.name) + '</td><td>' + esc(r.val) + '</td></tr>';
    }
    $('testRows').innerHTML = h;
  }

  function start() {
    show('home', false); show('test');
    row('ua', 'Prohlížeč', navigator.userAgent, null);
    row('scr', 'Obrazovka', 'okno ' + window.innerWidth + '×' + window.innerHeight + ', displej ' + screen.width + '×' + screen.height + ', poměr pixelů ' + (window.devicePixelRatio || 1), null);
    var es6 = hasES2015();
    row('es6', 'Moderní JavaScript (ES2015)', es6 ? 'ano' : 'ne – PeerJS a tablet nepoběží', es6);
    var ls = false; try { localStorage.setItem('robo-ruka-test', '1'); ls = localStorage.getItem('robo-ruka-test') === '1'; } catch (e) { ls = false; }
    row('ls', 'Paměť prohlížeče (localStorage)', ls ? 'ano' : 'ne – televize si nezapamatuje kód', ls);
    testGL();
    var rtc = !!(window.RTCPeerConnection || window.webkitRTCPeerConnection);
    var dc = false;
    if (rtc) { try { var pc = new (window.RTCPeerConnection || window.webkitRTCPeerConnection)({ iceServers: [] }); pc.createDataChannel('x'); pc.close(); dc = true; } catch (e) { dc = false; } }
    row('rtc', 'WebRTC (spojení s tabletem)', !rtc ? 'ne – spojení přes PeerJS nepůjde' : dc ? 'ano, datový kanál ano' : 'ano, ale datový kanál ne', rtc && dc);
    row('keys', 'Ovladač', 'zmáčkni šipky, OK a +/−', null);
    document.addEventListener('keydown', function (e) {
      var k = e.key || '?'; keys.push(k + ' (' + e.keyCode + ')'); if (keys.length > 6) keys.shift();
      row('keys', 'Ovladač', keys.join(', '), true);
      if (e.keyCode >= 37 && e.keyCode <= 40) e.preventDefault();
    });
    if (es6 && rtc && dc) testNet(); else { row('net', 'Síť PeerJS', 'přeskočeno', false); }
  }

  function testGL() {
    var c = document.createElement('canvas'), gl = null;
    try { gl = c.getContext('webgl') || c.getContext('experimental-webgl'); } catch (e) { gl = null; }
    if (!gl) { row('gl', '3D grafika (WebGL)', 'ne – 3D scéna nepoběží', false); row('fps', 'Plynulost 3D', 'přeskočeno', false); return; }
    var info = '', ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) info = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL); else info = gl.getParameter(gl.RENDERER);
    row('gl', '3D grafika (WebGL)', 'ano – ' + info + ', max. textura ' + gl.getParameter(gl.MAX_TEXTURE_SIZE), true);
    row('fps', 'Plynulost 3D', 'načítám three.js…', null);
    loadLibs(['three'], function (r) {
      if (!r.three) { row('fps', 'Plynulost 3D', 'nenačetla se knihovna three.js', false); return; }
      var sc;
      try { sc = RobotScene.create($('testStage'), {}); } catch (e) { row('fps', 'Plynulost 3D', 'chyba: ' + e.message, false); return; }
      // 10 s pohybu v plném rozlišení, pak 5 s v polovičním
      var samples = [], half = [];
      sc.spin = true;
      sc.onFps = function (f) { (sc.scale < 1 ? half : samples).push(f); row('fps', 'Plynulost 3D', 'měřím… ' + f + ' FPS', null); };
      function wave(i) {
        var J = [i % 2 ? 60 : -60, i % 2 ? 30 : 10, i % 2 ? 60 : 20, i % 2 ? 90 : -90, i % 2 ? -60 : 30, 0];
        sc.moveJoints(J, function () { if (samples.length + half.length < 15) wave(i + 1); });
      }
      sc.setSpeed(90); wave(0);
      setTimeout(function () { sc.scale = 0.5; sc.resize(); }, 10500);
      setTimeout(function () {
        sc.spin = false; sc.onFps = null; sc.stop();
        var avg = function (a) { var s = 0; for (var i = 1; i < a.length; i++) s += a[i]; return a.length > 1 ? Math.round(s / (a.length - 1)) : (a[0] || 0); };
        var full = avg(samples), low = avg(half);
        var ok = full >= 24 ? true : low >= 24 ? null : false;
        row('fps', 'Plynulost 3D', 'plné rozlišení ' + full + ' FPS, poloviční ' + low + ' FPS' + (full >= 24 ? ' – plynulé' : low >= 24 ? ' – stačí snížit rozlišení' : ' – trhané'), ok);
      }, 16000);
    });
  }

  function testNet() {
    row('net', 'Síť PeerJS', 'načítám…', null);
    loadLibs(['peer'], function (r) {
      if (!r.peer || typeof Peer === 'undefined') { row('net', 'Síť PeerJS', 'nenačetla se knihovna', false); return; }
      var a, b, done = false;
      var fail = setTimeout(function () { if (!done) { row('dc', 'Zkušební zpráva', 'nedošla do 15 s', false); cleanup(); } }, 15000);
      function cleanup() { done = true; clearTimeout(fail); setTimeout(function () { try { a.destroy(); b.destroy(); } catch (e) { /* nic */ } }, 500); }
      try {
        a = new Peer();
        a.on('error', function (e) { row('net', 'Síť PeerJS', 'chyba: ' + e.type, false); cleanup(); });
        a.on('open', function (id) {
          row('net', 'Síť PeerJS', 'připojeno', true);
          row('dc', 'Zkušební zpráva', 'posílám…', null);
          b = new Peer();
          b.on('open', function () {
            var c = b.connect(id, { reliable: true });
            c.on('open', function () { c.send({ t: 'ping', at: Date.now() }); });
          });
          a.on('connection', function (c) {
            c.on('data', function (m) { row('dc', 'Zkušební zpráva', 'došla za ' + (Date.now() - m.at) + ' ms', true); cleanup(); });
          });
        });
      } catch (e) { row('net', 'Síť PeerJS', 'chyba: ' + e.message, false); }
    });
  }

  return { start: start };
})();
