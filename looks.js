/* Robo-ruka – vzhledy scény: prostředí, rameno, kostka (ES5 + three.js r110)
   Autor: KSWDZA_AI, 20.12.2026

   Vzhled mění jen tvary a barvy. Klouby, rozměry důležité pro pohyb a kolize (délky ramen,
   prsty, bod úchopu) jsou ve všech vzhledech stejné. Kostky, místa a balónky staví scéna
   podle úrovně továrnami make*. */
var LOOKS = {
  dilna: {
    name: 'Dílna', mat: 'phong', shininess: 45, real: true,   // průmyslový robot s nápisem Kukoš
    bg: ['#3a4556', '#0f131a'], hemi: [0xffffff, 0x3a4250, 0.75], sun: 0.7,
    body: 0xf37021, dark: 0x1d2024, metal: 0xb9c0ca, fingers: 0x5d6570, baseBody: 0x2c3138,
    tableTop: 'steel', tableEdge: 0x6d7682, leg: 0x2c3138, floor: 'hazard',
    cube: 0xe0a458, cubeBevel: 0.02, pad: '#27ae60', aim: 0xff3b5c, labels: 0.15
  },
  hracka: {
    name: 'Hračka', mat: 'toon', shininess: 10,
    bg: ['#5fb8f5', '#d9f1ff'], hemi: [0xffffff, 0x8aa2b8, 0.6], sun: 0.6,
    body: 0x1597a8, dark: 0x5b4e8c, metal: 0xf2f2f7, fingers: 0x5b4e8c, baseBody: 0x5b4e8c,
    tableTop: 'wood', tableEdge: 0xb87a3d, leg: 0x8a5a2b, floor: 'grass',
    cube: 0xff4d6d, cubeBevel: 0.04, pad: '#2ecc71', aim: 0xff4d6d, labels: 0.17, chunky: 1.18
  },
  lab: {
    name: 'Laboratoř', mat: 'phong', shininess: 70,
    bg: ['#dbe4ef', '#8fa2bb'], hemi: [0xffffff, 0x6f7b8d, 0.5], sun: 0.5,
    body: 0xf1f3f6, dark: 0x4a5361, metal: 0xd5dae1, fingers: 0x4a5361, baseBody: 0x4a5361,
    tableTop: 'white', tableEdge: 0x2d7ff9, leg: 0x8a94a3, floor: 'lab',
    cube: 0xff7a1a, cubeBevel: 0.015, pad: '#1fb6a6', aim: 0x2d7ff9, labels: 0.15
  }
};

