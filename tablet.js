/* Robo-ruka – tablet: blokové programování (Blockly), úrovně a spojení s televizí
   Autor: KSWDZA_AI, 20.12.2026 */
const Tablet = (() => {
  let peer, conn = null, code, ws, lost = 0, running = false, look = '', lookPending = false;
  let level = LV.get(lsGet(APP.KEY_LEVEL)) || LV.LEVELS[0], loaded = null, saveT;
  let stepping = false, lastHint = '';
  const free = { c: 'red', s: 2, heavy: false };   // volná hra: jakou kostku přidat
  const C = { start: '#f2b705', move: '#f08a1c', grip: '#2d7ff9', ctrl: '#27ae60', place: '#d35400', sense: '#00a3a3', say: '#8e44ad' };
  const jointOpts = () => [['🔴 1 základna', '1'], ['🟡 2 rameno', '2'], ['🟢 3 loket', '3'], ['🔵 4 předloktí', '4'], ['🟣 5 zápěstí', '5'], ['⚪ 6 příruba', '6']];
  const placeOpts = () => Object.keys(PLACES).map((p) => [p, p]);
  const colorOpts = () => Object.keys(COLORS).map((c) => [COLORS[c].emoji + ' ' + COLORS[c].name, c]);

  function start(c, link) {
    code = c; if (c) lsSet(APP.KEY_JOIN, code);
    show('home', false); show('tab');
    status('Načítám…');
    loadLibs(link ? ['blockly', 'blocklyBlocks', 'blocklyCs'] : ['blockly', 'blocklyBlocks', 'blocklyCs', 'peer'], (r) => {
      if (!r.blockly || !r.blocklyBlocks) return status('Nenačetly se bloky (Blockly). Je tablet online?', 'bad');
      initBlocks();
      if (link) {   // jeden tablet: televize běží ve stejné stránce
        conn = link;
        link.on('open', () => setConn(true));
        link.on('data', (m) => onData(m));
        return;
      }
      if (!r.peer) return status('Nenačetla se knihovna pro spojení (PeerJS).', 'bad');
      connectPeer();
    });
    $('bRun').onclick = runProg;
    $('bStop').onclick = () => send({ t: 'stop' });
    $('bStep').onclick = stepProg;
    $('bFull').onclick = toggleFull;
    $('bFast').onclick = () => send({ t: 'fast', on: !$('bFast').classList.contains('on') });
    $('bReset').onclick = () => { send({ t: 'reset' }); clearMarks(); };
    $('bHint').onclick = () => send({ t: 'hint' });
    $('bLevel').onclick = () => { drawLevels(); show('levels'); };
    $('bLevelsClose').onclick = () => show('levels', false);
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
  const stmt = (colour, more) => Object.assign({ previousStatement: null, nextStatement: null, colour }, more);
  const val = (name) => ({ type: 'input_value', name });
  function initBlocks() {
    // čeština v Blockly: „zaměň … za“ by děti pletlo, blok přičítá
    Object.assign(Blockly.Msg, { MATH_CHANGE_TITLE: 'změň %1 o %2', PROCEDURES_DEFNORETURN_PROCEDURE: 'můj blok', PROCEDURES_DEFNORETURN_TITLE: 'nový blok', CONTROLS_WHILEUNTIL_OPERATOR_WHILE: 'opakuj, dokud platí', CONTROLS_WHILEUNTIL_OPERATOR_UNTIL: 'opakuj, dokud neplatí' });
    def('robot_start', { message0: '▶ Když spustím', nextStatement: null, colour: C.start, tooltip: 'Program začíná tady.' }, function () { this.hat = 'cap'; this.setDeletable(false); });
    // pohyb kloubů
    def('robot_joint_by', stmt(C.move, { message0: 'otoč %1 o %2 °', args0: [{ type: 'field_dropdown', name: 'J', options: jointOpts() }, val('DEG')], inputsInline: true, tooltip: 'Otočí kloub o tolik stupňů. Minus = opačným směrem.' }));
    def('robot_joint_to', stmt(C.move, { message0: 'nastav %1 na %2 °', args0: [{ type: 'field_dropdown', name: 'J', options: jointOpts() }, val('DEG')], inputsInline: true, tooltip: 'Nastaví kloub přesně na tento úhel.' }));
    def('robot_home', stmt(C.move, { message0: '🏠 jeď domů', tooltip: 'Všechny klouby na 0°.' }));
    def('robot_speed', stmt(C.move, { message0: 'rychlost %1', args0: [{ type: 'field_dropdown', name: 'V', options: [['🐌 pomalu', '30'], ['🚶 normálně', '60'], ['🚀 rychle', '120']] }] }));
    // chapadlo
    def('robot_open', stmt(C.grip, { message0: '✋ otevři chapadlo' }));
    def('robot_close', stmt(C.grip, { message0: '✊ zavři chapadlo', tooltip: 'Když je kostka mezi prsty, chapadlo ji chytí.' }));
    // místa
    def('robot_place', { message0: '%1', args0: [{ type: 'field_dropdown', name: 'P', options: placeOpts() }], output: null, colour: C.place, tooltip: 'Místo na stole.' });
    def('robot_goto', stmt(C.place, { message0: '📍 jeď nad %1', args0: [val('P')], inputsInline: true, tooltip: 'Rameno přejede vysoko nad místo na stole. Chapadlo míří dolů.' }));
    def('robot_down', stmt(C.place, { message0: '⬇ spusť se', tooltip: 'Chapadlo sjede dolů: na stůl, na vršek kostky, nebo s kostkou na to, co je pod ní.' }));
    def('robot_up', stmt(C.place, { message0: '⬆ zvedni se', tooltip: 'Chapadlo vyjede nahoru.' }));
    // řízení
    def('robot_repeat', stmt(C.ctrl, { message0: '🔁 opakuj %1 ×', args0: [val('N')], message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }], inputsInline: true }));
    def('robot_wait', stmt(C.ctrl, { message0: '⏱ čekej %1 s', args0: [val('S')], inputsInline: true }));
    def('robot_say', stmt(C.say, { message0: '💬 řekni %1', args0: [val('X')], inputsInline: true, tooltip: 'Robot ukáže na televizi číslo nebo text.' }));
    // senzory
    def('sense_color', { message0: '🎨 barva v chapadle', output: null, colour: C.sense, tooltip: 'Barva kostky, kterou robot drží.' });
    def('sense_size', { message0: '📏 velikost v chapadle (cm)', output: 'Number', colour: C.sense, tooltip: 'Jak velká je kostka v chapadle. Prázdné chapadlo = 0.' });
    def('sense_weight', { message0: '⚖️ váha v chapadle (g)', output: 'Number', colour: C.sense, tooltip: 'Kolik váží kostka v chapadle. Prázdné chapadlo = 0.' });
    def('sense_held', { message0: '✊ držím kostku', output: 'Boolean', colour: C.sense });
    def('sense_count', { message0: '🔢 počet kostek na %1', args0: [val('P')], output: 'Number', colour: C.sense, inputsInline: true });
    def('robot_color', { message0: '%1', args0: [{ type: 'field_dropdown', name: 'C', options: colorOpts() }], output: null, colour: C.sense });

    const theme = Blockly.Theme.defineTheme('robo', {
      base: Blockly.Themes.Classic,
      componentStyles: { workspaceBackgroundColour: '#f3f5fa', toolboxBackgroundColour: '#1b2230', toolboxForegroundColour: '#fff', flyoutBackgroundColour: '#dfe5f0', flyoutOpacity: 1, scrollbarColour: '#b9c2d3' },
      fontStyle: { family: 'Segoe UI, Roboto, Arial, sans-serif', weight: 'bold', size: 13 }
    });
    ws = Blockly.inject('blockly', {
      toolbox: toolbox(level), theme, renderer: 'zelos', trashcan: true, media: LIBS.blockly[0].replace('blockly_compressed.js', 'media/'), maxInstances: { robot_start: 1 },
      zoom: { controls: true, wheel: true, startScale: 0.8, maxScale: 1.6, minScale: 0.4 },
      move: { scrollbars: true, drag: true, wheel: false }, grid: { spacing: 32, length: 2, colour: '#dde2ec', snap: false }
    });
    // vlastní bloky: jen bloky bez návratové hodnoty
    ws.registerToolboxCategoryCallback('ROBO_FN', (w) => {
      const list = [{ kind: 'label', text: 'Nový blok: přejmenuj ho, ozubeným kolečkem přidej vstupy' }, { kind: 'block', type: 'procedures_defnoreturn' }];
      Blockly.Procedures.allProcedures(w)[0].forEach(([name, params]) => list.push({ kind: 'block', type: 'procedures_callnoreturn', extraState: { name, params } }));
      return list;
    });
    loadLevel(level);
    ws.addChangeListener((e) => {
      if (e.isUiEvent || !loaded) return;
      clearTimeout(saveT); saveT = setTimeout(save, 300);
    });
  }
  function save() { if (loaded) lsSet(APP.KEY_PROG + '-' + loaded.id, JSON.stringify(Blockly.serialization.workspaces.save(ws))); }

  // panel bloků podle kapitoly: každá kapitola přidá nové
  const NUM = (n) => ({ shadow: { type: 'math_number', fields: { NUM: n } } });
  const PLACE = (p) => ({ shadow: { type: 'robot_place', fields: { P: p } } });
  function toolbox(l) {
    const has = LV.blocks(l), cats = [], B = (type, inputs, fields, extraState) => ({ kind: 'block', type, inputs, fields, extraState });
    const cat = (name, colour, contents) => { if (contents.length) cats.push({ kind: 'category', name, colour, contents }); };
    const on = (k) => has.indexOf(k) >= 0, I = (k, a) => (on(k) ? a : []);
    cat('Klouby', C.move, I('joints', [B('robot_joint_to', { DEG: NUM(45) }, { J: '2' }), B('robot_joint_by', { DEG: NUM(30) }, { J: '1' }), B('robot_home'), B('robot_speed', null, { V: '60' })]));
    cat('Chapadlo', C.grip, I('grip', [B('robot_open'), B('robot_close')]));
    cat('Místa', C.place, I('places', [B('robot_goto', { P: PLACE('A') }), B('robot_down'), B('robot_up'), B('robot_place', null, { P: 'A' })]));
    cat('Řízení', C.ctrl, [].concat(
      I('repeat', [B('robot_repeat', { N: NUM(2) })]),
      I('while', [B('controls_whileUntil', null, { MODE: 'WHILE' })]),
      I('if', [B('controls_if'), B('controls_if', null, null, { hasElse: true })]),
      I('wait', [B('robot_wait', { S: NUM(1) })])));
    cat('Senzory', C.sense, [].concat(
      I('sensors', [B('sense_color'), B('robot_color', null, { C: 'red' }), B('sense_size'), B('sense_weight'), B('sense_held')]),
      I('while', [B('sense_count', { P: PLACE('A') })])));
    cat('Porovnání', '#5b80a5', I('if', [B('logic_compare', null, { OP: 'EQ' }), B('logic_compare', { B: NUM(15) }, { OP: 'GT' }), B('logic_operation', null, { OP: 'AND' }), B('logic_operation', null, { OP: 'OR' }), B('logic_negate'), B('math_number', null, { NUM: 0 })]));
    if (on('vars')) {
      cats.push({ kind: 'category', name: 'Proměnné', colour: '#a55b80', custom: 'VARIABLE' });
      cat('Počty a řeč', C.say, [B('math_arithmetic', { A: NUM(1), B: NUM(1) }, { OP: 'ADD' }), B('math_number', null, { NUM: 0 }), B('robot_say', { X: NUM(0) })]);
    }
    if (on('func')) cats.push({ kind: 'category', name: 'Vlastní bloky', colour: '#995ba5', custom: 'ROBO_FN' });
    return { kind: 'categoryToolbox', contents: cats };
  }

  // ---- úrovně ----
  function stars() { try { return JSON.parse(lsGet(APP.KEY_STARS)) || {}; } catch (e) { return {}; } }
  function starTxt(n) { return '⭐'.repeat(n) + '☆'.repeat(3 - n); }
  function loadLevel(l) {
    if (loaded) save();
    loaded = null; level = l; lsSet(APP.KEY_LEVEL, l.id);
    ws.updateToolbox(toolbox(l));
    ws.clear();
    try { const saved = JSON.parse(lsGet(APP.KEY_PROG + '-' + l.id)); if (saved) Blockly.serialization.workspaces.load(saved, ws); } catch (e) { /* uložený program je poškozený */ }
    if (!ws.getBlocksByType('robot_start', false).length) addStart();
    loaded = l;
    $('bLevel').textContent = '📚 ' + (l.free ? 'Volná' : l.id);
    lastHint = '';
    drawGoal(l);
    const first = l.chapter.levels[0] === l;
    status(first ? `Kapitola ${l.chapter.n} – ${l.chapter.title}. ${l.chapter.learn}` : 'Slož program a stiskni Spustit.', first ? 'hint' : '');
  }
  function drawGoal(l) {
    const say = window.speechSynthesis ? '<button id="bSpeak" class="speak" title="Přečíst zadání">🔊</button>' : '';
    let h = `${say}<span class="gtx"><b>${l.free ? '' : esc(l.id) + ' '}${esc(l.title)}:</b> ${esc(l.goal)}</span>`;
    if (l.free) {
      h += '<div class="free"><span>Kostka:</span>' +
        Object.keys(COLORS).map((c) => `<button data-fc="${c}" class="sw ${free.c === c ? 'sel' : ''}" style="background:${COLORS[c].hex}" title="${COLORS[c].name}"></button>`).join('') +
        [[1, 'malá'], [2, 'střední'], [3, 'velká']].map(([k, t]) => `<button data-fs="${k}" class="${free.s === k ? 'sel' : ''}">${t}</button>`).join('') +
        `<button data-fw class="${free.heavy ? 'sel' : ''}">${free.heavy ? '🪨 těžká' : '🪶 lehká'}</button>` +
        '<span>polož na:</span>' + Object.keys(PLACES).map((p) => `<button data-fp="${p}" class="pl">${p}</button>`).join('') +
        '<span class="sep"></span><button data-fa="balloon">🎈 Balónek sem</button><button data-fa="clear">🧹 Prázdný stůl</button></div>';
    }
    $('tGoal').innerHTML = h;
    if ($('bSpeak')) $('bSpeak').onclick = speak;
    const q = (sel, fn) => $('tGoal').querySelectorAll(sel).forEach((b) => (b.onclick = () => fn(b)));
    q('[data-fc]', (b) => { free.c = b.dataset.fc; drawGoal(l); });
    q('[data-fs]', (b) => { free.s = +b.dataset.fs; drawGoal(l); });
    q('[data-fw]', () => { free.heavy = !free.heavy; drawGoal(l); });
    q('[data-fp]', (b) => send({ t: 'free', a: 'cube', p: b.dataset.fp, c: free.c, s: free.s, heavy: free.heavy }));
    q('[data-fa]', (b) => { if (b.dataset.fa !== 'clear' || confirm('Sundat ze stolu všechny kostky a balónky?')) send({ t: 'free', a: b.dataset.fa }); });
    if (ws) Blockly.svgResize(ws);
  }
  // předčítání zadání (a poslední nápovědy) hlasem tabletu
  function speak() {
    const S = window.speechSynthesis, l = loaded || level; if (!S || !l) return;
    if (S.speaking) { S.cancel(); return; }
    const txt = (l.title + '. ' + l.goal + (lastHint ? ' Nápověda: ' + lastHint : '')).replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').replace(/[„“]/g, '');
    const u = new SpeechSynthesisUtterance(txt), v = S.getVoices().find((x) => /^cs/i.test(x.lang));
    u.lang = 'cs-CZ'; u.rate = 0.95; if (v) u.voice = v;
    S.speak(u);
  }
  function pickLevel(id) {
    const l = LV.get(id); if (!l) return;
    show('levels', false);
    if (!conn || !conn.open) return status('Tablet není připojený k televizi. Úroveň se vybírá, až když je televize připojená.', 'bad');
    loadLevel(l); send({ t: 'level', id });
  }
  function drawLevels() {
    const st = stars();
    $('levelList').innerHTML = LV.CHAPTERS.map((ch) =>
      `<div class="chap"><div class="chT"><span>${ch.n}</span>${esc(ch.title)}</div><div class="chL">${esc(ch.learn)}</div><div class="chB">` +
      ch.levels.map((l) => `<button data-lv="${l.id}" class="${l === level ? 'sel' : ''}"><b>${l.id}</b> ${esc(l.title)}<i>${starTxt(st[l.id] || 0)}</i></button>`).join('') +
      '</div></div>').join('') +
      `<div class="chap"><div class="chT"><span>🧪</span>Volná hra</div><div class="chL">${esc(LV.FREE.chapter.learn)}</div><div class="chB">` +
      `<button data-lv="free" class="${level.free ? 'sel' : ''}"><b>🧪</b> Volná hra<i>vlastní stůl</i></button></div></div>`;
    $('levelList').querySelectorAll('[data-lv]').forEach((b) => (b.onclick = () => pickLevel(b.dataset.lv)));
  }
  function addStart() { const b = ws.newBlock('robot_start'); b.initSvg(); b.render(); b.moveBy(40, 40); }

  // ---- překlad bloků na program pro televizi ----
  function E(b) {
    if (!b) return { k: 'n', v: 0 };
    const f = (n) => b.getFieldValue(n), I = (n) => E(b.getInputTargetBlock(n));
    switch (b.type) {
      case 'math_number': return { k: 'n', v: +f('NUM') };
      case 'text': return { k: 's', v: f('TEXT') };
      case 'logic_boolean': return { k: 'bool', v: f('BOOL') === 'TRUE' };
      case 'robot_place': return { k: 's', v: f('P') };
      case 'robot_color': return { k: 's', v: f('C') };
      case 'variables_get': return { k: 'var', n: b.getField('VAR').getText() };
      case 'math_arithmetic': return { k: 'math', o: f('OP'), a: I('A'), b: I('B') };
      case 'logic_compare': return { k: 'cmp', o: f('OP'), a: I('A'), b: I('B') };
      case 'logic_operation': return { k: f('OP') === 'AND' ? 'and' : 'or', a: I('A'), b: I('B') };
      case 'logic_negate': return { k: 'not', a: I('BOOL') };
      case 'sense_color': return { k: 'sense', s: 'color' };
      case 'sense_size': return { k: 'sense', s: 'size' };
      case 'sense_weight': return { k: 'sense', s: 'weight' };
      case 'sense_held': return { k: 'sense', s: 'held' };
      case 'sense_count': return { k: 'count', x: I('P') };
    }
    return { k: 'n', v: 0 };
  }
  function toProg(first) {
    const out = [];
    for (let b = first; b; b = b.getNextBlock()) {
      if (!b.isEnabled()) continue;
      const f = (n) => b.getFieldValue(n), I = (n) => E(b.getInputTargetBlock(n)), S = (n) => toProg(b.getInputTargetBlock(n)), id = b.id;
      switch (b.type) {
        case 'robot_joint_by': out.push({ op: 'jointBy', id, j: +f('J'), x: I('DEG') }); break;
        case 'robot_joint_to': out.push({ op: 'jointTo', id, j: +f('J'), x: I('DEG') }); break;
        case 'robot_home': out.push({ op: 'home', id }); break;
        case 'robot_open': out.push({ op: 'open', id }); break;
        case 'robot_close': out.push({ op: 'close', id }); break;
        case 'robot_wait': out.push({ op: 'wait', id, x: I('S') }); break;
        case 'robot_speed': out.push({ op: 'speed', id, v: +f('V') }); break;
        case 'robot_goto': out.push({ op: 'goto', id, x: I('P') }); break;
        case 'robot_down': out.push({ op: 'down', id }); break;
        case 'robot_up': out.push({ op: 'up', id }); break;
        case 'robot_say': out.push({ op: 'say', id, x: I('X') }); break;
        case 'robot_repeat': out.push({ op: 'repeat', id, x: I('N'), body: S('DO') }); break;
        case 'controls_whileUntil': out.push({ op: 'while', id, until: f('MODE') === 'UNTIL', x: I('BOOL'), body: S('DO') }); break;
        case 'controls_if': {
          const c = [], bb = [];
          for (let i = 0; b.getInput('IF' + i); i++) { c.push(I('IF' + i)); bb.push(S('DO' + i)); }
          out.push({ op: 'if', id, c, b: bb, els: b.getInput('ELSE') ? S('ELSE') : null }); break;
        }
        case 'variables_set': out.push({ op: 'set', id, n: b.getField('VAR').getText(), x: I('VALUE') }); break;
        case 'math_change': out.push({ op: 'change', id, n: b.getField('VAR').getText(), x: I('DELTA') }); break;
        case 'procedures_callnoreturn': out.push({ op: 'call', id, f: f('NAME'), a: b.getVars().map((_, i) => I('ARG' + i)) }); break;
      }
    }
    return out;
  }
  // počet bloků (bez stínových čísel) pro hvězdičky
  const count = (b) => (b ? b.getDescendants(false).filter((d) => !d.isShadow() && d.isEnabled()).length : 0);
  function runProg() {
    if (!conn || !conn.open) return status('Tablet není připojený k televizi.', 'bad');
    if (running && stepping) { stepping = false; send({ t: 'next', all: true }); setRunning(true); return status('Program běží dál sám…'); }
    clearMarks();
    const { prog, n } = compile();
    if (!prog.main.length) return status('Připoj bloky pod „▶ Když spustím“.', 'bad');
    send({ t: 'run', prog, n });
  }
  // celá obrazovka: tablet hned, televizi pošle pokyn (tam ji případně potvrdí OK na ovladači)
  let fullOn = false;
  function toggleFull() {
    const want = fsCan() ? !fsIs() : !fullOn;
    fullOn = want;
    fsSet(want);
    if (code) send({ t: 'fs', on: want });   // na jednom zařízení stačí místní přepnutí
  }
  // krok za krokem: první stisk program spustí, každý další pustí jeden blok
  function stepProg() {
    if (!conn || !conn.open) return status('Tablet není připojený k televizi.', 'bad');
    if (running) { if (stepping) send({ t: 'next' }); return; }
    clearMarks();
    const { prog, n } = compile();
    if (!prog.main.length) return status('Připoj bloky pod „▶ Když spustím“.', 'bad');
    stepping = true; send({ t: 'run', prog, n, step: true });
  }
  function compile() {
    const s = ws.getBlocksByType('robot_start', false)[0];
    const prog = { main: s ? toProg(s.getNextBlock()) : [], fns: {} };
    let n = s ? count(s) - 1 : 0;
    ws.getBlocksByType('procedures_defnoreturn', false).forEach((d) => {
      if (!d.isEnabled()) return;
      prog.fns[d.getFieldValue('NAME')] = { p: d.getVars(), body: toProg(d.getInputTargetBlock('STACK')) };
      n += count(d);
    });
    return { prog, n };
  }
  window.rrTab = { compile: () => compile() };   // pro ladění v konzoli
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
      $('bFast').classList.toggle('on', !!m.fast);
      const l = LV.get(m.level);
      if (l && l !== loaded) loadLevel(l);
      else if (lookPending && LOOKS[look]) status('🎨 Vzhled na televizi: ' + LOOKS[look].name);
      lookPending = false;
    }
    if (m.t === 'running') { setRunning(true); status(stepping ? '👣 Krok za krokem.' : 'Program běží…'); }
    if (m.t === 'step') {
      const b = ws.getBlockById(m.id); if (b) { ws.highlightBlock(m.id); }
      if (m.wait) status('👣 Zvýrazněný blok se spustí, až stiskneš 👣. Tlačítkem ▶ Spustit pojede program dál sám.', 'hint');
    }
    if (m.t === 'hint') { lastHint = m.text; status(`💡 Nápověda ${m.i + 1}/${m.n}: ${m.text}`, 'hint'); }
    if (m.t === 'note') status(m.msg);
    if (m.t === 'fs' && m.ask) status('📺 Televize čeká na potvrzení: stiskni OK na ovladači televize, pak se přepne na celou obrazovku.', 'hint');
    if (m.t === 'end') {
      setRunning(false); ws.highlightBlock(null);
      if (m.id) { const b = ws.getBlockById(m.id); if (b) { b.setWarningText(m.msg); ws.highlightBlock(m.id); ws.centerOnBlock(m.id); } }
      status((m.ok ? '⭐ ' : '') + m.msg, m.ok ? 'good' : m.id ? 'bad' : '');
      if (m.ok && LV.get(m.level)) {
        const st = stars(); st[m.level] = Math.max(st[m.level] || 0, m.stars || 1); lsSet(APP.KEY_STARS, JSON.stringify(st));
        const nx = LV.LEVELS[LV.get(m.level).index + 1];
        if (nx) { const b = document.createElement('button'); b.className = 'nextBtn'; b.textContent = `Další úroveň ${nx.id} ▶`; b.onclick = () => pickLevel(nx.id); $('tMsg').appendChild(b); }
      }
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

  function setRunning(on) {
    running = on; if (!on) stepping = false;
    const c = !!(conn && conn.open);
    $('bRun').disabled = !c || (on && !stepping); $('bStop').disabled = !on; $('bStep').disabled = !c || (on && !stepping);
    $('tGoal').classList.toggle('busy', on);
  }
  function setConn(on) {
    $('tConn').textContent = on ? (code ? '📺 ' + code : '🤖') : '📺 ✗';
    $('tConn').className = 'conn ' + (on ? 'on' : 'off');
    $('bRun').disabled = !on || running; $('bStep').disabled = !on || running;
    if (on) status('Připojeno. Slož program a stiskni Spustit.');
  }
  function status(t, cls) { $('tMsg').textContent = t; $('tMsg').className = 'tmsg ' + (cls || ''); }

  return { start };
})();
