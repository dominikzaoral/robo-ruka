# Robo-ruka

Simulátor programování průmyslového robotického ramene pro děti 8–11 let. Televize ukazuje 3D rameno, tablet je programovací panel s bloky.

**Hrát:** https://dominikzaoral.github.io/robo-ruka/ · **Test televize:** https://dominikzaoral.github.io/robo-ruka/?test

Stav: v2 – 7 kapitol, 23 úrovní, senzory, 20.12.2026.

## Jak hrát
1. Na televizi otevři stránku a zvol **Tohle je televize** (nebo adresa s `?tv`).
2. Tablet naskenuje QR kód z televize, nebo zvolí **Tohle je tablet** a zadá kód.
3. Pod blok **▶ Když spustím** poskládej bloky a stiskni **Spustit**.

**Bez televize:** na úvodní obrazovce zvol **Jen tablet nebo počítač** (nebo adresa `?solo`, např. https://dominikzaoral.github.io/robo-ruka/?solo). Rameno a bloky jsou na jedné obrazovce: na šířku vedle sebe, na výšku nad sebou. Kamerou se otáčí tahem prstu nebo myši po rameni.

Úroveň se vybírá na tabletu tlačítkem 📚.

Další pomůcky na tabletu:
- **👣 Krok za krokem:** každý stisk spustí jeden blok, zvýrazněný blok je ten další. **▶ Spustit** pak pojede dál sám.
- **×2 Rychlost:** robot na televizi jezdí dvakrát rychleji (pohyby i pauzy mezi bloky). Hodí se na dlouhé úrovně. Televize si nastavení pamatuje.
- **⛶ Celá obrazovka:** přepne tablet i televizi. Televize bez stisku tlačítka na sobě celou obrazovku zapnout nesmí (pravidlo prohlížečů), proto ukáže výzvu a přepne se po stisku OK na ovladači.
- **🔊 u zadání:** přečte cíl úrovně (a poslední nápovědu) hlasem tabletu.
- **🧪 Volná hra** (poslední položka v 📚): všechny bloky a vlastní stůl. Kostku přidáš výběrem barvy, velikosti a váhy a klepnutím na místo A–F. **🎈 Balónek sem** dá balónek tam, kde je chapadlo. Televize si stůl pamatuje.

Nárazy: robot se zastaví s hlášením „Bum!“, když chapadlo, rameno nebo kostka v chapadle narazí do stolu, do kostky nebo do robota samotného (předloktí do ramene, zadek lokte do ramene, chapadlo do zápěstí, rameno do základny). Tvary pro kontrolu má každý vzhled vlastní (`body` v looks.js).

Kamera na televizi: tlačítka ◀ ▲ ▼ ▶ ＋ － ⌂ vpravo na obrazovce (v prohlížeči televize s kurzorem najeď kurzorem a zmáčkni OK), šipky na tabletu, tah myší nebo kolečko. Šipky ovladače fungují jen v prohlížeči bez kurzoru.

Televize hraje zvuky (chapadlo, prasknutí balónku, splněno, chyba). Prohlížeč je pustí až po prvním stisku tlačítka na ovladači nebo kliknutí na obrazovku. Nápověda (💡) ukáže další radu na tabletu i na televizi. Za splněnou úroveň jsou 1–3 hvězdičky podle počtu bloků.

## Kapitoly
Každá kapitola učí jeden princip programování a přidá nové bloky.

| Kapitola | Princip | Nové bloky | Úrovně |
|---|---|---|---|
| 1 Krok za krokem | sekvence | klouby, chapadlo, čekej | balónky, přenes kostku |
| 2 Místa na stole | příkazy vyšší úrovně | jeď nad místo, spusť se, zvedni se | věž, přestěhuj věž |
| 3 Opakování | cyklus s počtem | opakuj × | balónky dokola, schody, tři kostky |
| 4 Senzory a rozhodování | podmínka, a / nebo | barva, velikost, váha v chapadle, pokud … jinak, porovnání | třídění podle barvy, velikosti, váhy |
| 5 Proměnné | paměť, počítání | proměnné, počty, řekni | spočítej, zvaž, rostoucí krok |
| 6 Opakuj, dokud… | cyklus s podmínkou | opakuj dokud, počet kostek na místě | neznámý počet, zlatá kostka |
| 7 Vlastní bloky | funkce, parametry, rekurze | vlastní bloky | úklid, Hanojská věž ze 3 a 4 kostek |

Úrovně se senzory a s neznámým počtem kostek mají při každém spuštění jiné rozložení. Program musí fungovat pokaždé, ne jen náhodou.

Vzhled se přepíná na tabletu tlačítkem 🎨: **Dílna**, **Hračka**, **Laboratoř**. Dílna je oranžový průmyslový robot s nápisem „Kukoš“: černý podstavec, karusel s motorem, kabelový svazek, tři motory zápěstí za loktem, zápěstí ve vidlici. Televize začíná vždy v Dílně, přepnutí platí do zavření stránky. Jde zadat i adresou, např. `?tv&vzhled=hracka`.

## Soubory
| Soubor | Co dělá |
|---|---|
| [index.html](index.html) | obrazovky: úvod, televize, tablet, test televize |
| [common.js](common.js) | klouby, načítání knihoven, úvodní obrazovka (ES5) |
| [levels.js](levels.js) | kapitoly a úrovně: rozložení, kontrola splnění, nápovědy, hvězdičky (ES5) |
| [looks.js](looks.js) | vzhledy: prostředí, tvary a barvy ramene, kostka (ES5, three.js r110) |
| [scene.js](scene.js) | 3D scéna: pohyb, inverzní kinematika (jeď nad místo), úchop, stohování, kolize, senzory, kamera (ES5, three.js r110) |
| [tv.js](tv.js) | televize: spojení, úrovně, interpret programu (proměnné, podmínky, cykly, vlastní bloky), hlášky (ES5) |
| [test.js](test.js) | Test televize (`?test`): ES2015, WebGL, WebRTC, PeerJS, FPS, klávesy ovladače (ES5) |
| [tablet.js](tablet.js) | tablet: bloky podle kapitoly (Blockly 11), výběr úrovně, hvězdičky, překlad bloků na program pro televizi |
| [style.css](style.css) | vzhled |

## Technika
- Statické HTML a JavaScript, bez vlastního serveru. Knihovny z unpkg (záloha jsDelivr) se načítají až podle role.
- Spojení televize–tablet přes WebRTC (PeerJS). Televize si pamatuje kód, tablet se po výpadku připojí sám.
- Kód pro televizi je v ES5 kvůli starším prohlížečům chytrých TV. Tablet potřebuje moderní prohlížeč.
- Spustit vždy vrátí rameno domů a kostky na start. Úroveň a vzhled si pamatuje televize, tablet si pamatuje program ke každé úrovni a hvězdičky.

## Lokální spuštění
Ze složky s hrou:

```powershell
python -m http.server 8765
```

Pak `http://localhost:8765/?tv` a ve druhém okně `http://localhost:8765/?j=<kód z TV>`.
Pro test na skutečné TV v domácí síti spusť server s `--bind 0.0.0.0` a na TV otevři `http://<adresa PC>:8765/?test`.
