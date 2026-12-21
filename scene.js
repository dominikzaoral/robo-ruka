/* Robo-ruka – 3D scéna: rameno, stůl, kostky, balónky, pohyb, kolize a senzory (ES5 + three.js r110)
   Autor: KSWDZA_AI, 20.12.2026

   Klouby (úhly ve stupních, 0 = poloha „domů“):
   1 základna  rotace kolem svislé osy (+ = doleva při pohledu shora)
   2 rameno    náklon dopředu (+)
   3 loket     předloktí dolů (+)
   4 předloktí rotace kolem osy předloktí
   5 zápěstí   náklon chapadla
   6 příruba   rotace chapadla
   Rozměry: rameno 1,0 (rameno v ose 0,15 od středu, výška 0,7), předloktí 0,9, chapadlo 0,36 k bodu úchopu.
   Chapadlo míří svisle dolů, když J2 + J3 + J5 = 0. */
var RobotScene = (function () {
  var D2R = Math.PI / 180;
  var GAP_OPEN = 0.16, GAP_EMPTY = 0.03;
  var SH = { x: 0.15, y: 0.7 }, L1 = 1.0, L2 = 0.9, TOOL = 0.36;   // geometrie pro inverzní kinematiku
  var CARRY = 0.9;                                                   // výška bodu úchopu při přejezdu
  var TV_UA = /SMART-TV|SmartTV|Tizen|Web0S|webOS|NetCast|BRAVIA|HbbTV|AFT[A-Z]|CrKey|Android TV|GoogleTV/i;

  function create(host, opt) {
    opt = opt || {};
    var T = THREE;
    var isTV = TV_UA.test(navigator.userAgent);
    // ostré vykreslení i na televizi (okno 1280×720 při poměru 1,5 = plné HD); pomalá TV si rozlišení sníží sama (autoScale)
    var renderer = new T.WebGLRenderer({ antialias: true });
    var pr = Math.min(window.devicePixelRatio || 1, isTV ? 2 : 1.5);
    renderer.setPixelRatio(pr);
    var minScale = 0.5 / pr;   // nejméně polovina CSS rozlišení, jako dřív
    host.appendChild(renderer.domElement);
    var scene = new T.Scene();
    var camera = new T.PerspectiveCamera(38, 16 / 9, 0.1, 60);
    var W = RobotLooks.build(T, scene, renderer, opt.look);
    var robot = W.robot, j1 = W.j1, j2 = W.j2, j3 = W.j3, j4 = W.j4, j5 = W.j5, j6 = W.j6;
    var fingerA = W.fingerA, fingerB = W.fingerB, grip = W.grip, aim = W.aim;

    // stav
    var J = [0, 0, 0, 0, 0, 0], gap = GAP_OPEN, held = null, speed = 60;
    var anim = null, fall = null, dirty = true, stopped = false;
    var level = opt.level || LEVELS0(), cubes = [], balloons = [], places = [], popping = [], initial = {};
    var api = { onChange: null, onPop: null, fps: 0, timeScale: 1, scale: 1, autoScale: !!opt.autoScale, look: W.look };
    function LEVELS0() { return typeof LV !== 'undefined' ? LV.LEVELS[2] : { places: [], setup: function () { return {}; } }; }

    function applyJoints() {
      j1.rotation.y = J[0] * D2R; j2.rotation.z = -J[1] * D2R; j3.rotation.z = -J[2] * D2R;
      j4.rotation.x = J[3] * D2R; j5.rotation.z = -J[4] * D2R; j6.rotation.y = J[5] * D2R;
      fingerA.position.z = gap; fingerB.position.z = -gap;
      robot.updateMatrixWorld(true);
      var p = world(grip, 0, 0, 0); aim.position.set(p.x, 0.008, p.z);
      W.updateShadows(cubes);
      popBalloons();
      dirty = true;
      if (api.onChange) api.onChange(J.slice(), !!held);
    }
    var tmp = new T.Vector3();
    function world(obj, x, y, z) { tmp.set(x, y, z); return obj.localToWorld(tmp).clone(); }

    // ---- svět úrovně ----
    function clearWorld() {
      var i;
      for (i = 0; i < cubes.length; i++) { cubes[i].mesh.parent.remove(cubes[i].mesh); scene.remove(cubes[i].mesh.shadow); }
      for (i = 0; i < balloons.length; i++) scene.remove(balloons[i].mesh);
      for (i = 0; i < places.length; i++) scene.remove(places[i]);
      cubes = []; balloons = []; places = []; popping = [];
    }
    function placePos(p) { var a = PLACES[p] * D2R; return { x: PLACE_R * Math.cos(a), z: -PLACE_R * Math.sin(a) }; }
    function buildWorld() {
      clearWorld();
      initial = level.setup ? level.setup(Math.random) || {} : {};
      var i, ps = level.places || [], pc = level.colors || {};
      for (i = 0; i < ps.length; i++) {
        var m = W.makePlace(ps[i], pc[ps[i]] ? COLORS[pc[ps[i]]].hex : null, level.target === ps[i], PLACES[ps[i]]);
        var pp = placePos(ps[i]); m.position.x = pp.x; m.position.z = pp.z; places.push(m);
      }
      var tops = {};
      var cs = initial.cubes || [];
      for (i = 0; i < cs.length; i++) {
        var c = cs[i], q = placePos(c.p), y0 = tops[c.p] || 0;
        var cm = W.makeCube(c.s, COLORS[c.c] ? COLORS[c.c].hex : '#ff8a1a');
        cm.position.set(q.x, y0 + c.s / 2, q.z); cm.rotation.y = PLACES[c.p] * D2R; scene.add(cm);
        cubes.push({ mesh: cm, size: c.s, color: COLORS[c.c] ? c.c : 'orange', weight: c.w });
        tops[c.p] = y0 + c.s;
      }
      var bs = initial.balloons || [], cols = ['#e53935', '#f5c400', '#1e63d6', '#2bb34a', '#ff8a1a', '#8e44ad'];
      for (i = 0; i < bs.length; i++) {
        var pos = poseGrip(bs[i].pose), bm = W.makeBalloon(cols[i % cols.length]);
        bm.position.copy(pos); balloons.push({ mesh: bm, pos: pos, popped: false });
      }
    }
    // kam dosáhne bod úchopu v dané poloze kloubů
    function poseGrip(pose) {
      var save = J.slice(); J = pose.slice(); while (J.length < 6) J.push(0);
      j1.rotation.y = J[0] * D2R; j2.rotation.z = -J[1] * D2R; j3.rotation.z = -J[2] * D2R;
      j4.rotation.x = J[3] * D2R; j5.rotation.z = -J[4] * D2R; j6.rotation.y = J[5] * D2R;
      robot.updateMatrixWorld(true);
      var p = world(grip, 0, 0, 0);
      J = save; return p;
    }
    function popBalloons() {
      if (!balloons.length) return;
      var pts = [world(grip, 0, 0, 0), world(j6, 0, 0, 0), world(j5, 0, 0, 0)];
      for (var i = 0; i < balloons.length; i++) {
        var b = balloons[i]; if (b.popped) continue;
        for (var k = 0; k < pts.length; k++) if (pts[k].distanceTo(b.pos) < 0.15) { b.popped = true; b.t = 0; popping.push(b); if (api.onPop) api.onPop(); break; }
      }
    }

    // ---- kolize ----
    function checkPoints() {
      return [
        world(j3, 0, 0, 0), world(j5, 0, 0, 0), world(j6, 0, -0.06, 0.2), world(j6, 0, -0.06, -0.2),
        world(j6, 0.04, -0.32, gap), world(j6, -0.04, -0.32, gap), world(j6, 0.04, -0.32, -gap), world(j6, -0.04, -0.32, -gap),
        world(j6, 0, -0.2, gap), world(j6, 0, -0.2, -gap), world(j6, 0, -0.06, 0)
      ];
    }
    function inside(c, p, m) {
      c.mesh.updateMatrixWorld(true);
      var l = c.mesh.worldToLocal(p.clone()), h = c.size / 2 - m;
      return Math.abs(l.x) < h && Math.abs(l.y) < h && Math.abs(l.z) < h;
    }
    // kostky, kolem kterých je chapadlo na začátku pohybu (odjezd od nich není náraz)
    function around() {
      var g = world(grip, 0, 0, 0), a = [];
      for (var i = 0; i < cubes.length; i++) {
        var c = cubes[i]; if (c === held) continue;
        c.mesh.updateMatrixWorld(true);
        var l = c.mesh.worldToLocal(g.clone()), h = c.size / 2;
        if (Math.abs(l.x) < h + 0.02 && Math.abs(l.y) < h + 0.12 && Math.abs(l.z) < h + 0.02) a.push(c);
      }
      return a;
    }
    // ---- rameno jako těleso: předloktí, zápěstí, chapadlo a zadek lokte proti ramenní páce, základně, stolu a kostkám ----
    // hrubé tvary podle vzhledu (W.body); M = tolerance, lehký dotek projde
    var BODY = W.body, M = 0.03, lp = new T.Vector3();
    function local(obj, p) { lp.copy(p); return obj.worldToLocal(lp); }
    function bodyPoints() {
      var a = [], i;
      for (i = 0; i < BODY.fore.length; i++) a.push([world(j4, BODY.fore[i], 0, 0), BODY.foreR, 'p']);
      for (i = 0; i < BODY.wrist.length; i++) a.push([world(j4, BODY.wrist[i][0], 0, BODY.wrist[i][1]), BODY.wrist[i][2], 'p']);
      a.push([world(j5, 0, 0, 0), 0.07, 'p'], [world(j5, 0, -0.06, 0), 0.065, 'p']);
      for (i = 0; i < BODY.back.length; i++) a.push([world(j3, BODY.back[i][0], 0, 0), BODY.back[i][1], 'l']);
      a.push([world(j6, 0, -0.055, 0.17), 0.035, 'c'], [world(j6, 0, -0.055, -0.17), 0.035, 'c'], [world(j6, 0, -0.055, 0), 0.05, 'c'],
        [world(j6, 0, -0.13, 0), 0.04, 't'], [world(grip, 0, 0, 0), 0.04, 't'], [world(j6, 0, -0.2, gap), 0.04, 't'], [world(j6, 0, -0.2, -gap), 0.04, 't']);   // t: prostor mezi prsty (kostka tam při úchopu patří)
      return a;
    }
    function inArm(p, r) {   // ramenní páka v souřadnicích kloubu 2 (bez horního konce u lokte)
      var l = local(j2, p); if (l.y < -0.2 || l.y > 0.86) return false;
      var hw = BODY.arm0 - (BODY.arm0 - BODY.arm1) * Math.max(0, Math.min(1, l.y));
      return Math.abs(l.x) < hw + r - M && Math.abs(l.z) < BODY.armZ + r - M;
    }
    function inBase(p, r) {   // podstavec, karusel a ramenní kloub
      if (p.y < 0.2) return Math.sqrt(p.x * p.x + p.z * p.z) < 0.3 + r - M;
      var l = local(j1, p);
      if (l.y < BODY.baseTop + r - M && l.x > BODY.baseX0 - r + M && l.x < BODY.baseX1 + r - M && Math.abs(l.z) < BODY.baseZ + r - M) return true;
      var dx = l.x - 0.15, dy = l.y - 0.5;
      return Math.sqrt(dx * dx + dy * dy) < BODY.shR + r - M && Math.abs(l.z) < BODY.shR + r - M;
    }
    function bodyHit() {
      var pts = bodyPoints(), i, k, p, r, l, w = BODY.wbox;
      for (i = 0; i < pts.length; i++) {
        p = pts[i][0]; r = pts[i][1];
        var typ = pts[i][2], tool = typ === 'c' || typ === 't';
        if (inArm(p, r)) return tool ? 'Bum! Chapadlo narazilo do ramene.' : pts[i][2] === 'l' ? 'Bum! Zadní část lokte narazila do ramene. Zkus kloub 3 (loket) otočit méně.' : 'Bum! Rameno narazilo samo do sebe: předloktí do ramene. Zkus kloub 3 (loket) otočit méně.';
        if (inBase(p, r)) return 'Bum! Rameno narazilo do vlastní základny.';
        if (typ === 't') { l = local(j4, p); if (l.x > 0.03 && l.x < w[0] && Math.sqrt(l.y * l.y + l.z * l.z) < BODY.foreR + r - M) return 'Bum! Chapadlo narazilo do předloktí. Zkus kloub 5 (zápěstí) otočit méně.'; continue; }
        if (p.y < r - 0.02 && !tool) return 'Bum! Rameno narazilo do stolu.';
        if (typ === 'c') {
          l = local(j4, p);
          if (l.x > w[0] - r + M && l.x < w[1] + r - M && Math.abs(l.y) < w[2] + r - M && Math.abs(l.z) < w[3] + r - M) return 'Bum! Chapadlo narazilo do zápěstí. Zkus kloub 5 (zápěstí) otočit méně.';
          if (l.x > 0.03 && l.x < w[0] && Math.sqrt(l.y * l.y + l.z * l.z) < BODY.foreR + r - M) return 'Bum! Chapadlo narazilo do předloktí. Zkus kloub 5 (zápěstí) otočit méně.';
        }
        for (k = 0; k < cubes.length; k++) {
          var c = cubes[k]; if (c === held || (typ === 'c' && ignore.indexOf(c) >= 0)) continue;
          if (inside(c, p, -(r - 0.02))) return 'Bum! Rameno narazilo do kostky.';
        }
      }
      if (held) {   // kostka v chapadle proti robotu
        var hp = new T.Vector3(), hs = held.size / 2; held.mesh.getWorldPosition(hp);
        if (inArm(hp, hs) || inBase(hp, hs)) return 'Bum! Kostka v chapadle narazila do robota.';
        for (i = 0; i < 8; i++) {   // rohy kostky
          p = world(held.mesh, (i & 1 ? 1 : -1) * hs, (i & 2 ? 1 : -1) * hs, (i & 4 ? 1 : -1) * hs);
          if (inArm(p, 0.02) || inBase(p, 0.02)) return 'Bum! Kostka v chapadle narazila do robota.';
        }
      }
      return null;
    }
    var ignore = [];
    function collision() {
      var pts = checkPoints(), i, k, self = bodyHit();
      if (self) return self;
      for (i = 0; i < pts.length; i++) if (pts[i].y < 0.0) return 'Bum! Chapadlo narazilo do stolu.';
      if (held) {
        var hp = new T.Vector3(); held.mesh.getWorldPosition(hp);
        for (i = 0; i < 8; i++) {
          var cn = world(held.mesh, (i & 1 ? 1 : -1) * held.size / 2, (i & 2 ? 1 : -1) * held.size / 2, (i & 4 ? 1 : -1) * held.size / 2);
          if (cn.y < -0.01) return 'Bum! Kostka narazila do stolu.';
        }
        for (k = 0; k < cubes.length; k++) {
          var o = cubes[k]; if (o === held) continue;
          var op = o.mesh.position, d = (o.size + held.size) / 2 - 0.02;
          if (Math.abs(op.x - hp.x) < d && Math.abs(op.y - hp.y) < d && Math.abs(op.z - hp.z) < d) return 'Bum! Kostka narazila do jiné kostky.';
        }
      }
      for (k = 0; k < cubes.length; k++) {
        var c = cubes[k]; if (c === held || ignore.indexOf(c) >= 0) continue;
        for (i = 4; i < pts.length; i++) if (inside(c, pts[i], 0.01)) return 'Bum! Chapadlo narazilo do kostky.';
      }
      return null;
    }

    function limitError(j, v) {
      var d = JOINTS[j];
      if (v < d.min - 0.001 || v > d.max + 0.001) return 'Kloub ' + d.n + ' (' + d.name + ') umí jen od ' + fmtDeg(d.min) + ' do ' + fmtDeg(d.max) + '. Chtěl jsi ' + fmtDeg(v) + '.';
      return null;
    }

    // ---- pohyb kloubů: všechny měněné klouby dojedou najednou ----
    api.moveJoints = function (target, cb) {
      for (var k = 0; k < 6; k++) { if (!isFinite(target[k])) target[k] = J[k]; var e = limitError(k, target[k]); if (e) { done(cb, e); return; } }
      var from = J.slice(), maxd = 0;
      for (k = 0; k < 6; k++) maxd = Math.max(maxd, Math.abs(target[k] - from[k]));
      var dur = Math.max(maxd / speed, 0.05), t = 0;
      ignore = around();
      start(function (dt) {
        t = Math.min(t + dt, dur);
        var f = t / dur; f = f * f * (3 - 2 * f);   // plynulý rozjezd a dojezd
        var save = J.slice();
        for (var i = 0; i < 6; i++) J[i] = from[i] + (target[i] - from[i]) * f;
        applyJoints();
        var hit = collision();
        if (hit) { J = save; applyJoints(); return hit; }
        return t >= dur ? true : false;
      }, cb);
    };
    // posloupnost pohybů (chyba zastaví zbytek)
    function chain(targets, cb) {
      var i = 0;
      (function next(err) { if (err || i >= targets.length) { done(cb, err); return; } api.moveJoints(targets[i++], next); })();
    }

    // ---- inverzní kinematika: bod úchopu ve vzdálenosti r od osy a výšce y, chapadlo svisle dolů ----
    function ik(r, y) {
      var dx = r - SH.x, dy = y + TOOL - SH.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d > L1 + L2 - 0.001 || d < Math.abs(L1 - L2) + 0.001) return null;
      var phi = Math.atan2(dy, dx), beta = Math.acos((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d));
      var j2a = 90 - (phi + beta) / D2R;
      var fx = dx - L1 * Math.sin(j2a * D2R), fy = dy - L1 * Math.cos(j2a * D2R);
      var a = Math.atan2(-fy, fx) / D2R, j3a = a - j2a;
      return [j2a, j3a, -(j2a + j3a)];
    }
    function gripRY() { var g = world(grip, 0, 0, 0); return { r: Math.sqrt(g.x * g.x + g.z * g.z), y: g.y, x: g.x, z: g.z, a: Math.atan2(-g.z, g.x) / D2R }; }
    function poseAt(j1a, r, y) { var s = ik(r, y); if (!s) return null; return [j1a, s[0], s[1], 0, s[2], J[5]]; }
    api.goto = function (p, cb) {
      if (!(p in PLACES)) { done(cb, 'Místo „' + p + '“ neznám.'); return; }
      var up = poseAt(J[0], Math.max(0.5, Math.min(1.3, gripRY().r)), CARRY), there = poseAt(PLACES[p], PLACE_R, CARRY);
      var steps = [];
      if (up && (Math.abs(up[1] - J[1]) > 0.5 || Math.abs(up[2] - J[2]) > 0.5 || Math.abs(up[4] - J[4]) > 0.5 || Math.abs(J[3]) > 0.5)) steps.push(up);
      steps.push(there);
      chain(steps, cb);
    };
    // výška, na kterou se chapadlo spustí: na vršek toho, co je pod ním
    function topUnder(x, z, skip) {
      var top = 0, topCube = null;
      for (var i = 0; i < cubes.length; i++) {
        var c = cubes[i]; if (c === skip) continue;
        var p = c.mesh.position, h = c.size / 2;
        if (Math.abs(p.x - x) < h + 0.03 && Math.abs(p.z - z) < h + 0.03 && p.y + h > top) { top = p.y + h; topCube = c; }
      }
      return { y: top, cube: topCube };
    }
    api.down = function (cb) {
      var g = gripRY(), u = topUnder(g.x, g.z, held), y;
      if (held) { var hp = new T.Vector3(); held.mesh.getWorldPosition(hp); y = u.y + held.size / 2 + (g.y - hp.y) + 0.004; }
      else if (u.cube) y = u.cube.mesh.position.y + 0.02;
      else y = 0.12;
      var t = poseAt(J[0], g.r, y);
      if (!t) { done(cb, 'Tam se chapadlo nedosáhne.'); return; }
      api.moveJoints(t, cb);
    };
    api.up = function (cb) {
      var t = poseAt(J[0], Math.max(0.5, Math.min(1.3, gripRY().r)), CARRY);
      if (!t) { done(cb, 'Tam se chapadlo nedosáhne.'); return; }
      api.moveJoints(t, cb);
    };

    // ---- chapadlo ----
    api.grip = function (close, cb) {
      var to = GAP_OPEN, catchIt = null;
      if (close && !held) {
        var p = world(grip, 0, 0, 0);
        for (var i = 0; i < cubes.length; i++) {
          var c = cubes[i]; c.mesh.updateMatrixWorld(true);
          var l = c.mesh.worldToLocal(p.clone());
          if (Math.abs(l.x) < 0.07 && Math.abs(l.z) < 0.07 && Math.abs(l.y) < 0.08) { catchIt = c; break; }
        }
      }
      if (close) to = held ? held.size / 2 + 0.015 : catchIt ? catchIt.size / 2 + 0.015 : GAP_EMPTY;
      var from = gap, t = 0, dur = 0.45;
      var err = !close && held ? release() : null;
      if (err) { done(cb, err); return; }
      start(function (dt) {
        t = Math.min(t + dt, dur); gap = from + (to - from) * (t / dur); applyJoints();
        if (t >= dur) { if (catchIt) { j6.attach(catchIt.mesh); held = catchIt; applyJoints(); } return true; }
        return false;
      }, cb);
    };
    function release() {
      var c = held;
      scene.attach(c.mesh); held = null;
      // kostka se narovná (zůstane jen otočení kolem svislé osy) a spadne na to, co je pod ní
      var e = new T.Euler().setFromQuaternion(c.mesh.quaternion, 'YXZ');
      c.mesh.rotation.set(0, e.y, 0);
      var u = topUnder(c.mesh.position.x, c.mesh.position.z, c), rest = u.y + c.size / 2, vy = 0;
      var bad = level.rule === 'hanoi' && u.cube && u.cube.size < c.size;   // kostka i tak dopadne, ať je chyba vidět
      fall = function (dt) {
        vy += 9.8 * dt; c.mesh.position.y = Math.max(rest, c.mesh.position.y - vy * dt);
        W.updateShadows(cubes); dirty = true; return c.mesh.position.y <= rest;
      };
      if (c.mesh.position.y <= rest) { c.mesh.position.y = rest; fall = null; }
      return bad ? 'Větší kostka nesmí ležet na menší!' : null;
    }
    api.wait = function (s, cb) { var t = 0; start(function (dt) { t += dt; return t >= s; }, cb); };
    api.setSpeed = function (v) { speed = clamp(num(v, 60), 10, 200); };
    api.stop = function () { stopped = true; anim = null; };
    api.setLevel = function (l) { if (l) level = l; api.reset(); };
    api.reset = function () {
      anim = null; fall = null; stopped = false;
      if (held) { scene.attach(held.mesh); held = null; }
      J = [0, 0, 0, 0, 0, 0]; gap = GAP_OPEN; speed = 60;
      buildWorld();
      applyJoints();
      return initial;
    };
    api.initial = function () { return initial; };
    api.joints = function () { return J.slice(); };
    api.holding = function () { return !!held; };

    // ---- senzory ----
    function placeOf(c) {
      var p = c.mesh.position, best = null, bd = 0.15;
      for (var k in PLACES) { var q = placePos(k), d = Math.sqrt((p.x - q.x) * (p.x - q.x) + (p.z - q.z) * (p.z - q.z)); if (d < bd) { bd = d; best = k; } }
      return best;
    }
    api.sense = function () {
      if (!held) return { color: 'none', size: 0, weight: 0, held: false };
      return { color: held.color, size: Math.round(held.size * 100), weight: held.weight, held: true };
    };
    api.count = function (p) { var n = 0; for (var i = 0; i < cubes.length; i++) if (cubes[i] !== held && placeOf(cubes[i]) === p) n++; return n; };
    api.world = function () {
      var a = [], np = 0, wp = new T.Vector3();
      for (var i = 0; i < cubes.length; i++) {
        var c = cubes[i]; c.mesh.getWorldPosition(wp);
        a.push({ color: c.color, size: Math.round(c.size * 100), weight: c.weight, held: c === held, place: c === held ? null : placeOf(c), y: wp.y });
      }
      for (i = 0; i < balloons.length; i++) if (balloons[i].popped) np++;
      return { cubes: a, balloons: { n: balloons.length, popped: np } };
    };
    api.busy = function () { return !!(anim || fall); };

    function done(cb, err) { setTimeout(function () { if (cb) cb(err || null); }, 0); }
    function start(step, cb) { stopped = false; anim = { step: step, cb: cb }; }

    // kamera: obíhá kolem stolu
    var cam = { az: 40, el: 26, dist: 4.9 }, target = new T.Vector3(0.3, 0.45, -0.3);
    function placeCamera() {
      // úzké okno (hra na jednom tabletu): kamera odstoupí, aby byl vidět celý stůl
      var a = cam.az * D2R, e = cam.el * D2R, d = cam.dist * (camera.aspect < 1.6 ? Math.sqrt(1.6 / camera.aspect) : 1);
      camera.position.set(target.x + d * Math.cos(e) * Math.cos(a), target.y + d * Math.sin(e), target.z + d * Math.cos(e) * Math.sin(a));
      camera.lookAt(target); dirty = true;
    }
    api.cam = function (dir) {
      if (dir === 'left') cam.az += 15; else if (dir === 'right') cam.az -= 15;
      else if (dir === 'up') cam.el = clamp(cam.el + 8, 5, 85); else if (dir === 'down') cam.el = clamp(cam.el - 8, 5, 85);
      else if (dir === 'in') cam.dist = clamp(cam.dist - 0.5, 2.5, 9); else if (dir === 'out') cam.dist = clamp(cam.dist + 0.5, 2.5, 9);
      else if (dir === 'home') { cam.az = 40; cam.el = 26; cam.dist = 4.9; }
      placeCamera();
    };
    api.camDrag = function (dx, dy) { cam.az -= dx * 0.3; cam.el = clamp(cam.el + dy * 0.3, 5, 85); placeCamera(); };

    // velikost a rozlišení vykreslování (slabá televize: menší rozlišení, CSS ho roztáhne)
    function resize() {
      var w = host.clientWidth || 800, h = host.clientHeight || 450;
      renderer.setSize(Math.round(w * api.scale), Math.round(h * api.scale), false);
      renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
      camera.aspect = w / h; camera.updateProjectionMatrix(); placeCamera();
    }
    api.resize = resize;
    window.addEventListener('resize', resize);

    // smyčka: kreslí se jen při změně
    var last = 0, frames = 0, fpsT = 0, slow = 0;
    var alive = true;
    function loop(now) {
      if (!alive) return;
      requestAnimationFrame(loop);
      var dt = last ? Math.min((now - last) / 1000, 0.1) : 0.016; last = now;
      var dts = dt * api.timeScale;   // rychlost ×2: pohyb i pád kostky běží rychleji
      if (fall && fall(dts)) fall = null;
      if (anim && !stopped) {
        var r = anim.step(dts);
        if (r) { var a = anim; anim = null; done(a.cb, r === true ? null : r); }
      }
      for (var i = popping.length - 1; i >= 0; i--) {   // praskající balónek se nafoukne a zmizí
        var b = popping[i]; b.t += dt; var s = 1 + b.t * 4;
        b.mesh.scale.set(s, s, s); dirty = true;
        if (b.t > 0.15) { b.mesh.visible = false; popping.splice(i, 1); }
      }
      var busy = anim || fall || api.spin || popping.length;
      if (api.spin) { cam.az += dt * 12; placeCamera(); }
      if (dirty) { renderer.render(scene, camera); dirty = false; }
      if (busy) {
        frames++; fpsT += dt;
        if (fpsT >= 1) {
          api.fps = Math.round(frames / fpsT); frames = 0; fpsT = 0;
          if (api.autoScale && api.fps < 24 && api.scale > minScale + 0.01) { if (++slow >= 2) { api.scale -= 0.25; slow = 0; resize(); } } else slow = 0;
          if (api.onFps) api.onFps(api.fps, api.scale);
        }
      } else { frames = 0; fpsT = 0; }
    }
    // tah myší (notebook u televize)
    var drag = null, el = renderer.domElement;
    el.addEventListener('mousedown', function (e) { drag = { x: e.clientX, y: e.clientY }; });
    function onUp() { drag = null; }
    function onMove(e) { if (!drag) return; api.camDrag(e.clientX - drag.x, e.clientY - drag.y); drag = { x: e.clientX, y: e.clientY }; }
    window.addEventListener('mouseup', onUp);
    window.addEventListener('mousemove', onMove);
    // tah prstem (hra na jednom tabletu)
    el.addEventListener('touchstart', function (e) { var t = e.touches[0]; drag = { x: t.clientX, y: t.clientY }; }, { passive: true });
    el.addEventListener('touchmove', function (e) { var t = e.touches[0]; if (!drag) return; api.camDrag(t.clientX - drag.x, t.clientY - drag.y); drag = { x: t.clientX, y: t.clientY }; e.preventDefault(); }, { passive: false });
    el.addEventListener('touchend', onUp);

    // zrušení scény (přepnutí vzhledu): uvolnit WebGL, slabá TV jich víc neunese
    api.destroy = function () {
      alive = false; anim = null; fall = null;
      window.removeEventListener('resize', resize); window.removeEventListener('mouseup', onUp); window.removeEventListener('mousemove', onMove);
      scene.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
      });
      if (scene.background && scene.background.dispose) scene.background.dispose();
      renderer.dispose();
      try { renderer.forceContextLoss(); } catch (e) { /* starší prohlížeč */ }
      if (el.parentNode) el.parentNode.removeChild(el);
    };
    api.camState = function () { return { az: cam.az, el: cam.el, dist: cam.dist }; };
    el.addEventListener('wheel', function (e) { api.cam(e.deltaY > 0 ? 'out' : 'in'); e.preventDefault(); });

    if (opt.cam) { cam.az = num(opt.cam.az, cam.az); cam.el = num(opt.cam.el, cam.el); cam.dist = num(opt.cam.dist, cam.dist); }
    resize(); placeCamera(); api.reset();
    requestAnimationFrame(loop);
    api.renderer = renderer; api.scene3 = scene;
    return api;
  }
  return { create: create };
})();