var RobotLooks = (function () {
  var P = Math.PI;

  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function hex(c) { return '#' + ('000000' + c.toString(16)).slice(-6); }

  function build(T, scene, renderer, name) {
    var th = LOOKS[name] || LOOKS.dilna;
    var aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
    var mats = {};
    function M(c) {
      if (mats[c]) return mats[c];
      var m;
      if (th.mat === 'toon') m = new T.MeshToonMaterial({ color: c, shininess: th.shininess, specular: 0x222222 });
      else if (th.mat === 'phong') m = new T.MeshPhongMaterial({ color: c, shininess: th.shininess, specular: 0x333333 });
      else m = new T.MeshLambertMaterial({ color: c });
      mats[c] = m; return m;
    }
    function tex(c) { var t = new T.CanvasTexture(c); t.anisotropy = aniso; return t; }
    function mesh(g, c) { return new T.Mesh(g, typeof c === 'number' ? M(c) : c); }
    function cyl(r1, r2, h, c, seg) { return mesh(new T.CylinderBufferGeometry(r1, r2, h, seg || 28), c); }
    function axisZ(m) { m.rotation.x = P / 2; return m; }
    function axisX(m) { m.rotation.z = P / 2; return m; }
    // zaoblený obdélník (tvar pro vytažení)
    function rrect(w, h, r) {
      var s = new T.Shape(), x = -w / 2, y = -h / 2; r = Math.max(0.001, Math.min(r, w / 2, h / 2));
      s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
      s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
      s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
      return s;
    }
    // kvádr se zaoblenými hranami, střed v počátku
    function rbox(w, h, d, r, c) {
      var g = new T.ExtrudeBufferGeometry(rrect(w - 2 * r, h - 2 * r, r * 0.6), { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 6 });
      g.translate(0, 0, -(d - 2 * r) / 2);
      return mesh(g, c);
    }
    // článek ramene: obal dvou kružnic (r1 v počátku, r2 ve vzdálenosti L po ose y), tloušťka d po ose z
    function link(r1, r2, L, d, bev, c) {
      var s = new T.Shape(), f = Math.asin((r1 - r2) / L);
      s.moveTo(r1 * Math.cos(f), r1 * Math.sin(f));
      s.lineTo(r2 * Math.cos(f), L + r2 * Math.sin(f));
      s.absarc(0, L, r2, f, P - f, false);
      s.lineTo(r1 * Math.cos(P - f), r1 * Math.sin(P - f));
      s.absarc(0, 0, r1, P - f, 2 * P + f, false);
      var g = new T.ExtrudeBufferGeometry(s, { depth: d - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 20 });
      g.translate(0, 0, -(d - 2 * bev) / 2);
      return mesh(g, c);
    }
    function jc(n) { return new T.Color(JOINTS[n - 1].color).getHex(); }

    // ---- textury ----
    function gradient(a, b) {
      var c = canvas(4, 256), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
      return new T.CanvasTexture(c);
    }
    function blob(alpha) {
      var c = canvas(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(0,0,0,' + alpha + ')'); gr.addColorStop(0.55, 'rgba(0,0,0,' + alpha * 0.55 + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      return new T.CanvasTexture(c);
    }
    function noise(g, w, h, n, a, light) {
      for (var i = 0; i < n; i++) { g.fillStyle = (light ? 'rgba(255,255,255,' : 'rgba(0,0,0,') + (Math.random() * a) + ')'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    }
    // deska stolu 4,4 × 3,2 m → 1100 × 800 px (250 px/m)
    function tableTex() {
      var W = 1100, H = 800, c = canvas(1024, 1024), g = c.getContext('2d'), i;
      g.scale(1024 / W, 1024 / H);   // kresba 1100 × 800 v textuře 1024 × 1024 (mocnina dvou)
      if (th.tableTop === 'wood') {
        var tones = ['#e2a865', '#d99b57', '#e8b273', '#d6965a'];
        for (i = 0; i < 8; i++) { g.fillStyle = tones[i % 4]; g.fillRect(0, i * 100, W, 100); }
        g.strokeStyle = 'rgba(120,70,30,0.25)'; g.lineWidth = 2;
        for (i = 0; i < 60; i++) { var y = Math.random() * H; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(W * 0.3, y + 8, W * 0.6, y - 8, W, y + 3); g.stroke(); }
        g.fillStyle = 'rgba(110,60,20,0.55)'; for (i = 1; i < 8; i++) g.fillRect(0, i * 100 - 2, W, 4);
      } else {
        g.fillStyle = th.tableTop === 'white' ? '#eef2f7' : '#aab3be'; g.fillRect(0, 0, W, H);
        noise(g, W, H, 5000, th.tableTop === 'white' ? 0.04 : 0.12, false);
        g.strokeStyle = th.tableTop === 'white' ? 'rgba(45,127,249,0.18)' : 'rgba(40,46,56,0.25)'; g.lineWidth = 2;
        for (i = 0; i <= W; i += 50) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, H); g.stroke(); }
        for (i = 0; i <= H; i += 50) { g.beginPath(); g.moveTo(0, i); g.lineTo(W, i); g.stroke(); }
        if (th.tableTop === 'steel') { g.strokeStyle = 'rgba(30,34,40,0.45)'; g.lineWidth = 6; g.strokeRect(14, 14, W - 28, H - 28); }
      }
      return tex(c);
    }
    // podlaha 14 × 14 m → 1024 px; stůl je uprostřed
    function floorTex() {
      var S = 1024, k = S / 14, c = canvas(S, S), g = c.getContext('2d'), i;
      var x0 = S / 2 - 2.75 * k, y0 = S / 2 - 2.15 * k, w = 5.5 * k, h = 4.3 * k;
      if (th.floor === 'hazard') {
        g.fillStyle = '#4a4f57'; g.fillRect(0, 0, S, S); noise(g, S, S, 12000, 0.18, Math.random() > 0.5);
        g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.rect(x0 + 14, y0 + 14, w - 28, h - 28); g.clip('evenodd');
        g.fillStyle = '#f5c400'; g.fillRect(x0, y0, w, h); g.fillStyle = '#1d1f23';
        for (i = -h; i < w; i += 28) { g.beginPath(); g.moveTo(x0 + i, y0 + h); g.lineTo(x0 + i + 14, y0 + h); g.lineTo(x0 + i + 14 + h, y0); g.lineTo(x0 + i + h, y0); g.fill(); }
        g.restore();
      } else if (th.floor === 'grass') {
        g.fillStyle = '#86cf6d'; g.fillRect(0, 0, S, S);
        for (i = 0; i < 9000; i++) { g.fillStyle = Math.random() > 0.5 ? 'rgba(60,140,50,0.35)' : 'rgba(170,230,140,0.35)'; g.fillRect(Math.random() * S, Math.random() * S, 2, 5); }
        g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(S / 2, S / 2, w * 0.62, h * 0.66, 0, 0, P * 2); g.fill();
      } else {
        g.fillStyle = '#b9c4d1'; g.fillRect(0, 0, S, S);
        g.strokeStyle = 'rgba(120,135,155,0.25)'; g.lineWidth = 1;
        for (i = 0; i <= S; i += k) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(S, i); g.stroke(); }
        g.strokeStyle = '#2d7ff9'; g.lineWidth = 6; g.strokeRect(x0, y0, w, h);
      }
      var t = tex(c); return t;
    }
    // místo na stole: písmeno, barevné místo (třídění) nebo hvězda (cíl)
    function placeTex(letter, color, star) {
      var c = canvas(256, 256), g = c.getContext('2d'), light = th.tableTop === 'white';
      g.fillStyle = star ? th.pad : color || (light ? 'rgba(45,127,249,0.22)' : 'rgba(22,30,44,0.62)');
      g.beginPath(); g.arc(128, 128, 124, 0, P * 2); g.fill();
      g.strokeStyle = star || color ? 'rgba(255,255,255,0.9)' : light ? '#2d7ff9' : 'rgba(255,255,255,0.85)';
      g.lineWidth = 10; if (!star && !color && g.setLineDash) g.setLineDash([22, 16]);
      g.beginPath(); g.arc(128, 128, 104, 0, P * 2); g.stroke();
      if (g.setLineDash) g.setLineDash([]);
      if (star) {
        g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath();
        for (var i = 0; i < 10; i++) { var r = i % 2 ? 36 : 88, a = -P / 2 + i * P / 5; g.lineTo(128 + r * Math.cos(a), 128 + r * Math.sin(a)); }
        g.fill();
      }
      g.fillStyle = star || color ? '#fff' : light ? '#1f5fc4' : '#fff';
      g.font = 'bold 120px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letter, 128, 136);
      return tex(c);
    }
    function labelSprite(n) {
      var j = JOINTS[n - 1], c = canvas(128, 128), g = c.getContext('2d'); g.scale(4 / 3, 4 / 3);   // 96 px kresba v textuře 128 px (mocnina dvou = ostrá)
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.arc(50, 53, 40, 0, P * 2); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(48, 48, 40, 0, P * 2); g.fill();
      g.fillStyle = j.color; g.beginPath(); g.arc(48, 48, 33, 0, P * 2); g.fill();
      if (j.n === 6) { g.strokeStyle = '#9aa3ae'; g.lineWidth = 3; g.stroke(); }
      g.fillStyle = j.dark ? '#222' : '#fff'; g.font = 'bold 44px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('' + n, 48, 51);
      var s = new T.Sprite(new T.SpriteMaterial({ map: tex(c), depthTest: false }));
      s.scale.set(th.labels, th.labels, 1); s.renderOrder = 10;
      return s;
    }
    function flat(geo, material, y) { var m = new T.Mesh(geo, material); m.rotation.x = -P / 2; m.position.y = y; return m; }

    // ---- prostředí ----
    scene.background = gradient(th.bg[0], th.bg[1]);
    scene.add(new T.HemisphereLight(th.hemi[0], th.hemi[1], th.hemi[2]));
    var sun = new T.DirectionalLight(0xffffff, th.sun); sun.position.set(3, 6, 4); scene.add(sun);
    var fill = new T.DirectionalLight(0xffffff, th.sun * 0.35); fill.position.set(-4, 3, -2); scene.add(fill);

    var floor = flat(new T.PlaneBufferGeometry(14, 14), new T.MeshLambertMaterial({ map: floorTex() }), -0.92);
    floor.position.x = 0.3; scene.add(floor);
    var tableBody = rbox(4.4, 3.2, 0.1, 0.03, th.tableEdge); tableBody.rotation.x = -P / 2; tableBody.position.set(0.3, -0.05, 0); scene.add(tableBody);
    var top = flat(new T.PlaneBufferGeometry(4.34, 3.14), new T.MeshLambertMaterial({ map: tableTex() }), 0.001); top.position.x = 0.3; scene.add(top);
    var lx = [-1.75, 2.35], lz = [-1.45, 1.45];
    for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) { var leg = rbox(0.12, 0.82, 0.12, 0.02, th.leg); leg.position.set(lx[a], -0.51, lz[b]); scene.add(leg); }
    var shadowTex = blob(0.5);
    function shadow(size) { var m = flat(new T.PlaneBufferGeometry(size, size), new T.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }), 0.004); scene.add(m); return m; }
    var baseShadow = shadow(1.1);
    var tableShadow = flat(new T.PlaneBufferGeometry(5.6, 4.4), new T.MeshBasicMaterial({ map: blob(0.45), transparent: true, depthWrite: false }), -0.915); tableShadow.position.x = 0.3; scene.add(tableShadow);

    var aim = new T.Group(), aimMat = new T.MeshBasicMaterial({ color: th.aim, transparent: true, opacity: 0.9, depthWrite: false });
    aim.add(flat(new T.RingBufferGeometry(0.035, 0.05, 28), aimMat, 0));
    aim.add(flat(new T.PlaneBufferGeometry(0.012, 0.12), aimMat, 0));
    var cross = flat(new T.PlaneBufferGeometry(0.12, 0.012), aimMat, 0); aim.add(cross);
    scene.add(aim);

    // ---- rameno (pozice kloubů jsou pevné, viz scene.js) ----
    var k = th.chunky || 1, B = th.body, D = th.dark;
    var robot = new T.Group(); scene.add(robot);
    var j1, j2, j3, j4, j5, j6;
    if (th.real) realArm(); else toyArm();

    // průmyslový robot: černý podstavec, oranžový karusel, ramenní páka s nápisem, motory os 4–6 vzadu za loktem, zápěstí ve vidlici
    function realArm() {
      var MOT = 0x2a2d31, CAP = 0x9aa1ab;
      var nameMat = new T.MeshPhongMaterial({ map: nameTex(), transparent: true, shininess: 45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      function nameOn(parent, w, h, x, y, z, rx, ry, rz) {
        var m = new T.Mesh(new T.PlaneBufferGeometry(w, h), nameMat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m;
      }
      function motor(parent, r, len, x, y, z, axis) {   // černý servomotor s šedým víčkem a konektorem
        var g = new T.Group(); g.position.set(x, y, z);
        var body = cyl(r, r, len, MOT, 24), cap = cyl(r * 0.92, r * 0.92, 0.02, CAP, 24), plug = rbox(r * 0.8, r * 0.7, r * 0.9, 0.008, D);
        cap.position.y = len / 2 + 0.01; plug.position.set(0, len * 0.15, r + r * 0.3);
        g.add(body); g.add(cap); g.add(plug);
        if (axis === 'x') g.rotation.z = -P / 2; else if (axis === 'z') g.rotation.x = P / 2; else if (axis === '-z') g.rotation.x = -P / 2; else if (axis === '-x') g.rotation.z = P / 2;
        parent.add(g); return g;
      }
      // podstavec (pevný)
      var plate = rbox(0.66, 0.07, 0.66, 0.02, D); plate.position.y = 0.035; robot.add(plate);
      for (var bi = 0; bi < 4; bi++) { var bolt = cyl(0.028, 0.028, 0.025, th.metal, 12); bolt.position.set(bi < 2 ? 0.26 : -0.26, 0.08, bi % 2 ? 0.26 : -0.26); robot.add(bolt); }
      var stand = cyl(0.25, 0.28, 0.13, D, 36); stand.position.y = 0.135; robot.add(stand);
      var panel = rbox(0.1, 0.09, 0.2, 0.015, MOT); panel.position.set(-0.3, 0.115, 0); robot.add(panel);
      for (var pi = 0; pi < 2; pi++) { var con = axisX(cyl(0.03, 0.03, 0.05, CAP, 14)); con.position.set(-0.37, 0.115, pi ? 0.05 : -0.05); robot.add(con); }

      // osa 1: karusel
      j1 = new T.Group(); j1.position.y = 0.2; robot.add(j1);
      var ring1 = cyl(0.255, 0.255, 0.025, jc(1), 36); ring1.position.y = 0.0125; j1.add(ring1);
      var turret = cyl(0.23, 0.25, 0.14, B, 36); turret.position.y = 0.095; j1.add(turret);
      var carousel = rbox(0.46, 0.34, 0.4, 0.07, B); carousel.position.set(0.0, 0.28, 0); j1.add(carousel);
      var shoulder = axisZ(cyl(0.18, 0.18, 0.36, B, 36)); shoulder.position.set(0.15, 0.5, 0); j1.add(shoulder);
      motor(j1, 0.065, 0.2, -0.29, 0.29, 0, 'y');                    // motor osy 1 svisle vzadu
      motor(j1, 0.08, 0.15, 0.15, 0.5, -0.29, '-z');                 // motor osy 2 v ose ramene
      var l1 = labelSprite(1); l1.position.set(0, 0.16, 0.3); j1.add(l1);

      // osa 2: ramenní páka s nápisem a kabelovým svazkem
      j2 = new T.Group(); j2.position.set(0.15, 0.5, 0); j1.add(j2);
      var hub2a = axisZ(cyl(0.12, 0.12, 0.03, jc(2), 32)); hub2a.position.z = 0.195; j2.add(hub2a);
      var hub2b = axisZ(cyl(0.12, 0.12, 0.03, jc(2), 32)); hub2b.position.z = -0.195; j2.add(hub2b);
      var upper = link(0.17, 0.125, 1.0, 0.22, 0.03, B); j2.add(upper);
      nameOn(j2, 0.5, 0.14, 0.01, 0.5, 0.114, 0, 0, P / 2);
      nameOn(j2, 0.5, 0.14, 0.01, 0.5, -0.114, 0, P, P / 2);
      var hose = new T.Mesh(new T.TubeBufferGeometry(new T.CatmullRomCurve3([
        new T.Vector3(-0.12, -0.12, -0.13), new T.Vector3(-0.22, 0.2, -0.12), new T.Vector3(-0.2, 0.6, -0.12), new T.Vector3(-0.2, 0.92, -0.12)
      ]), 24, 0.026, 8, false), M(MOT)); j2.add(hose);
      var l2 = labelSprite(2); l2.position.set(0, 0, 0.3); j2.add(l2);

      // osa 3: loket a skříň ramene, vzadu tři motory zápěstí
      j3 = new T.Group(); j3.position.y = 1.0; j2.add(j3);
      var housing = rbox(0.62, 0.26, 0.26, 0.06, B); housing.position.x = -0.14; j3.add(housing);
      var hub3a = axisZ(cyl(0.09, 0.09, 0.03, jc(3), 32)); hub3a.position.z = 0.142; j3.add(hub3a);
      var hub3b = axisZ(cyl(0.09, 0.09, 0.03, jc(3), 32)); hub3b.position.z = -0.142; j3.add(hub3b);
      nameOn(j3, 0.27, 0.09, -0.28, 0, 0.132, 0, 0, 0);
      nameOn(j3, 0.27, 0.09, -0.28, 0, -0.132, 0, P, 0);
      motor(j3, 0.055, 0.17, -0.53, 0.06, 0.065, '-x');
      motor(j3, 0.055, 0.17, -0.53, 0.06, -0.065, '-x');
      motor(j3, 0.05, 0.15, -0.52, -0.065, 0, '-x');
      var l3 = labelSprite(3); l3.position.set(0, 0, 0.27); j3.add(l3);

      // osa 4: předloktí a vidlice zápěstí
      j4 = new T.Group(); j4.position.x = 0.2; j3.add(j4);
      var ring4 = axisX(cyl(0.1, 0.1, 0.03, jc(4), 32)); ring4.position.x = 0.015; j4.add(ring4);
      var fore = axisX(cyl(0.075, 0.098, 0.5, B, 28)); fore.position.x = 0.28; j4.add(fore);
      var yoke = rbox(0.09, 0.15, 0.24, 0.03, B); yoke.position.x = 0.55; j4.add(yoke);
      var prongA = rbox(0.22, 0.14, 0.04, 0.015, B); prongA.position.set(0.68, 0, 0.095); j4.add(prongA);
      var prongB = rbox(0.22, 0.14, 0.04, 0.015, B); prongB.position.set(0.68, 0, -0.095); j4.add(prongB);
      var l4 = labelSprite(4); l4.position.set(0.3, 0.17, 0); j4.add(l4);

      // osa 5: zápěstí
      j5 = new T.Group(); j5.position.x = 0.7; j4.add(j5);
      var wristC = axisZ(cyl(0.068, 0.068, 0.15, B, 28)); j5.add(wristC);
      var hub5a = axisZ(cyl(0.055, 0.055, 0.02, jc(5), 28)); hub5a.position.z = 0.125; j5.add(hub5a);
      var hub5b = axisZ(cyl(0.055, 0.055, 0.02, jc(5), 28)); hub5b.position.z = -0.125; j5.add(hub5b);
      var wristB = cyl(0.06, 0.068, 0.07, B, 24); wristB.position.y = -0.06; j5.add(wristB);
      var l5 = labelSprite(5); l5.position.set(0, 0, 0.21); j5.add(l5);

      // osa 6: kovová příruba s barevným proužkem
      j6 = new T.Group(); j6.position.y = -0.1; j5.add(j6);
      var flange = cyl(0.07, 0.07, 0.02, th.metal, 28); flange.position.y = -0.01; j6.add(flange);
      var band6 = cyl(0.072, 0.072, 0.008, jc(6), 28); band6.position.y = -0.002; j6.add(band6);
    }
    // nápis na rameni: černé písmo na průhledném pozadí
    function nameTex() {
      var c = canvas(512, 128), g = c.getContext('2d');
      g.fillStyle = '#111111'; g.font = 'italic 900 96px "Arial Black", Arial, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Kukoš', 256, 68);
      return tex(c);
    }

    // hračka a laboratoř: zaoblené rameno
    function toyArm() {
    var foot = cyl(0.36, 0.38, 0.06, D, 36); foot.position.y = 0.03; robot.add(foot);
    var baseBody = cyl(0.27 * k, 0.3, 0.14, th.baseBody, 36); baseBody.position.y = 0.13; robot.add(baseBody);
    for (var bi = 0; bi < 6; bi++) { var bolt = cyl(0.025, 0.025, 0.02, th.metal, 10), ba = bi * P / 3 + P / 6; bolt.position.set(0.32 * Math.cos(ba), 0.065, 0.32 * Math.sin(ba)); robot.add(bolt); }

    j1 = new T.Group(); j1.position.y = 0.2; robot.add(j1);
    var ring1 = cyl(0.25 * k, 0.25 * k, 0.04, jc(1), 36); ring1.position.y = 0.02; j1.add(ring1);
    var turret = cyl(0.22 * k, 0.24 * k, 0.2, B, 36); turret.position.y = 0.14; j1.add(turret);
    var neck = rbox(0.3 * k, 0.26, 0.3 * k, 0.05, B); neck.position.set(0.06, 0.33, 0); j1.add(neck);
    var sh = axisZ(cyl(0.17 * k, 0.17 * k, 0.34 * k, B, 36)); sh.position.set(0.15, 0.5, 0); j1.add(sh);
    var motor1 = axisX(cyl(0.08, 0.08, 0.16, D, 20)); motor1.position.set(-0.17, 0.3, 0); j1.add(motor1);
    var l1 = labelSprite(1); l1.position.set(0, 0.16, 0.3 * k); j1.add(l1);

    j2 = new T.Group(); j2.position.set(0.15, 0.5, 0); j1.add(j2);
    var hub2a = axisZ(cyl(0.12 * k, 0.12 * k, 0.03, jc(2), 32)); hub2a.position.z = 0.17 * k + 0.012; j2.add(hub2a);
    var hub2b = axisZ(cyl(0.12 * k, 0.12 * k, 0.03, jc(2), 32)); hub2b.position.z = -(0.17 * k + 0.012); j2.add(hub2b);
    var upper = link(0.145 * k, 0.115 * k, 1.0, 0.2 * k, 0.025, B); upper.position.z = 0; j2.add(upper);
    var stripe = link(0.07 * k, 0.055 * k, 1.0, 0.205 * k, 0.005, D); stripe.scale.set(1, 0.72, 1); stripe.position.y = 0.14; j2.add(stripe);
    var l2 = labelSprite(2); l2.position.set(0, 0, 0.3 * k); j2.add(l2);

    j3 = new T.Group(); j3.position.y = 1.0; j2.add(j3);
    var elbow = link(0.13 * k, 0.11 * k, 0.42, 0.24 * k, 0.03, B); elbow.rotation.z = -P / 2; elbow.position.x = -0.2; j3.add(elbow);
    var hub3a = axisZ(cyl(0.1 * k, 0.1 * k, 0.03, jc(3), 32)); hub3a.position.z = 0.12 * k + 0.012; j3.add(hub3a);
    var hub3b = axisZ(cyl(0.1 * k, 0.1 * k, 0.03, jc(3), 32)); hub3b.position.z = -(0.12 * k + 0.012); j3.add(hub3b);
    var motor3 = axisX(cyl(0.085, 0.085, 0.12, D, 20)); motor3.position.x = -0.3; j3.add(motor3);
    var l3 = labelSprite(3); l3.position.set(0, 0, 0.27 * k); j3.add(l3);

    j4 = new T.Group(); j4.position.x = 0.2; j3.add(j4);
    var ring4 = axisX(cyl(0.1 * k, 0.1 * k, 0.04, jc(4), 32)); ring4.position.x = 0.03; j4.add(ring4);
    var fore = axisX(cyl(0.07 * k, 0.085 * k, 0.56, B, 28)); fore.position.x = 0.33; j4.add(fore);
    var foreEnd = rbox(0.12, 0.15 * k, 0.17 * k, 0.04, B); foreEnd.position.x = 0.64; j4.add(foreEnd);
    var l4 = labelSprite(4); l4.position.set(0.3, 0.16 * k, 0); j4.add(l4);

    j5 = new T.Group(); j5.position.x = 0.7; j4.add(j5);
    var wristC = axisZ(cyl(0.08 * k, 0.08 * k, 0.15 * k, B, 28)); j5.add(wristC);
    var hub5a = axisZ(cyl(0.065 * k, 0.065 * k, 0.025, jc(5), 28)); hub5a.position.z = 0.075 * k + 0.01; j5.add(hub5a);
    var hub5b = axisZ(cyl(0.065 * k, 0.065 * k, 0.025, jc(5), 28)); hub5b.position.z = -(0.075 * k + 0.01); j5.add(hub5b);
    var wristB = cyl(0.065, 0.07, 0.07, D, 24); wristB.position.y = -0.06; j5.add(wristB);
    var l5 = labelSprite(5); l5.position.set(0, 0, 0.2 * k); j5.add(l5);

    j6 = new T.Group(); j6.position.y = -0.1; j5.add(j6);
    var flange = cyl(0.075, 0.075, 0.025, jc(6), 28); flange.position.y = -0.0125; j6.add(flange);
    }

    // chapadlo (všechny vzhledy)
    var palm = rbox(0.12, 0.06, 0.4, 0.02, th.metal); palm.position.y = -0.055; j6.add(palm);
    var rail = rbox(0.06, 0.02, 0.34, 0.008, D); rail.position.y = -0.093; j6.add(rail);
    function finger() {
      var f = new T.Group(), body = rbox(0.075, 0.23, 0.032, 0.012, th.fingers); f.add(body);
      var tip = rbox(0.075, 0.06, 0.012, 0.004, D); tip.position.set(0, -0.08, 0); f.add(tip);
      f.tip = tip; return f;
    }
    var fingerA = finger(), fingerB = finger();
    fingerA.position.y = fingerB.position.y = -0.205; fingerA.tip.position.z = -0.02; fingerB.tip.position.z = 0.02;
    j6.add(fingerA); j6.add(fingerB);
    var l6 = labelSprite(6); l6.position.set(0.14, -0.03, 0); j6.add(l6);
    var grip = new T.Object3D(); grip.position.y = -0.26; j6.add(grip);

    // ---- kostky, místa a balónky (podle úrovně) ----
    var cubeGeo = {};
    function makeCube(size, color) {
      var key = size.toFixed(3);
      if (!cubeGeo[key]) { var r = th.cubeBevel * size / 0.2; cubeGeo[key] = new T.ExtrudeBufferGeometry(rrect(size - 2 * r, size - 2 * r, r * 0.6), { depth: size - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 6 }); cubeGeo[key].translate(0, 0, -(size - 2 * r) / 2); }
      var m = new T.Mesh(cubeGeo[key], M(new T.Color(color).getHex()));
      m.shadow = shadow(size * 1.7); m.shadow.material = m.shadow.material.clone();
      return m;
    }
    var placeGeo = new T.CircleBufferGeometry(0.17, 40), placeMat = {};
    // štítek s písmenem vedle místa (kostka písmeno na místě zakryje)
    function badgeTex(letter, color) {
      var c = canvas(128, 128), g = c.getContext('2d'); g.scale(4 / 3, 4 / 3);
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.arc(50, 53, 40, 0, P * 2); g.fill();
      g.fillStyle = color || '#ffffff'; g.beginPath(); g.arc(48, 48, 40, 0, P * 2); g.fill();
      g.strokeStyle = color ? '#ffffff' : '#1b2230'; g.lineWidth = 5; g.stroke();
      g.fillStyle = color ? '#fff' : '#1b2230'; g.font = 'bold 54px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letter, 48, 52);
      return tex(c);
    }
    function makePlace(letter, color, star, angle) {
      var key = letter + (color || '') + (star ? '*' : '');
      if (!placeMat[key]) placeMat[key] = { pad: new T.MeshLambertMaterial({ map: placeTex(letter, color, star), transparent: true, depthWrite: false }), badge: new T.SpriteMaterial({ map: badgeTex(letter, color) }) };
      var grp = new T.Group(), m = flat(placeGeo, placeMat[key].pad, 0.006); grp.add(m);
      var b = new T.Sprite(placeMat[key].badge); b.scale.set(0.15, 0.15, 1);
      var a = (angle || 0) * P / 180; b.position.set(0.3 * Math.cos(a), 0.08, -0.3 * Math.sin(a)); grp.add(b);
      scene.add(grp); return grp;
    }
    var bGeo = new T.SphereBufferGeometry(0.09, 20, 16), knotGeo = new T.ConeBufferGeometry(0.02, 0.03, 8), strGeo = new T.CylinderBufferGeometry(0.003, 0.003, 0.3, 4);
    var strMat = new T.MeshBasicMaterial({ color: 0x8a8f99 });
    function makeBalloon(color) {
      var g = new T.Group(), mat = new T.MeshPhongMaterial({ color: new T.Color(color).getHex(), shininess: 90, specular: 0x666666 });
      var b = new T.Mesh(bGeo, mat); b.scale.set(1, 1.15, 1); g.add(b);
      var k = new T.Mesh(knotGeo, mat); k.position.y = -0.11; g.add(k);
      var st = new T.Mesh(strGeo, strMat); st.position.y = -0.27; g.add(st);
      scene.add(g); return g;
    }
    var wp = new T.Vector3();
    function updateShadows(cubes) {
      for (var i = 0; i < cubes.length; i++) {
        var c = cubes[i].mesh; c.getWorldPosition(wp);
        var hgt = Math.max(0, wp.y - cubes[i].size / 2);
        c.shadow.position.set(wp.x, 0.004, wp.z);
        var s = 1 + hgt * 0.8; c.shadow.scale.set(s, s, 1);
        c.shadow.material.opacity = 1 / (1 + hgt * 2.5);
      }
    }

    // rozměry pro kolize ramene se sebou samým (scene.js): ramenní páka, předloktí, vidlice zápěstí, zadek lokte
    var body = th.real ? {
      arm0: 0.17, arm1: 0.125, armZ: 0.11, baseX0: -0.36, baseX1: 0.23, baseZ: 0.2, baseTop: 0.45, shR: 0.18,
      fore: [0.24, 0.36, 0.48], foreR: 0.09, wrist: [[0.62, 0.095, 0.06], [0.74, 0.095, 0.06], [0.62, -0.095, 0.06], [0.74, -0.095, 0.06]],
      wbox: [0.57, 0.79, 0.07, 0.115], back: [[-0.45, 0.1], [-0.6, 0.09]]
    } : {
      arm0: 0.145 * k, arm1: 0.115 * k, armZ: 0.1 * k, baseX0: -0.25, baseX1: 0.21, baseZ: 0.15 * k, baseTop: 0.46, shR: 0.17 * k,
      fore: [0.24, 0.36, 0.48, 0.6], foreR: 0.085 * k, wrist: [[0.64, 0, 0.09 * k]],
      wbox: [0.55, 0.72, 0.1 * k, 0.1 * k], back: [[-0.33, 0.09 * k]]
    };
    return { look: name in LOOKS ? name : 'dilna', body: body, robot: robot, j1: j1, j2: j2, j3: j3, j4: j4, j5: j5, j6: j6, fingerA: fingerA, fingerB: fingerB, grip: grip, aim: aim, updateShadows: updateShadows, makeCube: makeCube, makePlace: makePlace, makeBalloon: makeBalloon };
  }

  return { build: build };
})();
