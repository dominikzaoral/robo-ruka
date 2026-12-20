/* Robo-ruka – 3D scéna: rameno, stůl, kostka, pohyb a kolize (ES5 + three.js r110)
   Autor: KSWDZA_AI, 20.12.2026

   Klouby (úhly ve stupních, 0 = poloha „domů“):
   1 základna  rotace kolem svislé osy (+ = doleva při pohledu shora)
   2 rameno    náklon dopředu (+)
   3 loket     předloktí dolů (+)
   4 předloktí rotace kolem osy předloktí
   5 zápěstí   náklon chapadla
   6 příruba   rotace chapadla
   Rozměry: rameno 1,0, předloktí 0,9, chapadlo 0,36 k bodu úchopu. Kostka 0,2. */
var RobotScene = (function () {
  var D2R = Math.PI / 180;
  var CUBE = 0.2, HALF = 0.1;
  var GAP_OPEN = 0.16, GAP_EMPTY = 0.03, GAP_CUBE = HALF + 0.015;
  var CUBE_START = { x: 0.857, z: 0 }, PAD = { x: 0, z: -0.857, r: 0.17 };
  var ORANGE = 0xf08a1c, DARK = 0x3b4049, GREY = 0x8a929e;

  function create(host, opt) {
    opt = opt || {};
    var T = THREE;
    var renderer = new T.WebGLRenderer({ antialias: !!opt.antialias });
    renderer.setPixelRatio(1);
    host.appendChild(renderer.domElement);
    var scene = new T.Scene();
    scene.background = new T.Color(0x1b2230);
    var camera = new T.PerspectiveCamera(38, 16 / 9, 0.1, 60);
    scene.add(new T.HemisphereLight(0xffffff, 0x404858, 0.8));
    var sun = new T.DirectionalLight(0xffffff, 0.65); sun.position.set(3, 6, 4); scene.add(sun);

    function mat(c) { return new T.MeshLambertMaterial({ color: c }); }
    function box(w, h, d, c) { return new T.Mesh(new T.BoxGeometry(w, h, d), mat(c)); }
    function cyl(r, h, c, seg) { return new T.Mesh(new T.CylinderGeometry(r, r, h, seg || 20), mat(c)); }
    function axisZ(m) { m.rotation.x = Math.PI / 2; return m; }   // válec s osou z
    function axisX(m) { m.rotation.z = Math.PI / 2; return m; }   // válec s osou x
    function label(n) {
      var j = JOINTS[n - 1], c = document.createElement('canvas'); c.width = c.height = 64;
      var g = c.getContext('2d');
      g.fillStyle = j.color; g.beginPath(); g.arc(32, 32, 29, 0, Math.PI * 2); g.fill();
      g.lineWidth = 4; g.strokeStyle = '#222'; g.stroke();
      g.fillStyle = j.dark ? '#222' : '#fff'; g.font = 'bold 40px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('' + n, 32, 34);
      var s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthTest: false }));
      s.scale.set(0.17, 0.17, 1); s.renderOrder = 10;
      return s;
    }
    function jc(n) { return new T.Color(JOINTS[n - 1].color).getHex(); }

    // stůl
    var table = box(4.4, 0.12, 3.2, 0xc4c9d1); table.position.set(0.3, -0.06, 0); scene.add(table);
    var grid = new T.GridHelper(3.2, 16, 0x9aa1ab, 0xaeb4bd); grid.position.set(0.3, 0.002, 0); scene.add(grid);
    var startMark = new T.Mesh(new T.RingGeometry(0.15, 0.18, 32), new T.MeshBasicMaterial({ color: 0x6b7380 }));
    startMark.rotation.x = -Math.PI / 2; startMark.position.set(CUBE_START.x, 0.004, CUBE_START.z); scene.add(startMark);
    var pad = new T.Mesh(new T.CircleGeometry(PAD.r, 32), new T.MeshLambertMaterial({ color: 0x2ecc71 }));
    pad.rotation.x = -Math.PI / 2; pad.position.set(PAD.x, 0.005, PAD.z); scene.add(pad);
    var padRing = new T.Mesh(new T.RingGeometry(PAD.r, PAD.r + 0.03, 32), new T.MeshBasicMaterial({ color: 0x1e8449 }));
    padRing.rotation.x = -Math.PI / 2; padRing.position.set(PAD.x, 0.006, PAD.z); scene.add(padRing);
    // zaměřovač: bod na stole pod chapadlem
    var aim = new T.Mesh(new T.RingGeometry(0.03, 0.05, 24), new T.MeshBasicMaterial({ color: 0xff3366, transparent: true, opacity: 0.85 }));
    aim.rotation.x = -Math.PI / 2; scene.add(aim);

    // rameno
    var robot = new T.Group(); scene.add(robot);
    var base = cyl(0.3, 0.2, DARK, 28); base.position.y = 0.1; robot.add(base);
    var j1 = new T.Group(); j1.position.y = 0.2; robot.add(j1);
    var turret = cyl(0.24, 0.3, ORANGE, 28); turret.position.y = 0.15; j1.add(turret);
    var ring1 = cyl(0.255, 0.05, jc(1), 28); ring1.position.y = 0.03; j1.add(ring1);
    var shoulder = box(0.32, 0.3, 0.36, ORANGE); shoulder.position.set(0.08, 0.42, 0); j1.add(shoulder);
    var l1 = label(1); l1.position.set(0, 0.16, 0.3); j1.add(l1);

    var j2 = new T.Group(); j2.position.set(0.15, 0.5, 0); j1.add(j2);
    var cap2 = axisZ(cyl(0.13, 0.44, jc(2))); j2.add(cap2);
    var upper = box(0.2, 1.0, 0.22, ORANGE); upper.position.y = 0.5; j2.add(upper);
    var l2 = label(2); l2.position.set(0, 0, 0.3); j2.add(l2);

    var j3 = new T.Group(); j3.position.y = 1.0; j2.add(j3);
    var cap3 = axisZ(cyl(0.115, 0.36, jc(3))); j3.add(cap3);
    var motor = box(0.22, 0.2, 0.22, DARK); motor.position.x = -0.14; j3.add(motor);
    var elbowBox = box(0.24, 0.2, 0.2, ORANGE); elbowBox.position.x = 0.1; j3.add(elbowBox);
    var l3 = label(3); l3.position.set(0, 0, 0.26); j3.add(l3);

    var j4 = new T.Group(); j4.position.x = 0.2; j3.add(j4);
    var ring4 = axisX(cyl(0.1, 0.05, jc(4))); ring4.position.x = 0.03; j4.add(ring4);
    var fore = axisX(cyl(0.075, 0.62, ORANGE)); fore.position.x = 0.36; j4.add(fore);
    var l4 = label(4); l4.position.set(0.3, 0.15, 0); j4.add(l4);

    var j5 = new T.Group(); j5.position.x = 0.7; j4.add(j5);
    var cap5 = axisZ(cyl(0.08, 0.2, jc(5))); j5.add(cap5);
    var wrist = box(0.13, 0.12, 0.13, ORANGE); wrist.position.y = -0.05; j5.add(wrist);
    var l5 = label(5); l5.position.set(0, 0, 0.18); j5.add(l5);

    var j6 = new T.Group(); j6.position.y = -0.1; j5.add(j6);
    var flange = cyl(0.075, 0.03, jc(6)); flange.position.y = -0.015; j6.add(flange);
    var palm = box(0.12, 0.06, 0.4, GREY); palm.position.y = -0.06; j6.add(palm);
    var fingerA = box(0.08, 0.23, 0.03, DARK), fingerB = box(0.08, 0.23, 0.03, DARK);
    fingerA.position.y = fingerB.position.y = -0.205; j6.add(fingerA); j6.add(fingerB);
    var l6 = label(6); l6.position.set(0.14, -0.03, 0); j6.add(l6);
    var grip = new T.Object3D(); grip.position.y = -0.26; j6.add(grip);

    // kostka
    var cube = box(CUBE, CUBE, CUBE, 0xff5ea8);
    var edges = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(CUBE, CUBE, CUBE)), new T.LineBasicMaterial({ color: 0x8a1c4f }));
    cube.add(edges); scene.add(cube);

    // stav
    var J = [0, 0, 0, 0, 0, 0], gap = GAP_OPEN, held = false, speed = 60;
    var anim = null, dirty = true, stopped = false;
    var api = { onChange: null, fps: 0, scale: 1, autoScale: !!opt.autoScale };

    function applyJoints() {
      j1.rotation.y = J[0] * D2R; j2.rotation.z = -J[1] * D2R; j3.rotation.z = -J[2] * D2R;
      j4.rotation.x = J[3] * D2R; j5.rotation.z = -J[4] * D2R; j6.rotation.y = J[5] * D2R;
      fingerA.position.z = gap; fingerB.position.z = -gap;
      robot.updateMatrixWorld(true);
      var p = world(grip, 0, 0, 0); aim.position.set(p.x, 0.008, p.z);
      dirty = true;
      if (api.onChange) api.onChange(J.slice(), held);
    }
    var tmp = new T.Vector3();
    function world(obj, x, y, z) { tmp.set(x, y, z); return obj.localToWorld(tmp).clone(); }

    // kontrolní body pro kolize
    function checkPoints() {
      return [
        world(j3, 0, 0, 0), world(j5, 0, 0, 0), world(j6, 0, -0.06, 0.2), world(j6, 0, -0.06, -0.2),
        world(j6, 0.04, -0.32, gap), world(j6, -0.04, -0.32, gap), world(j6, 0.04, -0.32, -gap), world(j6, -0.04, -0.32, -gap),
        world(j6, 0, -0.2, gap), world(j6, 0, -0.2, -gap), world(j6, 0, -0.06, 0)
      ];
    }
    // je chapadlo kolem kostky? (pak se odjezd od kostky nepočítá jako náraz – děti po puštění hned jedou domů)
    function aroundCube() {
      cube.updateMatrixWorld(true);
      var l = cube.worldToLocal(world(grip, 0, 0, 0));
      return Math.abs(l.x) < HALF + 0.02 && Math.abs(l.y) < HALF + 0.12 && Math.abs(l.z) < HALF + 0.02;
    }
    var ignoreCube = false;
    function collision() {
      var pts = checkPoints(), i;
      for (i = 0; i < pts.length; i++) if (pts[i].y < 0.0) return 'Bum! Chapadlo narazilo do stolu.';
      if (held) {
        for (i = 0; i < 8; i++) {
          var c = world(cube, (i & 1 ? 1 : -1) * HALF, (i & 2 ? 1 : -1) * HALF, (i & 4 ? 1 : -1) * HALF);
          if (c.y < -0.01) return 'Bum! Kostka narazila do stolu.';
        }
      } else if (!ignoreCube) {
        cube.updateMatrixWorld(true);
        for (i = 4; i < pts.length; i++) {
          var l = cube.worldToLocal(pts[i].clone());
          if (Math.abs(l.x) < HALF - 0.01 && Math.abs(l.y) < HALF - 0.01 && Math.abs(l.z) < HALF - 0.01) return 'Bum! Chapadlo narazilo do kostky.';
        }
      }
      return null;
    }

    function limitError(j, v) {
      var d = JOINTS[j];
      if (v < d.min - 0.001 || v > d.max + 0.001) return 'Kloub ' + d.n + ' (' + d.name + ') umí jen od ' + fmtDeg(d.min) + ' do ' + fmtDeg(d.max) + '. Chtěl jsi ' + fmtDeg(v) + '.';
      return null;
    }

    // pohyb kloubů: všechny měněné klouby dojedou najednou
    api.moveJoints = function (target, cb) {
      for (var k = 0; k < 6; k++) { var e = limitError(k, target[k]); if (e) { done(cb, e); return; } }
      var from = J.slice(), maxd = 0;
      for (k = 0; k < 6; k++) maxd = Math.max(maxd, Math.abs(target[k] - from[k]));
      var dur = Math.max(maxd / speed, 0.05), t = 0;
      ignoreCube = !held && aroundCube();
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
    api.grip = function (close, cb) {
      var to = GAP_OPEN, catchIt = false;
      if (close && !held) {
        var p = world(grip, 0, 0, 0); cube.updateMatrixWorld(true);
        var l = cube.worldToLocal(p.clone());
        if (Math.abs(l.x) < 0.07 && Math.abs(l.z) < 0.07 && Math.abs(l.y) < 0.08) catchIt = true;
      }
      if (close) to = held || catchIt ? GAP_CUBE : GAP_EMPTY;
      var from = gap, t = 0, dur = 0.45;
      if (!close && held) release();
      start(function (dt) {
        t = Math.min(t + dt, dur); gap = from + (to - from) * (t / dur); applyJoints();
        if (t >= dur) { if (catchIt) { j6.attach(cube); held = true; applyJoints(); } return true; }
        return false;
      }, cb);
    };
    function release() {
      scene.attach(cube); held = false;
      // kostka se narovná (zůstane jen otočení kolem svislé osy) a spadne na stůl
      var e = new T.Euler().setFromQuaternion(cube.quaternion, 'YXZ');
      cube.rotation.set(0, e.y, 0);
      var y0 = cube.position.y, vy = 0, rest = HALF;
      fall = function (dt) {
        vy += 9.8 * dt; cube.position.y = Math.max(rest, cube.position.y - vy * dt);
        dirty = true; return cube.position.y <= rest;
      };
      if (y0 <= rest) { cube.position.y = rest; fall = null; }
    }
    var fall = null;
    api.wait = function (s, cb) { var t = 0; start(function (dt) { t += dt; return t >= s; }, cb); };
    api.setSpeed = function (v) { speed = clamp(num(v, 60), 10, 200); };
    api.stop = function () { stopped = true; anim = null; };
    api.reset = function () {
      anim = null; fall = null; stopped = false;
      if (held) { scene.attach(cube); held = false; }
      J = [0, 0, 0, 0, 0, 0]; gap = GAP_OPEN; speed = 60;
      cube.position.set(CUBE_START.x, HALF, CUBE_START.z); cube.rotation.set(0, 0, 0);
      applyJoints();
    };
    api.joints = function () { return J.slice(); };
    api.debug = function () { var g = world(grip, 0, 0, 0); return { J: J.slice(), held: held, gap: gap, grip: [g.x, g.y, g.z], cube: [cube.position.x, cube.position.y, cube.position.z], parent: cube.parent === scene ? 'scene' : 'j6' }; };
    api.holding = function () { return held; };
    api.cubeState = function () {
      var p = cube.position, onPad = !held && !fall && Math.sqrt((p.x - PAD.x) * (p.x - PAD.x) + (p.z - PAD.z) * (p.z - PAD.z)) < PAD.r;
      var moved = held || Math.abs(p.x - CUBE_START.x) > 0.02 || Math.abs(p.z - CUBE_START.z) > 0.02;
      return { held: held, onPad: onPad, moved: moved };
    };
    api.isWin = function () { return api.cubeState().onPad; };

    function done(cb, err) { setTimeout(function () { if (cb) cb(err || null); }, 0); }
    function start(step, cb) { stopped = false; anim = { step: step, cb: cb }; }

    // kamera: obíhá kolem stolu
    var cam = { az: 40, el: 26, dist: 4.9 }, target = new T.Vector3(0.3, 0.45, -0.3);
    function placeCamera() {
      var a = cam.az * D2R, e = cam.el * D2R;
      camera.position.set(target.x + cam.dist * Math.cos(e) * Math.cos(a), target.y + cam.dist * Math.sin(e), target.z + cam.dist * Math.cos(e) * Math.sin(a));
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
      camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true;
    }
    api.resize = resize;
    window.addEventListener('resize', resize);

    // smyčka: kreslí se jen při změně
    var last = 0, frames = 0, fpsT = 0, slow = 0;
    function loop(now) {
      requestAnimationFrame(loop);
      var dt = last ? Math.min((now - last) / 1000, 0.1) : 0.016; last = now;
      if (fall && fall(dt)) fall = null;
      if (anim && !stopped) {
        var r = anim.step(dt);
        if (r) { var a = anim; anim = null; done(a.cb, r === true ? null : r); }
      }
      var busy = anim || fall || api.spin;
      if (api.spin) { cam.az += dt * 12; placeCamera(); }
      if (dirty) { renderer.render(scene, camera); dirty = false; }
      if (busy) {
        frames++; fpsT += dt;
        if (fpsT >= 1) {
          api.fps = Math.round(frames / fpsT); frames = 0; fpsT = 0;
          if (api.autoScale && api.fps < 24 && api.scale > 0.5) { if (++slow >= 2) { api.scale -= 0.25; slow = 0; resize(); } } else slow = 0;
          if (api.onFps) api.onFps(api.fps, api.scale);
        }
      } else { frames = 0; fpsT = 0; }
    }
    // tah myší (notebook u televize)
    var drag = null, el = renderer.domElement;
    el.addEventListener('mousedown', function (e) { drag = { x: e.clientX, y: e.clientY }; });
    window.addEventListener('mouseup', function () { drag = null; });
    window.addEventListener('mousemove', function (e) { if (!drag) return; api.camDrag(e.clientX - drag.x, e.clientY - drag.y); drag = { x: e.clientX, y: e.clientY }; });
    el.addEventListener('wheel', function (e) { api.cam(e.deltaY > 0 ? 'out' : 'in'); e.preventDefault(); });

    resize(); placeCamera(); api.reset();
    requestAnimationFrame(loop);
    api.renderer = renderer;
    return api;
  }
  return { create: create };
})();
