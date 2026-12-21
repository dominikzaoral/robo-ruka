/* Robo-ruka – kapitoly a úrovně (ES5, sdílí televize i tablet)
   Autor: KSWDZA_AI, 20.12.2026

   Každá kapitola učí jeden princip programování a přidá nové bloky (blocks = klíče z tabletu).
   Úroveň:
     setup(R)  rozložení světa; R() = náhoda 0–1, při každém spuštění jiné
               cubes:    [{p: místo, c: barva, s: velikost v m, w: váha v g}] – na stejném místě odspodu nahoru
               balloons: [{pose: [J1..J6]}] – balónek tam, kam dosáhne chapadlo v té poloze
     places    místa na stole, která se ukážou; colors = barevná místa; target = místo s hvězdou
     check(W, S) true = splněno, jinak text, co chybí (W = svět po doběhnutí, S = výchozí rozložení)
     par       počet bloků na tři hvězdičky */

// místa na stole: úhel základny (kloub 1), všechna ve stejné vzdálenosti od robota
var PLACES = { A: 0, B: 45, C: 90, D: -45, E: 135, F: -90 };
var PLACE_R = 0.857;
var COLORS = {
  red: { name: 'červená', hex: '#e53935', emoji: '🔴' },
  blue: { name: 'modrá', hex: '#1e63d6', emoji: '🔵' },
  yellow: { name: 'žlutá', hex: '#f5c400', emoji: '🟡' },
  green: { name: 'zelená', hex: '#2bb34a', emoji: '🟢' },
  orange: { name: 'oranžová', hex: '#ff8a1a', emoji: '🟠' }
};

