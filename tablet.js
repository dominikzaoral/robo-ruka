/* Robo-ruka – tablet: blokové programování (Blockly) a spojení s televizí
   Autor: KSWDZA_AI, 20.12.2026 */
const Tablet = (() => {
  let peer, conn = null, code, ws, lost = 0, running = false, look = '', lookPending = false;
  const C = { start: '#f2b705', move: '#f08a1c', grip: '#2d7ff9', ctrl: '#27ae60' };
  const jointOpts = () => [['🔴 1 základna', '1'], ['🟡 2 rameno', '2'], ['🟢 3 loket', '3'], ['🔵 4 předloktí', '4'], ['🟣 5 zápěstí', '5'], ['⚪ 6 příruba', '6']];

  function start(c) {
    code = c; lsSet(APP.KEY_JOIN, code);
    show('home', false); show('tab');
    status('Načítám…');
    loadLibs(['blockly', 'blocklyCs', 'peer'], (r) => {
      if (!r.blockly) return status('Nenačetly se bloky (Blockly). Je tablet online?', 'bad');
      initBlocks();
      if (!r.peer) return status('Nenačetla se knihovna pro spojení (PeerJS).', 'bad');
      connectPeer();
    });
    $('bRun').onclick = runProg;
    $('bStop').onclick = () => send({ t: 'stop' });
    $('bReset').onclick = () => { send({ t: 'reset' }); clearMarks(); };
    $('bHint').onclick = () => send({ t: 'hint' });
    $('bLook').onclick = (e) => { e.stopPropagation(); $('lookMenu').classList.toggle('hidden'); drawLooks(); };
    document.addEventListener('pointerdown', (e) => { if (!$('lookMenu').contains(e.target) && e.target !== $('bLook')) $('lookMenu').classList.add('hidden'); });
    $('bClear').onclick = () => { if (confirm('Smazat celý program?')) { ws.clear(); addStart(); } };
    document.querySelectorAll('[data-cam]').forEach((b) => (b.onclick = () => send({ t: 'cam', dir: b.dataset.cam })));
    setConn(false);
  }

  // ---- bloky ----
  function def(type, json, extra) {
    Blockly.Blocks[type] = { init() { this.jsonInit(json); if (extra) extra.call(this); } };
  }
  function initBlocks() {
    def('robot_start', { message0: '▶ Když spustím', nextStatement: null, colour: C.start, tooltip: 'Program začíná tady.' }, function () { this.hat = 'cap'; this.setDeletable(false); });
    def('robot_joint_by', {
      message0: 'otoč %1 o %2 °', args0: [{ type: 'field_dropdown', name: 'J', options: jointOpts() }, { type: 'field_number', name: 'DEG', value: 30, min: -360, max: 360, precision: 1 }],
      previousStatement: null, nextStatement: null, colour: C.move, tooltip: 'Otočí kloub o tolik stupňů. Minus = opačným směrem.'
    });
    def('robot_joint_to', {
      message0: 'nastav %1 na %2 °', args0: [{ type: 'field_dropdown', name: 'J', options: jointOpts() }, { type: 'field_number', name: 'DEG', value: 45, min: -360, max: 360, precision: 1 }],
      previousStatement: null, nextStatement: null, colour: C.move, tooltip: 'Nastaví kloub přesně na tento úhel.'
    });
    def('robot_home', { message0: '🏠 jeď domů', previousStatement: null, nextStatement: null, colour: C.move, tooltip: 'Všechny klouby na 0°.' });
    def('robot_speed', {
      message0: 'rychlost %1', args0: [{ type: 'field_dropdown', name: 'V', options: [['🐌 pomalu', '30'], ['🚶 normálně', '60'], ['🚀 rychle', '120']] }],
      previousStatement: null, nextStatement: null, colour: C.move
    });
    def('robot_open', { message0: '✋ otevři chapadlo', previousStatement: null, nextStatement: null, colour: C.grip });
    def('robot_close', { message0: '✊ zavři chapadlo', previousStatement: null, nextStatement: null, colour: C.grip, tooltip: 'Když je kostka mezi prsty, chapadlo ji chytí.' });
    def('robot_repeat', {
      message0: '🔁 opakuj %1 ×', args0: [{ type: 'field_number', name: 'N', value: 2, min: 1, max: 20, precision: 1 }],
      message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }],
      previousStatement: null, nextStatement: null, colour: C.ctrl
    });
    def('robot_wait', {
      message0: '⏱ čekej %1 s', args0: [{ type: 'field_number', name: 'S', value: 1, min: 0, max: 10, precision: 0.1 }],
      previousStatement: null, nextStatement: null, colour: C.ctrl
    });

    const B = (type, fields) => ({ kind: 'block', type, fields });
    const toolbox = {
      kind: 'flyoutToolbox',
      contents: [
        { kind: 'label', text: 'Pohyb' },
        B('robot_joint_to', { J: '2', DEG: 45 }), B('robot_joint_by', { J: '1', DEG: 30 }), B('robot_home'), B('robot_speed', { V: '60' }),
        { kind: 'label', text: 'Chapadlo' },
        B('robot_open'), B('robot_close'),
        { kind: 'label', text: 'Řízení' },
        B('robot_repeat'), B('robot_wait')
      ]
    };
    const theme = Blockly.Theme.defineTheme('robo', {
      base: Blockly.Themes.Classic,
      componentStyles: { workspaceBackgroundColour: '#f3f5fa', flyoutBackgroundColour: '#dfe5f0', flyoutOpacity: 1, scrollbarColour: '#b9c2d3' },
      fontStyle: { family: 'Segoe UI, Roboto, Arial, sans-serif', weight: 'bold', size: 13 }
    });
    ws = Blockly.inject('blockly', {
      toolbox, theme, renderer: 'zelos', trashcan: true, media: LIBS.blockly[0].replace('blockly_compressed.js', 'media/'), maxInstances: { robot_start: 1 },
      zoom: { controls: true, wheel: true, startScale: 0.85, maxScale: 1.6, minScale: 0.5 },
      move: { scrollbars: true, drag: true, wheel: false }, grid: { spacing: 32, length: 2, colour: '#dde2ec', snap: false }
    });
    try { const saved = JSON.parse(lsGet(APP.KEY_PROG)); if (saved) Blockly.serialization.workspaces.load(saved, ws); } catch (e) { /* uložený program je poškozený */ }
    if (!ws.getBlocksByType('robot_start', false).length) addStart();
    let t;
    ws.addChangeListener((e) => {
      if (e.isUiEvent) return;
      clearTimeout(t); t = setTimeout(() => lsSet(APP.KEY_PROG, JSON.stringify(Blockly.serialization.workspaces.save(ws))), 300);
    });
  }
  function addStart() { const b = ws.newBlock('robot_start'); b.initSvg(); b.render(); b.moveBy(40, 40); }

  function toProg(first) {
    const out = [];
    for (let b = first; b; b = b.getNextBlock()) {
      if (!b.isEnabled()) continue;
      const f = (n) => b.getFieldValue(n), id = b.id;
      switch (b.type) {
        case 'robot_joint_by': out.push({ op: 'jointBy', id, j: +f('J'), deg: +f('DEG') }); break;
        case 'robot_joint_to': out.push({ op: 'jointTo', id, j: +f('J'), deg: +f('DEG') }); break;
        case 'robot_home': out.push({ op: 'home', id }); break;
        case 'robot_open': out.push({ op: 'open', id }); break;
        case 'robot_close': out.push({ op: 'close', id }); break;
        case 'robot_wait': out.push({ op: 'wait', id, s: +f('S') }); break;
        case 'robot_speed': out.push({ op: 'speed', id, v: +f('V') }); break;
        case 'robot_repeat': out.push({ op: 'repeat', id, n: +f('N'), body: toProg(b.getInputTargetBlock('DO')) }); break;
      }
    }
    return out;
  }
  function runProg() {
    if (!conn || !conn.open) return status('Tablet není připojený k televizi.', 'bad');
    clearMarks();
    const s = ws.getBlocksByType('robot_start', false)[0];
    const prog = s ? toProg(s.getNextBlock()) : [];
    if (!prog.length) return status('Připoj bloky pod „▶ Když spustím“.', 'bad');
    send({ t: 'run', prog });
  }
  function clearMarks() {
    ws.highlightBlock(null);
    ws.getAllBlocks(false).forEach((b) => b.setWarningText(null));
  }

  // ---- spojení ----
  function connectPeer() {
    status('Hledám televizi ' + code + '…');
    peer = new Peer();
    peer.on('open', () => { if (!conn || !conn.open) connect(); });
    peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { /* nic */ } });
    peer.on('error', (e) => {
      if (e.type === 'peer-unavailable') { status(`Televize s kódem ${code} se nenašla. Běží na ní Robo-ruka? Zkouším to znovu…`, 'bad'); setTimeout(retry, 4000); return; }
      status('Chyba sítě: ' + e.type, 'bad');
    });
  }
  function connect() {
    const c = peer.connect(APP.PREFIX + code, { reliable: true });
    const old = conn; conn = c;
    if (old && old.open) { try { old.close(); } catch (e) { /* nic */ } }
    c.on('open', () => { if (c !== conn) return; lost = 0; setConn(true); });
    c.on('data', (m) => { if (c === conn) onData(m); });
    c.on('close', () => { if (c !== conn) return; setConn(false); lost = lost || Date.now(); status('Spojení s televizí se ztratilo. Zkouším to znovu…', 'bad'); setTimeout(retry, 3000); });
  }
  function retry() { if (conn && conn.open) return; peer.open ? connect() : peer.reconnect(); }
  const send = (m) => { if (conn && conn.open) conn.send(m); };

  function onData(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'state') {
      look = m.look || look; drawLooks(); setRunning(!!m.running);
      if (lookPending && LOOKS[look]) status('🎨 Vzhled na televizi: ' + LOOKS[look].name);
      else status('Připojeno. Úloha: ' + m.mission + '. Slož program a stiskni Spustit.');
      lookPending = false;
    }
    if (m.t === 'running') { setRunning(true); status('Program běží…'); }
    if (m.t === 'step') { const b = ws.getBlockById(m.id); if (b) { ws.highlightBlock(m.id); } }
    if (m.t === 'hint') status(`💡 Nápověda ${m.i + 1}/${m.n}: ${m.text}`, 'hint');
    if (m.t === 'end') {
      setRunning(false); ws.highlightBlock(null);
      if (m.id) { const b = ws.getBlockById(m.id); if (b) { b.setWarningText(m.msg); ws.highlightBlock(m.id); ws.centerOnBlock(m.id); } }
      status((m.ok ? '⭐ ' : '') + m.msg, m.ok ? 'good' : m.id ? 'bad' : '');
    }
  }

  // přepínač vzhledu: náhled = barva pozadí, ramene a stolu
  const hx = (c) => '#' + ('000000' + c.toString(16)).slice(-6);
  function drawLooks() {
    const m = $('lookMenu');
    m.innerHTML = '<div class="lh">Vzhled na televizi</div>' + Object.keys(LOOKS).map((k) => {
      const L = LOOKS[k];
      return `<button data-look="${k}" class="${k === look ? 'sel' : ''}" ${conn && conn.open ? '' : 'disabled'}>` +
        `<span class="sw" style="background:linear-gradient(${L.bg[0]},${L.bg[1]})"><b style="background:${hx(L.tableEdge)}"></b><i style="background:${hx(L.body)}"></i></span>${esc(L.name)}${k === look ? ' ✓' : ''}</button>`;
    }).join('');
    m.querySelectorAll('button').forEach((b) => (b.onclick = () => { lookPending = true; send({ t: 'look', look: b.dataset.look }); m.classList.add('hidden'); status('Měním vzhled na ' + LOOKS[b.dataset.look].name + '…'); }));
  }

  function setRunning(on) { running = on; $('bRun').disabled = on; $('bStop').disabled = !on; }
  function setConn(on) {
    $('tConn').textContent = on ? '📺 ' + code : '📺 ✗';
    $('tConn').className = 'conn ' + (on ? 'on' : 'off');
    $('bRun').disabled = !on || running;
  }
  function status(t, cls) { $('tMsg').textContent = t; $('tMsg').className = 'tmsg ' + (cls || ''); }

  return { start };
})();
