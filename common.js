/* Robo-ruka – společné funkce (ES5, běží i ve starém prohlížeči televize)
   Autor: KSWDZA_AI, 20.12.2026 */
var APP = { PREFIX: 'robo-ruka-', VER: '0.11', KEY_TV: 'robo-ruka-tv-code', KEY_JOIN: 'robo-ruka-join', KEY_PROG: 'robo-ruka-prog', KEY_LOOK: 'robo-ruka-look' };

// klouby: barva kroužku na rameni = barva v blocích
var JOINTS = [
  { n: 1, name: 'základna', color: '#e53935', dark: false, min: -170, max: 170 },
  { n: 2, name: 'rameno', color: '#fdd835', dark: true, min: -80, max: 110 },
  { n: 3, name: 'loket', color: '#43a047', dark: false, min: -110, max: 150 },
  { n: 4, name: 'předloktí', color: '#1e63d6', dark: false, min: -180, max: 180 },
  { n: 5, name: 'zápěstí', color: '#8e44ad', dark: false, min: -120, max: 120 },
  { n: 6, name: 'příruba', color: '#f5f5f5', dark: true, min: -350, max: 350 }
];

var MISSIONS = [
  {
    title: 'Přenes kostku na zelené pole',
    hints: [
      'Kostka leží přímo před robotem. Nejdřív otevři chapadlo.',
      'Chapadlo se dostane ke kostce, když nastavíš kloub 2 na 45°, kloub 3 na 45° a kloub 5 na −90°.',
      'Pak chapadlo zavři a zvedni rameno: kloub 2 nastav na 0°.',
      'Zelené pole je o 90° doleva. Otoč kloub 1 o 90°, sjeď dolů (kloub 2 na 45°) a chapadlo otevři.'
    ]
  }
];

function $(id) { return document.getElementById(id); }
function show(id, on) { var e = $(id); if (e) { if (on === false) e.classList.add('hidden'); else e.classList.remove('hidden'); } }
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function num(v, def) { v = +v; return isFinite(v) ? v : def; }
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* soukromý režim */ } }
function randomCode() { var a = 'ABCDEFHJKLMNPRSTUVXYZ', s = ''; for (var i = 0; i < 4; i++) s += a.charAt(Math.floor(Math.random() * a.length)); return s; }
function fmtDeg(v) { v = Math.round(v); return (v < 0 ? '−' + (-v) : '' + v) + '°'; }

// knihovny se načítají až podle role (televize nepotřebuje Blockly, tablet nepotřebuje three.js)
var LIBS = {
  peer: ['https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js', 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'],
  qr: ['https://unpkg.com/qrcode-generator@1.4.4/qrcode.js', 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js'],
  three: ['https://unpkg.com/three@0.110.0/build/three.min.js', 'https://cdn.jsdelivr.net/npm/three@0.110.0/build/three.min.js'],
  blockly: ['https://unpkg.com/blockly@11.2.1/blockly_compressed.js', 'https://cdn.jsdelivr.net/npm/blockly@11.2.1/blockly_compressed.js'],
  blocklyCs: ['https://unpkg.com/blockly@11.2.1/msg/cs.js', 'https://cdn.jsdelivr.net/npm/blockly@11.2.1/msg/cs.js']
};
function loadLib(name, cb) {
  var urls = LIBS[name], i = 0;
  (function next() {
    if (i >= urls.length) { cb(false); return; }
    var s = document.createElement('script');
    s.src = urls[i++];
    s.onload = function () { cb(true); };
    s.onerror = function () { if (s.parentNode) s.parentNode.removeChild(s); next(); };
    document.head.appendChild(s);
  })();
}
function loadLibs(names, cb) {
  var res = {}, i = 0;
  (function next() {
    if (i >= names.length) { cb(res); return; }
    var n = names[i++];
    loadLib(n, function (ok) { res[n] = ok; next(); });
  })();
}
function hasWebGL() {
  try { var c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'))); } catch (e) { return false; }
}
function hasES2015() {
  try { new Function('class A {}; let x = () => 1; const y = `a${x()}`; return y;')(); return true; } catch (e) { return false; }
}
function joinUrl(code) { return location.origin + location.pathname + '?j=' + code; }

// úvodní obrazovka: ovladač televize umí jen šipky a OK, proto se tlačítka přepínají šipkami
function homeInit() {
  var q = location.search;
  var m = /[?&]j=([A-Za-z]{4})/.exec(q);
  if (/[?&]tv\b/.test(q)) return TV.start();
  if (/[?&]test\b/.test(q)) return TVTest.start();
  if (m) {
    if (typeof Tablet === 'undefined') { show('home'); $('homeMsg').textContent = 'Tento prohlížeč je na tablet moc starý.'; return; }
    return Tablet.start(m[1].toUpperCase());
  }
  show('home');
  $('btnTv').onclick = function () { TV.start(); };
  $('btnTest').onclick = function () { TVTest.start(); };
  $('btnTab').onclick = function () {
    if (!hasES2015()) { $('homeMsg').textContent = 'Tento prohlížeč je na tablet moc starý.'; return; }
    show('joinBox'); $('joinCode').value = lsGet(APP.KEY_JOIN) || ''; $('joinCode').focus();
  };
  $('btnJoin').onclick = function () {
    var c = $('joinCode').value.trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(c)) { $('homeMsg').textContent = 'Kód má 4 písmena. Najdeš ho na televizi.'; return; }
    Tablet.start(c);
  };
  $('joinCode').onkeydown = function (e) { if (e.keyCode === 13) $('btnJoin').click(); };
  var btns = [$('btnTv'), $('btnTab'), $('btnTest')];
  btns[0].focus();
  document.addEventListener('keydown', function (e) {
    if ($('home').classList.contains('hidden')) return;
    var i = btns.indexOf(document.activeElement);
    if (e.keyCode === 40 || e.keyCode === 39) { btns[(i + 1) % btns.length].focus(); e.preventDefault(); }
    if (e.keyCode === 38 || e.keyCode === 37) { btns[(i + btns.length - 1) % btns.length].focus(); e.preventDefault(); }
  });
}
window.addEventListener('DOMContentLoaded', homeInit);