var LV = (function () {
  function pick(R, a) { return a[Math.floor(R() * a.length)]; }
  function range(R, a, b) { return a + Math.floor(R() * (b - a + 1)); }
  function cube(p, c, s, w) { s = s || 0.2; return { p: p, c: c || 'yellow', s: s, w: w || Math.round(s * s * s * 18750) }; }
  function on(W, p) { var a = []; for (var i = 0; i < W.cubes.length; i++) if (W.cubes[i].place === p && !W.cubes[i].held) a.push(W.cubes[i]); a.sort(function (x, y) { return x.y - y.y; }); return a; }
  function held(W) { for (var i = 0; i < W.cubes.length; i++) if (W.cubes[i].held) return 'Program doběhl, ale kostka je pořád v chapadle.'; return null; }
  function balloons(W) { return W.balloons.popped === W.balloons.n ? true : 'Prasklo ' + W.balloons.popped + ' z ' + W.balloons.n + (W.balloons.n === 1 ? ' balónku.' : ' balónků.'); }
  // všechny kostky na místě p
  function allOn(p) { return function (W) { return held(W) || (on(W, p).length === W.cubes.length ? true : 'Na místě ' + p + ' je ' + on(W, p).length + ' z ' + W.cubes.length + ' kostek.'); }; }
  // každá kostka na místě podle pravidla rule(kostka) → místo
  function sorted(rule, what) {
    return function (W) {
      var h = held(W); if (h) return h;
      for (var i = 0; i < W.cubes.length; i++) {
        var c = W.cubes[i], want = rule(c);
        if (c.place !== want) return 'Kostka (' + what(c) + ') má být na místě ' + want + (c.place ? ', je na ' + c.place : '') + '.';
      }
      return true;
    };
  }
  function said(W, v) {
    if (!W.said.length) return 'Robot nic neřekl. Použij blok „řekni“.';
    var last = W.said[W.said.length - 1];
    return +last === v ? true : 'Robot řekl ' + last + ', správně je ' + v + '.';
  }
  function cdesc(c) { return COLORS[c.color].name; }
  function stack(R, p, n, colors, sizes, weights) {
    var a = [];
    for (var i = 0; i < n; i++) a.push(cube(p, pick(R, colors), sizes ? pick(R, sizes) : 0.16, weights ? pick(R, weights) : 0));
    return a;
  }

  var CHAPTERS = [
    {
      n: 1, title: 'Krok za krokem', learn: 'Sekvence: robot dělá příkazy jeden po druhém, přesně v pořadí, jak jsou pod sebou.',
      blocks: ['joints', 'grip', 'wait'],
      levels: [
        {
          title: 'První balónek', goal: 'Praskni balónek. Stačí otočit základnu.', par: 1, places: [],
          setup: function () { return { balloons: [{ pose: [90, 0, 0, 0, 0, 0] }] }; },
          check: balloons,
          hints: ['Najdi blok „otoč … o … °“ a připoj ho pod „Když spustím“.', 'Základna je kloub 1 (červený). Balónek je o 90° doleva.']
        },
        {
          title: 'Dva balónky', goal: 'Praskni oba balónky. Na ten dolní musíš ohnout rameno, loket i zápěstí.', par: 4, places: [],
          setup: function () { return { balloons: [{ pose: [-60, 0, 0, 0, 0, 0] }, { pose: [-60, 30, 30, 0, -60, 0] }] }; },
          check: balloons,
          hints: ['Horní balónek je o 60° doprava: otoč základnu o −60°.', 'Na dolní balónek nastav rameno (2) na 30° a loket (3) na 30°.', 'Chapadlo ještě míří šikmo. Zápěstí (5) nastav na −60°, pak míří dolů.']
        },
        {
          title: 'Přenes kostku', goal: 'Přenes kostku z místa A na hvězdu C.', par: 10, places: ['A', 'C'], target: 'C',
          setup: function () { return { cubes: [cube('A')] }; },
          check: function (W) { return held(W) || (on(W, 'C').length ? true : 'Kostka není na hvězdě C. Zkus to znovu!'); },
          hints: ['Kostka leží přímo před robotem. Chapadlo je na začátku otevřené.', 'Ke kostce dosáhneš, když nastavíš rameno (2) na 45°, loket (3) na 45° a zápěstí (5) na −90°.', 'Pak chapadlo zavři a zvedni rameno: rameno (2) nastav na 0°.', 'Hvězda C je o 90° doleva. Otoč základnu o 90°, sjeď dolů (rameno na 45°) a chapadlo otevři.']
        }
      ]
    },
    {
      n: 2, title: 'Místa na stole', learn: 'Příkazy vyšší úrovně: jeden blok „jeď nad místo“ udělá za tebe víc pohybů kloubů najednou.',
      blocks: ['places'],
      levels: [
        {
          title: 'Snadněji na hvězdu', goal: 'Přenes kostku z A na hvězdu C. Použij nové bloky: jeď nad, spusť se, zvedni se.', par: 8, places: ['A', 'C'], target: 'C',
          setup: function () { return { cubes: [cube('A')] }; },
          check: function (W) { return held(W) || (on(W, 'C').length ? true : 'Kostka není na hvězdě C.'); },
          hints: ['Postup: jeď nad A, otevři chapadlo, spusť se, zavři chapadlo, zvedni se.', 'Pak: jeď nad C, spusť se, otevři chapadlo.']
        },
        {
          title: 'Věž', goal: 'Postav věž: obě kostky dej na sebe na hvězdu C.', par: 16, places: ['A', 'B', 'C'], target: 'C',
          setup: function () { return { cubes: [cube('A', 'red'), cube('B', 'blue')] }; },
          check: allOn('C'),
          hints: ['Nejdřív přenes kostku z A na C, pak kostku z B na C.', '„Spusť se“ sjede jen na vršek věže, takže druhá kostka dosedne na první.']
        },
        {
          title: 'Přestěhuj věž', goal: 'Přestěhuj věž z A na hvězdu B tak, aby modrá byla zase dole a červená nahoře. Místo C si můžeš půjčit.', par: 24, places: ['A', 'B', 'C'], target: 'B',
          setup: function () { return { cubes: [cube('A', 'blue'), cube('A', 'red')] }; },
          check: function (W) {
            var h = held(W); if (h) return h;
            var s = on(W, 'B');
            if (s.length !== 2) return 'Na B mají být obě kostky.';
            return s[0].color === 'blue' ? true : 'Věž je obráceně: dole má být modrá.';
          },
          hints: ['Když přeneseš kostky rovnou z A na B, věž se obrátí.', 'Červenou dej nejdřív stranou na C.', 'Pak modrou z A na B a nakonec červenou z C na B.']
        }
      ]
    },
    {
      n: 3, title: 'Opakování', learn: 'Cyklus: když se něco opakuje, nepiš to víckrát. Dej to do bloku „opakuj“.',
      blocks: ['repeat'],
      levels: [
        {
          title: 'Balónky dokola', goal: 'Praskni všech 6 balónků. Ke každému se rameno skloní a zase zvedne. Použij opakování.', par: 7, places: [],
          setup: function () { var b = []; for (var a = -150; a <= 150; a += 60) b.push({ pose: [a, 35, 0, 0, 0, 0] }); return { balloons: b }; },
          check: balloons,
          hints: ['První balónek je na −150°. Nastav tam základnu.', 'Balónek praskne, když nastavíš rameno (2) na 35°. Pak ho vrať na 0°.', 'Další balónek je o 60° dál. Skloň, zvedni, otoč o 60° – to dej do „opakuj 5 ×“. Na poslední balónek se pak skloň ještě jednou.']
        },
        {
          title: 'Schody', goal: 'Praskni 4 balónky na schodech. Každý další je o kus dál a níž. Použij opakování.', par: 4, places: [],
          setup: function () { var b = []; for (var i = 0; i < 4; i++) b.push({ pose: [40 + 25 * i, 0, 15 * i, 0, 0, 0] }); return { balloons: b }; },
          check: balloons,
          hints: ['První balónek je o 40° doleva.', 'Každý další: základna o 25° dál a loket (3) o 15° víc.', 'Otoč základnu o 40°, pak opakuj 3 ×: otoč základnu o 25° a otoč loket o 15°.']
        },
        {
          title: 'Tři kostky', goal: 'Přenes všechny 3 kostky z A na hvězdu B.', par: 10, places: ['A', 'B'], target: 'B',
          setup: function () { return { cubes: [cube('A', 'green', 0.16), cube('A', 'yellow', 0.16), cube('A', 'orange', 0.16)] }; },
          check: allOn('B'),
          hints: ['Přenesení jedné kostky je 8 bloků.', 'Těch 8 bloků dej do „opakuj 3 ×“.']
        }
      ]
    },
    {
      n: 4, title: 'Senzory a rozhodování', learn: 'Podmínka: robot se podívá senzorem (barva, velikost, váha) a podle toho se rozhodne – pokud … jinak.',
      blocks: ['sensors', 'if'],
      levels: [
        {
          title: 'Červená, nebo modrá?', goal: 'Vezmi kostku z A. Červenou dej na B, modrou na D. Barva je náhodná, spusť program víckrát.', par: 13, places: ['A', 'B', 'D'], colors: { B: 'red', D: 'blue' },
          setup: function (R) { return { cubes: [cube('A', pick(R, ['red', 'blue']), 0.16)] }; },
          check: sorted(function (c) { return c.color === 'red' ? 'B' : 'D'; }, cdesc),
          hints: ['Kostku nejdřív chyť a zvedni. Senzor barvy pozná, co držíš.', 'Použij „pokud … jinak“ a v něm „barva v chapadle = červená“.', 'V části „pokud“ jeď nad B, v části „jinak“ nad D. Pak se spusť a pusť kostku.']
        },
        {
          title: 'Třídění', goal: 'Na A jsou 3 kostky. Červené dej na B, modré na D.', par: 14, places: ['A', 'B', 'D'], colors: { B: 'red', D: 'blue' },
          setup: function (R) { return { cubes: stack(R, 'A', 3, ['red', 'blue']) }; },
          check: sorted(function (c) { return c.color === 'red' ? 'B' : 'D'; }, cdesc),
          hints: ['Program z minulé úrovně dej do „opakuj 3 ×“.']
        },
        {
          title: 'Velké a malé', goal: 'Velké kostky dej na B, malé na D. Pomůže senzor velikosti.', par: 14, places: ['A', 'B', 'D'],
          setup: function (R) { return { cubes: stack(R, 'A', 3, ['yellow', 'green'], [0.12, 0.2]) }; },
          check: sorted(function (c) { return c.size > 15 ? 'B' : 'D'; }, function (c) { return c.size + ' cm'; }),
          hints: ['Velká kostka má 20 cm, malá 12 cm.', 'Podmínka: „velikost v chapadle > 15“.']
        },
        {
          title: 'Těžká kostka', goal: 'Kostky vypadají stejně, ale některé jsou těžké. Těžké dej na B, lehké na D.', par: 14, places: ['A', 'B', 'D'],
          setup: function (R) { return { cubes: stack(R, 'A', 3, ['orange'], [0.16], [100, 300]) }; },
          check: sorted(function (c) { return c.weight > 200 ? 'B' : 'D'; }, function (c) { return c.weight + ' g'; }),
          hints: ['Váhu pozná robot, až kostku zvedne.', 'Lehká váží 100 g, těžká 300 g. Podmínka: „váha v chapadle > 200“.']
        },
        {
          title: 'Velká a červená', goal: 'Jen velké červené kostky dej na B. Všechny ostatní na D.', par: 17, places: ['A', 'B', 'D'],
          setup: function (R) { return { cubes: stack(R, 'A', 4, ['red', 'blue'], [0.12, 0.2]) }; },
          check: sorted(function (c) { return c.color === 'red' && c.size > 15 ? 'B' : 'D'; }, function (c) { return cdesc(c) + ', ' + c.size + ' cm'; }),
          hints: ['Potřebuješ dvě podmínky najednou.', 'Blok „a“ spojí dvě podmínky: platí, jen když platí obě.']
        }
      ]
    },
    {
      n: 5, title: 'Proměnné', learn: 'Proměnná: robot si do ní uloží číslo a pamatuje si ho. Může ho měnit a říct.',
      blocks: ['vars'],
      levels: [
        {
          title: 'Kolik je červených?', goal: 'Přenes 4 kostky z A na B a spočítej, kolik z nich je červených. Na konci číslo řekni.', par: 19, places: ['A', 'B'],
          setup: function (R) { return { cubes: stack(R, 'A', 4, ['red', 'blue']) }; },
          check: function (W, S) {
            var n = 0; for (var i = 0; i < S.cubes.length; i++) if (S.cubes[i].c === 'red') n++;
            return held(W) || (on(W, 'B').length < 4 ? 'Na B mají být všechny 4 kostky.' : said(W, n));
          },
          hints: ['Vytvoř proměnnou „počet“ a na začátku ji nastav na 0.', 'Když držíš červenou, změň „počet“ o 1.', 'Na konci použij „řekni počet“.']
        },
        {
          title: 'Vážení', goal: 'Přenes 3 kostky z A na B a sečti jejich váhu. Na konci řekni, kolik váží dohromady.', par: 15, places: ['A', 'B'],
          setup: function (R) { return { cubes: stack(R, 'A', 3, ['yellow', 'green', 'orange'], [0.16], [50, 80, 120, 150, 210, 260]) }; },
          check: function (W, S) {
            var n = 0; for (var i = 0; i < S.cubes.length; i++) n += S.cubes[i].w;
            return held(W) || (on(W, 'B').length < 3 ? 'Na B mají být všechny 3 kostky.' : said(W, n));
          },
          hints: ['Proměnnou „celkem“ nastav na 0.', 'Po zvednutí každé kostky: změň „celkem“ o „váha v chapadle“.']
        },
        {
          title: 'Rostoucí krok', goal: 'Praskni 5 balónků. Mezery mezi nimi rostou: 30°, 60°, 90°, 120°.', par: 11, places: [],
          setup: function () { var b = [], a = -150, k = 30; for (var i = 0; i < 5; i++) { b.push({ pose: [a, 35, 0, 0, 0, 0] }); a += k; k += 30; } return { balloons: b }; },
          check: balloons,
          hints: ['Jako v „Balónky dokola“: na balónek se skloň ramenem (2) na 35° a zase zvedni.', 'Začni na −150°. Proměnnou „krok“ nastav na 30.', 'Opakuj 4×: skloň, zvedni, otoč základnu o „krok“ a změň „krok“ o 30. Na poslední balónek se skloň ještě jednou.']
        }
      ]
    },
    {
      n: 6, title: 'Opakuj, dokud…', learn: 'Cyklus s podmínkou: opakuje, dokud platí podmínka. Hodí se, když nevíš předem, kolikrát.',
      blocks: ['while'],
      levels: [
        {
          title: 'Kolik jich je?', goal: 'Na A je pokaždé jiný počet kostek. Přenes všechny na B.', par: 12, places: ['A', 'B'], target: 'B',
          setup: function (R) { return { cubes: stack(R, 'A', range(R, 2, 5), ['yellow', 'green', 'orange'], [0.12]) }; },
          check: allOn('B'),
          hints: ['„Počet kostek na A“ řekne, kolik jich tam ještě je.', 'Opakuj, dokud je „počet kostek na A > 0“.']
        },
        {
          title: 'Velké třídění', goal: 'Na A je 3 až 5 kostek. Červené dej na B, modré na D.', par: 17, places: ['A', 'B', 'D'], colors: { B: 'red', D: 'blue' },
          setup: function (R) { return { cubes: stack(R, 'A', range(R, 3, 5), ['red', 'blue'], [0.12]) }; },
          check: sorted(function (c) { return c.color === 'red' ? 'B' : 'D'; }, cdesc),
          hints: ['Spoj „opakuj, dokud“ z minulé úrovně a třídění z kapitoly 4.']
        },
        {
          title: 'Zlatá kostka', goal: 'Jedna ze žlutých kostek je zlatá a váží 500 g. Hledej shora. Lehké dej na D, zlatou na B a pak skonči.', par: 22, places: ['A', 'B', 'D'], target: 'B',
          setup: function (R) {
            var n = range(R, 3, 5), g = range(R, 0, n - 1), a = [];
            for (var i = 0; i < n; i++) a.push(cube('A', 'yellow', 0.12, i === g ? 500 : 60));
            return { cubes: a };
          },
          check: function (W) {
            var h = held(W); if (h) return h;
            var b = on(W, 'B');
            if (b.length !== 1 || b[0].weight !== 500) return 'Na B má být jen zlatá kostka.';
            return true;
          },
          hints: ['Proměnná „našel“ = 0. Opakuj, dokud „našel = 0“.', 'Uvnitř: vezmi kostku z A. Pokud váží víc než 200, dej ji na B a nastav „našel“ na 1. Jinak ji dej na D.']
        }
      ]
    },
    {
      n: 7, title: 'Vlastní bloky', learn: 'Funkce: z několika bloků si uděláš nový blok s vlastním jménem. Pak ho používáš znovu a znovu.',
      blocks: ['func'],
      levels: [
        {
          title: 'Úklid', goal: 'Kostky z A, B a D dej na hvězdu C. Udělej si blok „přenes z“ s parametrem odkud.', par: 18, places: ['A', 'B', 'C', 'D'], target: 'C',
          setup: function () { return { cubes: [cube('A', 'red', 0.16), cube('B', 'green', 0.16), cube('D', 'blue', 0.16)] }; },
          check: allOn('C'),
          hints: ['V „Vlastní bloky“ vytáhni „nový blok“ a do jeho názvu napiš „přenes z“.', 'Ozubeným kolečkem přidej vstup „odkud“. V bloku pak „jeď nad odkud“, spusť, chyť, zvedni, jeď nad C, spusť, pusť.', 'Pod „Když spustím“ pak stačí 3× „přenes z“ s A, B a D.']
        },
        {
          title: 'Hanojská věž', goal: 'Přestěhuj věž z A na hvězdu C. Vždy jen horní kostku a nikdy větší na menší. Místo B si můžeš půjčit.', par: 32, places: ['A', 'B', 'C'], target: 'C', rule: 'hanoi',
          setup: function () { return { cubes: [cube('A', 'red', 0.2), cube('A', 'orange', 0.16), cube('A', 'yellow', 0.12)] }; },
          check: function (W) {
            var h = held(W); if (h) return h;
            var s = on(W, 'C'); return s.length === 3 ? true : 'Na C mají být všechny 3 kostky.';
          },
          hints: ['Udělej si blok „přenes“ se dvěma vstupy: odkud a kam.', 'Stačí 7 přenesení: A→C, A→B, C→B, A→C, B→A, B→C, A→C.']
        },
        {
          title: 'Mistrovská věž', goal: 'Hanojská věž ze 4 kostek: z A na hvězdu C. Zkus blok, který volá sám sebe.', par: 35, places: ['A', 'B', 'C'], target: 'C', rule: 'hanoi',
          setup: function () { return { cubes: [cube('A', 'red', 0.2), cube('A', 'orange', 0.17), cube('A', 'yellow', 0.14), cube('A', 'green', 0.11)] }; },
          check: function (W) {
            var h = held(W); if (h) return h;
            var s = on(W, 'C'); return s.length === 4 ? true : 'Na C mají být všechny 4 kostky.';
          },
          hints: ['Ručně je to 15 přenesení. Jde to i chytřeji.', 'Blok „věž(n, z, na, přes)“: když n > 0, přesuň věž n−1 ze „z“ na „přes“, přenes kostku ze „z“ na „na“ a pak přesuň věž n−1 z „přes“ na „na“.', 'Pod „Když spustím“ pak jen „věž(4, A, C, B)“.']
        }
      ]
    }
  ];

  // úrovně se číslují „kapitola.úroveň“
  var LEVELS = [];
  for (var i = 0; i < CHAPTERS.length; i++) {
    var ch = CHAPTERS[i];
    for (var j = 0; j < ch.levels.length; j++) {
      var l = ch.levels[j];
      l.id = ch.n + '.' + (j + 1); l.chapter = ch; l.index = LEVELS.length;
      LEVELS.push(l);
    }
  }
  // volná hra: všechny bloky, rozložení stolu si dítě skládá samo (items mění televize)
  var FREE = {
    id: 'free', title: 'Volná hra', free: true, par: 0, index: -1, places: ['A', 'B', 'C', 'D', 'E', 'F'],
    goal: 'Vymysli si vlastní úlohu. Na tabletu přidej kostky a balónky a zkus je robotem přenést nebo praskat.',
    items: { cubes: [cube('A', 'red', 0.2), cube('A', 'blue', 0.12), cube('B', 'yellow', 0.16)], balloons: [] },
    setup: function () {
      var it = FREE.items, a = [], b = [], i;
      for (i = 0; i < it.cubes.length; i++) a.push(cube(it.cubes[i].p, it.cubes[i].c, it.cubes[i].s, it.cubes[i].w));
      for (i = 0; i < it.balloons.length; i++) b.push({ pose: it.balloons[i].pose.slice() });
      return { cubes: a, balloons: b };
    },
    check: function () { return true; },
    hints: ['Vyber na tabletu barvu, velikost a váhu kostky a pak klepni na písmeno místa, kam ji chceš položit.',
      'Balónek: napiš program, který rameno někam dovede, spusť ho a pak klepni na „Balónek sem“. Když je rameno doma, balónek se objeví kdekoli.',
      'Můžeš použít všechny bloky ze všech kapitol.']
  };
  FREE.chapter = { n: 8, title: 'Volná hra', learn: 'Všechny bloky a vlastní rozložení stolu. Vymysli si úlohu a naprogramuj ji.', blocks: [], levels: [FREE] };
  function get(id) { if (id === 'free') return FREE; for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i]; return null; }
  function newCube(p, c, s, heavy) { var k = cube(p, c, s); if (heavy) k.w *= 4; return k; }
  // bloky dostupné v úrovni: vše z dosavadních kapitol
  function blocks(l) { var a = []; for (var i = 0; i < CHAPTERS.length && CHAPTERS[i].n <= l.chapter.n; i++) a = a.concat(CHAPTERS[i].blocks); return a; }
  function stars(l, n) { return n <= l.par ? 3 : n <= Math.ceil(l.par * 1.5) ? 2 : 1; }
  return { CHAPTERS: CHAPTERS, LEVELS: LEVELS, FREE: FREE, get: get, blocks: blocks, stars: stars, newCube: newCube };
})();
