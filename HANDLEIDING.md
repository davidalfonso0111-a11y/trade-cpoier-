# Trading-syncer: handleiding

Dit pakket bestaat uit drie onderdelen. Je kunt ze los gebruiken.

| Onderdeel | Wat het doet | Map |
|---|---|---|
| Copier | Jij tradet op 1 account, je andere accounts doen mee | `1-Copier` |
| Coach | Bewaakt je regels op Telegram: venster, max trades, lockout | `2-Coach` |
| Dashboard | Mooi dashboard met je trades, trading cards en Jarvis | `3-Dashboard` |

Je hebt nodig: Windows-pc of VPS met NinjaTrader 8 en je prop-accounts verbonden (Tradovate-verbinding), voor de coach een eigen n8n en een eigen Telegram-bot, en voor het dashboard een eigen Supabase- en Vercel-account.

## Belangrijk vooraf

- **Alleen je eigen accounts.** Kopieer nooit naar accounts van anderen. Tradeify en andere firms staan kopieren alleen toe tussen accounts die jij zelf bezit en beheert.
- **Alleen dezelfde richting, geen hedging.** De syncer kopieert nooit de andere kant op en weigert een kopie als een volger al in de tegengestelde richting staat.
- **Niet tussen verschillende firms.** Kopieer niet van de ene firm naar de andere.
- **Check de regels van je firm.** Sommige firms willen automatisering melden of laten goedkeuren. Dat is jouw verantwoordelijkheid.
- **Test eerst op een sim-account** en in testmodus. De code is niet door de maker gecompileerd op een echte NinjaTrader. Geef een foutmelding bij het compileren door met een foto van het Log-venster.

---

## 1. Copier (TradingSyncer)

### Installeren
1. Open NinjaTrader. Kies **New > NinjaScript Editor**.
2. Klik met rechts op de map **AddOns** en kies **New AddOn**. Geef hem de naam `TradingSyncer`. Verwijder alle code in het nieuwe bestand.
3. Open `TradingSyncer.cs` uit dit pakket, kopieer alles en plak het in het bestand.
4. Druk op **F5** (compileren). Onderin staat "Compile succeeded". Staan er rode fouten, maak dan een foto van het venster.
5. Sluit de editor. Open NinjaTrader eenmalig opnieuw of laat hem staan: de add-on start vanzelf.

### Instellen
1. Na de eerste start maakt hij zelf een voorbeeldbestand: `Documenten\NinjaTrader 8\TradingSyncer.config.txt`. Of kopieer `TradingSyncer.config.txt` uit dit pakket naar die map.
2. Open het bestand in Kladblok en vul in:
   - `master=` de naam van het account waarop jij tradet, exact zoals in NinjaTrader.
   - Een regel `volger=` per account dat moet meedoen.
3. Opslaan is genoeg. Het bestand wordt elke 10 seconden herlezen.

Instellingen per volger:

| Instelling | Betekenis |
|---|---|
| `aan=ja/nee` | Account tijdelijk uit- of aanzetten |
| `modus=vast` | Altijd `waarde` contracten |
| `modus=factor` | Aantal van het hoofdaccount x `waarde` (0.5 is de helft, 2 is dubbel) |
| `instrumenten=MNQ,NQ` | Alleen deze instrumenten kopieren. Leeg = alles |
| `max=10` | Zoveel contracten mag dit account maximaal tegelijk open hebben |

Algemeen: `afronden=dichtbij/omlaag/omhoog` bepaalt hoe 1,5 contract wordt afgerond. Met `telegram_token` en `telegram_chat` krijg je een melding op Telegram als een kopie mislukt. Dan gaat hij gewoon door met de andere accounts.

### Wat wordt gekopieerd
- Instappen (market en limit): zodra jouw order gevuld is, volgen de andere accounts met een marktorder.
- Bijkopen en deels sluiten, naar verhouding.
- Helemaal sluiten, ook als jouw stop of target geraakt wordt.
- Stop en target: ze worden op de volgers nagebouwd. Verschuif je ze op het hoofdaccount, dan schuiven ze mee. Wordt er een weggehaald, dan gaat hij ook weg.

### Eerste test (belangrijk)
1. Laat `testmodus=ja` staan. Open het **Log** of **Output**-venster in NinjaTrader.
2. Doe een kleine trade op het hoofdaccount. In het Log staat dan "TEST: zou op ... doen". Zie je dat voor de juiste accounts met de juiste aantallen, dan werkt het.
3. Zet daarna `testmodus=nee` en test eerst met sim-accounts, dan met 1 micro-contract.

### Als het niet werkt
- Niets gebeurt: staat `master=` exact goed? Hoofdletters tellen mee.
- "Volger niet gevonden": het account is niet verbonden of de naam klopt niet.
- Order geweigerd: de melding noemt de reden van de broker (bijvoorbeeld te weinig marge). De andere accounts gaan gewoon door.

---

## 2. Coach (Telegram + bewaking)

