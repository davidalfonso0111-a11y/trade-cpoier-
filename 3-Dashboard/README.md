# DALFON Trading

Een trading-dashboard in vloeibaar glas: live bedragen, een gebouw waar elk account zijn eigen verdieping heeft, je trade-syncer, een coach en Jarvis.

Zonder instellingen draait het meteen in **demo-modus** met voorbeeldgegevens. Zo zie je hoe het werkt voordat je iets koppelt.

## Wat zit erin

- **Gebouw:** elk account is een verdieping. Tik erop, de deuren gaan open en je loopt langs al je trades. Beeld en licht komen uit Blender (zie `blender/`).
- **Jarvis:** druk op de knop, stel je vraag en je krijgt antwoord. Hij zegt nooit iets uit zichzelf en luistert alleen nadat je drukt. Praten werkt in Chrome, Edge en Safari; typen kan altijd.
- **Syncer:** status van de copier, stand per account, kopieën en instellingen.
- **Coach-chat:** reageert na elke TP, BE of SL en tijdens een lopende trade. Je kunt hem ook vragen stellen.
- **Live:** bedragen rollen naar hun nieuwe waarde en nieuwe trades komen vanzelf binnen, zonder te verversen.
- **Kaartjes:** maak per dag een afbeelding voor Instagram, TikTok of X. Kies welke accounts erop staan, toon of verberg bedragen en accountnamen, en kies post, story of vierkant.
- **Copier-proof:** dezelfde trade op meerdere accounts telt als één trade.
- **Eerlijk logboek:** automatisch gelogde trades kun je niet wijzigen of wissen, alleen een notitie en screenshots toevoegen.

## Zelf opzetten (ongeveer 20 minuten)

### 1. Database (Supabase, gratis)
1. Maak een account op supabase.com en een nieuw project.
2. Ga naar **SQL Editor > New query**, plak de inhoud van `supabase/schema.sql` en klik **Run**.
3. Ga naar **Project Settings > API** en noteer de **Project URL** en de **anon public** key.
4. Ga naar **Authentication > Sign In / Providers** en laat E-mail aan staan.

### 2. Online zetten (Vercel, gratis)
1. Zet deze map in een eigen GitHub-repo.
2. Ga naar vercel.com > **Add New > Project** en kies die repo.
3. Vul bij **Environment Variables** minstens deze twee in (zie `.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Klik **Deploy**. Open de link, maak een account en log in.

Op je eigen pc testen kan ook: kopieer `.env.example` naar `.env.local`, vul het in en draai `npm install` en daarna `npm run dev`.

### 3. Slimme coach en Jarvis (optioneel)
Zonder AI-sleutel geven coach en Jarvis vaste, passende antwoorden. Voor echte gesprekken zet je in Vercel `ANTHROPIC_API_KEY` (te maken op console.anthropic.com). Die sleutel blijft op de server en komt nooit in de browser. De AI werkt alleen voor ingelogde gebruikers.


### 4. Trades automatisch binnenkrijgen
Het dashboard leest de tabel `trades`. Je eigen n8n-workflow (of een ander systeem) schrijft daar elke gesloten trade in met de **service role key** en `source = 'auto'`. Gebruik die sleutel alleen in n8n, nooit in het dashboard.

Velden die het dashboard gebruikt: `user_id`, `trade_date`, `pnl_cents`, `breakeven`, `source`, `account`, `instrument`, `direction`, `contracts`, `entry_time`, `exit_time`, `duration_seconds`, `entry_price`, `exit_price`.

Voor de **lopende trade** (live open resultaat) schrijf je naar `live_positions` en wis je de rij als de trade sluit. Let op: de huidige NinjaTrader-bridge stuurt nog geen open resultaat door. Zonder die koppeling verschijnen alleen gesloten trades live.

## Instellingen
Alles staat in de omgevingsvariabelen (zie `.env.example`): naam van de app, je naam, naam van de assistent, maximaal aantal trades per dag, maximaal dagverlies, munt en taal.

## Belangrijk
- DALFON Trading is een logboek, geen financieel advies. De coach geeft nooit koop- of verkoopadvies.
- Controleer de regels van je prop firm voor je een trade copier of bot gebruikt. Bij Tradeify mag kopiëren alleen tussen je eigen accounts, in dezelfde richting.
- Jarvis gebruikt de spraakfuncties van je browser. Bij de eerste keer vraagt de browser om de microfoon toe te staan.

## Syncer vanuit het dashboard bedienen

Het paneel **Syncer** heeft drie tabbladen: live winst en verlies per account, de instellingen van de copier (testmodus, volgers, grootte, instrumenten, afronden) en een overzicht van gekopieerde trades. De instellingen werken alleen met een echte database: voer het volledige `supabase/schema.sql` uit. Daarna staat onder **Syncer > Instellingen > Koppel de copier** wat je in het configbestand van de copier zet. Zonder database zie je een demo die niets opslaat.
