# Robo-ruka

Simulátor programování průmyslového robotického ramene pro děti 8–11 let. Televize ukazuje 3D rameno, tablet je programovací panel s bloky.

**Hrát:** https://dominikzaoral.github.io/robo-ruka/ · **Test televize:** https://dominikzaoral.github.io/robo-ruka/?test

Stav: prototyp v1, 20.12.2026.

## Jak hrát
1. Na televizi otevři stránku a zvol **Tohle je televize** (nebo adresa s `?tv`).
2. Tablet naskenuje QR kód z televize, nebo zvolí **Tohle je tablet** a zadá kód.
3. Pod blok **▶ Když spustím** poskládej bloky a stiskni **Spustit**.

Úloha 1: přenést kostku na zelené pole. Nápověda (💡) ukáže další radu na tabletu i na televizi.

Vzhled se přepíná na tabletu tlačítkem 🎨: **Dílna**, **Hračka**, **Laboratoř**. Televize si vzhled pamatuje. Jde zadat i adresou, např. `?tv&vzhled=hracka`.

## Soubory
| Soubor | Co dělá |
|---|---|
| [index.html](index.html) | obrazovky: úvod, televize, tablet, test televize |
| [common.js](common.js) | klouby, úlohy, načítání knihoven, úvodní obrazovka (ES5) |
| [looks.js](looks.js) | vzhledy: prostředí, tvary a barvy ramene, kostka (ES5, three.js r110) |
| [scene.js](scene.js) | 3D scéna: pohyb, úchop, kolize, kamera (ES5, three.js r110) |
| [tv.js](tv.js) | televize: spojení, provádění programu, hlášky (ES5) |
| [test.js](test.js) | Test televize (`?test`): ES2015, WebGL, WebRTC, PeerJS, FPS, klávesy ovladače (ES5) |
| [tablet.js](tablet.js) | tablet: bloky (Blockly 11), odeslání programu, zvýraznění běžícího bloku |
| [style.css](style.css) | vzhled |

## Technika
- Statické HTML a JavaScript, bez vlastního serveru. Knihovny z unpkg (záloha jsDelivr) se načítají až podle role.
- Spojení televize–tablet přes WebRTC (PeerJS). Televize si pamatuje kód, tablet se po výpadku připojí sám.
- Kód pro televizi je v ES5 kvůli starším prohlížečům chytrých TV. Tablet potřebuje moderní prohlížeč.
- Spustit vždy vrátí rameno domů a kostku na start.

## Lokální spuštění
Ze složky s hrou:

```powershell
python -m http.server 8765
```

Pak `http://localhost:8765/?tv` a ve druhém okně `http://localhost:8765/?j=<kód z TV>`.
Pro test na skutečné TV v domácí síti spusť server s `--bind 0.0.0.0` a na TV otevři `http://<adresa PC>:8765/?test`.