### n8n-sjabloon importeren
1. Maak in n8n drie **Data tables** met deze kolommen (alles tekst, tenzij anders gezegd):
   - `trading_dagen`: datum, gesloten (ja/nee), sessie_open (ja/nee), stopreden, start_reden, pauze_tot, verlies_totaal (getal), regels_gevolgd, trigger_reden, trade_lopend (ja/nee), setup_vraag_om, setup_antwoord, grace_tot, rest_trade (ja/nee), toegang_gemeld (ja/nee), hartslag, open_posities (getal), offline_gemeld (ja/nee)
   - `trading_trades`: datum, nr (getal), uitslag, tijd
   - `trading_instellingen`: chat_id, partner_chat_id
   - `trading_uitleg`: trade_key, datum, omschrijving, uitslag, dash_id, status, stap (getal), volgende_om, tekst, fotos (getal), partner_gemeld (ja/nee)
2. Maak een Telegram-bot via @BotFather en zet het token in een Telegram-credential in n8n.
3. Kies in n8n **Import from file** en kies `Coach-sjabloon.n8n.json`.
4. Koppel bij elke node met een rode markering je eigen credential of data table. De dataTable-nodes hebben de naam van de tabel erbij.
5. Pas het blok **JOUW INSTELLINGEN** bovenin aan in de drie nodes *Beslis volgens regels*, *Maak dashboardrij* en *Bepaal lockout*. Overal hetzelfde: geheim, venster, tijdzone, maximaal aantal trades, daglimiet, aantal verliezen, feestdagen. Woon je niet in Nederland of Belgie, vervang dan ook `Europe/Brussels` in de nodes *Haal dag vandaag*, *Haal trades vandaag* en *Haal dag voor status*.
6. Zet de workflow op **Active**.

### TradingCoachBridge (NinjaTrader)
1. Installeer `TradingCoachBridge.cs` op dezelfde manier als de syncer (NewAddOn, plakken, F5).
2. Vul bovenin de drie regels in: `WebhookUrl`, `StatusUrl` en `Secret` (gelijk aan `GEHEIM` in n8n). Pas venster en tijdzone aan als je ze in n8n anders hebt gezet.
3. Gebruik je de copier? Zet dan de namen van je **volger-accounts** in `CopierVolgers`, bijvoorbeeld `{ "VOLGER1", "VOLGER2" }`. Dan telt de coach een gekopieerde trade als 1 trade. De bewaking (venster en lockout) geldt nog steeds voor alle accounts.
4. De bridge opent nooit zelf een positie. Hij bewaakt alleen en sluit buiten je venster.

---

## 3. Dashboard (Goudboek)

Het stappenplan staat in `3-Dashboard/README.md`: Supabase-schema, Vercel, optioneel een AI-sleutel voor de coach, en het koppelen aan je trades. Elke vriend heeft zijn eigen dashboard en zijn eigen Supabase-project nodig. Zet nooit je service-role-sleutel in het dashboard zelf, alleen in n8n.

In de n8n-sjabloon staat de node *Log in dashboard*. Zet daar je eigen Supabase-credential in en vul `DASHBOARD_USER_ID` in het instellingenblok in.

---

### Instellingen aanpassen vanuit het dashboard

Je kunt de copier ook vanuit het dashboard bedienen: testmodus aan of uit, welke volgers meedoen, vast aantal of factor, maximum, instrumenten en afronden. Daarvoor heeft het dashboard een echte database nodig (zie `3-Dashboard/README.md`).

1. Voer het bestand `3-Dashboard/supabase/schema.sql` uit in Supabase (SQL Editor). Daarin staan ook de tabel en functie voor de syncer.
2. Open het dashboard, ga naar **Syncer > Instellingen** en kies je hoofdaccount en volgers. Druk op **Opslaan**.
3. Onderaan staat **Koppel de copier** met drie regels (`dashboard_url`, `dashboard_key`, `dashboard_geheim`). Zet ze in `TradingSyncer.config.txt` op je VPS en haal het # ervoor weg.
4. Binnen een halve minuut staat bovenaan het paneel **Copier verbonden**. Wijzigingen in het dashboard worden binnen ongeveer 15 seconden toegepast, tijdens een open positie binnen ongeveer 4 seconden.

Veiligheid:

- Zolang de copier de instellingen uit het dashboard nog niet heeft, staat de testmodus **altijd aan**.
- Alleen als je in het dashboard de testmodus uitzet en dat bevestigt, worden orders echt geplaatst. Een onbekende of kapotte waarde laat de testmodus aan staan.
- Met `harde_max=` in het configbestand op je VPS stel je een grens in die het dashboard nooit kan overschrijden.
- De copier kan niets wijzigen in je database, behalve zijn eigen status. Houd de geheime code privé.
- Valt de verbinding weg, dan werkt de copier door met de laatst bekende instellingen.

Het tabblad **Live per account** toont per account het open resultaat, het gerealiseerde resultaat en het totaal. Die cijfers komen live van de copier. Gerealiseerd is het resultaat sinds NinjaTrader de laatste keer is gereset.

## Veelgestelde vragen

**Telt de coach een gekopieerde trade als 1?** Ja, als je de volger-accounts in `CopierVolgers` zet. Anders telt de coach elke kopie apart.

**Kunnen we het ook voor Tradovate Group Trading gebruiken?** Dit pakket is een alternatief daarvoor. Gebruik het een of het ander, niet allebei tegelijk, anders krijg je dubbele trades.

**Mijn firm verbiedt automatisering.** Gebruik dan alleen de coach en het dashboard. De coach opent nooit posities.
