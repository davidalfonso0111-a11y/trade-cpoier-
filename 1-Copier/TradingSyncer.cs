#region Using declarations
using System;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.Globalization;
using System.IO;
using System.Net;
using System.Text;
using System.Timers;
using NinjaTrader.Cbi;
using NinjaTrader.NinjaScript;
#endregion

// Trading-syncer voor NinjaTrader 8: een trade-copier voor je EIGEN accounts.
//
// Wat hij doet:
// - Jij tradet op 1 hoofdaccount (master). De andere accounts (volgers) doen dezelfde trade na.
// - Instap, bijkopen, deels sluiten en helemaal sluiten worden gekopieerd.
// - Stop en target worden gespiegeld, en schuif je ze op het hoofdaccount, dan schuiven ze mee.
// - Per volger stel je in: aan/uit, vast aantal of vermenigvuldiger, welke instrumenten, maximum.
// - Lukt een kopie niet, dan krijg je een melding op Telegram en gaat hij door met de rest.
//
// Wat hij NOOIT doet:
// - Een trade in de tegenovergestelde richting kopieren (geen hedging, geen omkeren).
// - Iets doen met accounts die niet in het instellingenbestand staan.
// - Zelf een trade bedenken: zonder trade op het hoofdaccount gebeurt er niets.
//
// Instellingen staan in: Documenten\NinjaTrader 8\TradingSyncer.config.txt (wordt elke 10 seconden herlezen).
// Wil je ze aanpassen vanuit het dashboard? Vul dan dashboard_url, dashboard_key en dashboard_geheim in (zie de handleiding).
// Dan haalt de copier master, testmodus, afronden en de volgers op uit het dashboard, en meldt hij zijn status en de stand per account terug.
// Zolang hij de instellingen uit het dashboard nog niet heeft, staat de testmodus altijd AAN. Met harde_max in het bestand zet je een grens
// die het dashboard nooit kan overschrijden.
// Zet 'testmodus=ja' om alleen mee te kijken zonder te handelen.
namespace NinjaTrader.NinjaScript.AddOns
{
	public class TradingSyncer : AddOnBase
	{
		private const string Voorvoegsel = "SYN:";

		private class Volger
		{
			public string Naam = "";
			public bool Aan = true;
			public bool Vast = false;          // true: vast aantal, false: vermenigvuldiger
			public double Waarde = 1;
			public HashSet<string> Instrumenten = new HashSet<string>();   // leeg = alles
			public int Max = 10;               // maximum aantal contracten open op dit account
		}

		private class Inst
		{
			public string Master = ""; public string Token = ""; public string Chat = ""; public string Afronden = "dichtbij";
			public bool Test = true;
			public string Url = ""; public string Key = ""; public string Geheim = ""; public int HardeMax = 0;
			public List<Volger> Volgers = new List<Volger>();
		}

		private class Taak
		{
			public string Soort;               // "sluit" of "open"
			public DateTime Klaar;
			public Instrument Instr;
			public int Richting;
			public int Aantal;
		}

		private string master = "";
		private string tgToken = "";
		private string tgChat = "";
		private string afronden = "dichtbij";   // dichtbij, omlaag, omhoog
		private bool testmodus = true;
		private string dashUrl = "";
		private string dashKey = "";
		private string dashGeheim = "";
		private int hardeMax = 0;                       // 0 = geen harde grens
		private string remoteTekst = "";                // laatste instellingen uit het dashboard
		private volatile bool remoteNieuw;
		private volatile bool ophalenBezig;
		private DateTime laatsteOphalen = DateTime.MinValue;
		private DateTime laatsteOphaalFout = DateTime.MinValue;
		private bool dashboardActief;
		private int meldingen;
		private string laatsteActie = "";
		private readonly List<Volger> volgers = new List<Volger>();
		private string pad;
		private DateTime configTijd = DateTime.MinValue;
		private DateTime laatsteCheck = DateTime.MinValue;

		private readonly object slot = new object();
		private Timer klok;
		private volatile bool bezig;
		private Account masterRek;
		private readonly HashSet<string> ingeschreven = new HashSet<string>();
		private readonly Dictionary<string, int> masterNet = new Dictionary<string, int>();
		private readonly Dictionary<string, Order> spiegel = new Dictionary<string, Order>();   // masterOrderId|volger -> order op de volger
		private readonly List<Taak> taken = new List<Taak>();
		private readonly Dictionary<string, DateTime> laatsteMelding = new Dictionary<string, DateTime>();
		private int tikken;

		protected override void OnStateChange()
		{
			try
			{
				if (State == State.SetDefaults)
				{
					Name = "TradingSyncer";
				}
				else if (State == State.Active)
				{
					try { ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12; } catch { }
					pad = Path.Combine(NinjaTrader.Core.Globals.UserDataDir, "TradingSyncer.config.txt");
					if (!File.Exists(pad))
					{
						try { File.WriteAllText(pad, Voorbeeld(), Encoding.UTF8); Schrijf("Voorbeeld-instellingen gemaakt: " + pad); } catch { }
					}
					LeesConfig(true);
					Account.AccountStatusUpdate += OnAccountStatus;
					Abonneer();
					klok = new Timer(1000);
					klok.Elapsed += (s, a) =>
					{
						if (bezig) return;
						bezig = true;
						try { Tik(); }
						catch (Exception ex) { Schrijf("TradingSyncer fout in timer: " + ex.Message); }
						finally { bezig = false; }
					};
					klok.AutoReset = true;
					klok.Start();
					Schrijf("TradingSyncer actief. Hoofdaccount: " + (master == "" ? "(nog niet ingesteld)" : master)
						+ ". Volgers: " + volgers.Count + ". Testmodus: " + (testmodus ? "AAN (er wordt niets gekopieerd)" : "UIT"));
				}
				else if (State == State.Terminated)
				{
					Account.AccountStatusUpdate -= OnAccountStatus;
					if (klok != null) { klok.Stop(); klok.Dispose(); klok = null; }
					lock (Account.All)
					{
						foreach (Account a in Account.All)
						{
							a.ExecutionUpdate -= OnMasterExecutie;
							a.OrderUpdate -= OnVolgerOrder;
						}
					}
					ingeschreven.Clear();
				}
			}
			catch (Exception ex)
			{
				Schrijf("TradingSyncer FOUT in " + State + ": " + ex.Message);
			}
		}

		// ---------- instellingen ----------
		private static string Voorbeeld()
		{
			return "# TradingSyncer instellingen. Regels met # ervoor worden genegeerd.\r\n"
				+ "# Je hoeft NinjaTrader niet te herstarten: dit bestand wordt elke 10 seconden herlezen.\r\n\r\n"
				+ "# Het account waarop JIJ tradet (de naam exact zoals in NinjaTrader)\r\n"
				+ "master=VUL_HIER_JE_HOOFDACCOUNT_IN\r\n\r\n"
				+ "# ja = alleen meekijken, er wordt niets gekopieerd. Zet op nee als het log klopt.\r\n"
				+ "testmodus=ja\r\n\r\n"
				+ "# Afronden van aantallen bij een vermenigvuldiger: dichtbij, omlaag of omhoog\r\n"
				+ "afronden=dichtbij\r\n\r\n"
				+ "# Telegram-melding als een kopie mislukt (optioneel). Token = van jouw eigen bot via @BotFather.\r\n"
				+ "telegram_token=\r\n"
				+ "telegram_chat=\r\n\r\n"
				+ "# Instellingen aanpassen vanuit het dashboard? Vul deze drie regels in (staan in het dashboard onder Syncer > Koppel de copier).\r\n"
				+ "# Dan komen master, testmodus, afronden en de volgers uit het dashboard. Tot dat gelukt is staat de testmodus altijd aan.\r\n"
				+ "# dashboard_url=\r\n# dashboard_key=\r\n# dashboard_geheim=\r\n"
				+ "# Harde grens voor het aantal contracten per volger, dat het dashboard nooit kan overschrijden (0 = geen grens)\r\n"
				+ "harde_max=0\r\n\r\n"
				+ "# Een regel per volger. modus = vast (vast aantal) of factor (vermenigvuldiger van het hoofdaccount).\r\n"
				+ "# instrumenten leeg laten = alles kopieren. Anders bijvoorbeeld MNQ,NQ.\r\n"
				+ "# max = hoeveel contracten dit account in totaal open mag hebben.\r\n"
				+ "# volger=NAAM; aan=ja; modus=factor; waarde=1; instrumenten=; max=10\r\n";
		}

		private static string Schoon(string s) { return (s ?? "").Trim(); }

		private static bool Ja(string s)
		{
			s = Schoon(s).ToLowerInvariant();
			return s == "ja" || s == "true" || s == "1" || s == "aan" || s == "yes";
		}

		private static double Getal(string s, double standaard)
		{
			double d;
			if (double.TryParse(Schoon(s).Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out d)) return d;
			return standaard;
		}

		private Inst Parseer(string[] regels)
		{
			Inst r = new Inst();
			foreach (string rauw in regels)
			{
				string x = Schoon(rauw);
				if (x.Length == 0 || x.StartsWith("#")) continue;
				int gelijk = x.IndexOf('=');
				if (gelijk < 1) continue;
				string sleutel = x.Substring(0, gelijk).Trim().ToLowerInvariant();
				string waarde = x.Substring(gelijk + 1).Trim();
				if (sleutel == "master") r.Master = waarde;
				else if (sleutel == "telegram_token") r.Token = waarde;
				else if (sleutel == "telegram_chat") r.Chat = waarde;
				else if (sleutel == "afronden") r.Afronden = waarde.ToLowerInvariant();
				else if (sleutel == "testmodus") r.Test = Ja(waarde);
				else if (sleutel == "dashboard_url") r.Url = waarde.TrimEnd('/');
				else if (sleutel == "dashboard_key") r.Key = waarde;
				else if (sleutel == "dashboard_geheim") r.Geheim = waarde;
				else if (sleutel == "harde_max") r.HardeMax = (int)Math.Max(0, Getal(waarde, 0));
				else if (sleutel == "volger")
				{
					string[] delen = waarde.Split(';');
					Volger v = new Volger();
					v.Naam = Schoon(delen[0]);
					for (int i = 1; i < delen.Length; i++)
					{
						int g = delen[i].IndexOf('=');
						if (g < 1) continue;
						string k = delen[i].Substring(0, g).Trim().ToLowerInvariant();
						string w = delen[i].Substring(g + 1).Trim();
						if (k == "aan") v.Aan = Ja(w);
						else if (k == "modus") v.Vast = w.ToLowerInvariant() == "vast";
						else if (k == "waarde") v.Waarde = Getal(w, 1);
						else if (k == "max") v.Max = (int)Math.Max(1, Getal(w, 10));
						else if (k == "instrumenten")
						{
							foreach (string i2 in w.Split(','))
								if (Schoon(i2).Length > 0) v.Instrumenten.Add(Schoon(i2).ToUpperInvariant());
						}
					}
					if (v.Naam.Length > 0) r.Volgers.Add(v);
				}
			}
			return r;
		}

		private void LeesConfig(bool altijd)
		{
			try
			{
				if (!File.Exists(pad)) return;
				DateTime t = File.GetLastWriteTimeUtc(pad);
				if (!altijd && t == configTijd) return;
				configTijd = t;
				Inst l = Parseer(File.ReadAllLines(pad, Encoding.UTF8));
				Inst g = l;
				bool dash = l.Url.StartsWith("https://") && l.Key.Length > 0 && l.Geheim.Length >= 40;
				bool wachten = false;
				if (dash)
				{
					string rt;
					lock (slot) { rt = remoteTekst; }
					if (rt.Length > 0)
					{
						g = Parseer(rt.Split('\n'));
						g.Token = l.Token; g.Chat = l.Chat;
					}
					else
					{
						// de instellingen uit het dashboard zijn er nog niet: veilig blijven, niets kopieren
						wachten = true;
					}
				}
				List<Volger> nieuw = new List<Volger>();
				foreach (Volger v in g.Volgers)
				{
					if (v.Naam == g.Master) continue;
					if (l.HardeMax > 0 && v.Max > l.HardeMax) v.Max = l.HardeMax;
					nieuw.Add(v);
				}
				lock (slot)
				{
					master = g.Master; tgToken = g.Token; tgChat = g.Chat; afronden = g.Afronden;
					testmodus = wachten ? true : g.Test;
					dashUrl = dash ? l.Url : ""; dashKey = dash ? l.Key : ""; dashGeheim = dash ? l.Geheim : "";
					hardeMax = l.HardeMax; dashboardActief = dash;
					volgers.Clear(); volgers.AddRange(nieuw);
				}
				if (!altijd || remoteNieuw)
					Schrijf("TradingSyncer: instellingen " + (dash && !wachten ? "uit het dashboard " : "") + "herlezen. Volgers: " + nieuw.Count + ". Testmodus: " + (testmodus ? "AAN" : "UIT")
						+ (wachten ? " (wacht op instellingen uit het dashboard)" : ""));
			}
			catch (Exception ex)
			{
				Schrijf("TradingSyncer kon de instellingen niet lezen: " + ex.Message);
			}
		}

		// ---------- dashboard: instellingen ophalen en status terugmelden ----------
		private static string Esc(string s)
		{
			StringBuilder b = new StringBuilder();
			foreach (char c in (s ?? ""))
			{
				if (c == '\\' || c == '"') { b.Append('\\'); b.Append(c); }
				else if (c < ' ') b.Append(' ');
				else b.Append(c);
			}
			return b.ToString();
		}

		private static long Cent(double d)
		{
			if (double.IsNaN(d) || double.IsInfinity(d)) return 0;
			return (long)Math.Round(d * 100.0);
		}

		private string StatusJson()
		{
			StringBuilder b = new StringBuilder();
			string m; bool test; int aantalVolgers; string laatste; int meld; bool dash;
			List<string> namen = new List<string>();
			lock (slot)
			{
				m = master; test = testmodus; aantalVolgers = volgers.Count; laatste = laatsteActie; meld = meldingen; dash = dashboardActief;
				namen.Add(master);
				foreach (Volger v in volgers) namen.Add(v.Naam);
			}
			b.Append("{\"v\":1,\"test\":" + (test ? "true" : "false") + ",\"master\":\"" + Esc(m) + "\",\"master_ok\":" + (masterRek != null ? "true" : "false")
				+ ",\"volgers\":" + aantalVolgers + ",\"meldingen\":" + meld + ",\"laatste\":\"" + Esc(laatste) + "\",\"rek\":[");
			bool eerste = true;
			foreach (string n in namen)
			{
				if (n.Length == 0) continue;
				Account a = Vind(n);
				if (a == null) continue;
				long r = 0, u = 0; int open = 0;
				try { r = Cent(a.Get(AccountItem.RealizedProfitLoss, Currency.UsDollar)); } catch { }
				try { u = Cent(a.Get(AccountItem.UnrealizedProfitLoss, Currency.UsDollar)); } catch { }
				try
				{
					lock (a.Positions)
					{
						foreach (Position p in a.Positions)
							if (p.MarketPosition != MarketPosition.Flat) open += p.Quantity;
					}
				}
				catch { }
				if (!eerste) b.Append(",");
				eerste = false;
				b.Append("{\"n\":\"" + Esc(n) + "\",\"r\":" + r + ",\"u\":" + u + ",\"p\":" + open + "}");
			}
			b.Append("]}");
			return b.ToString();
		}

		private static string JsonTekst(string s)
		{
			s = (s ?? "").Trim();
			if (s == "null" || s.Length == 0) return null;
			if (s.Length >= 2 && s[0] == '"' && s[s.Length - 1] == '"')
			{
				StringBuilder b = new StringBuilder();
				for (int i = 1; i < s.Length - 1; i++)
				{
					char c = s[i];
					if (c != '\\' || i + 1 >= s.Length - 1) { b.Append(c); continue; }
					char d = s[++i];
					if (d == 'n') b.Append('\n');
					else if (d == 'r') { }
					else if (d == 't') b.Append(' ');
					else if (d == 'u' && i + 4 < s.Length - 1)
					{
						int code;
						if (int.TryParse(s.Substring(i + 1, 4), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out code)) b.Append((char)code);
						i += 4;
					}
					else b.Append(d);
				}
				return b.ToString();
			}
			return s;
		}

		private void OphalenStarten()
		{
			if (ophalenBezig) return;
			bool aan; bool bezigMetTrade;
			lock (slot) { aan = dashUrl.Length > 0; bezigMetTrade = masterNet.Count > 0; }
			if (!aan) return;
			// met een open positie elke 4 seconden (live cijfers), anders elke 15 seconden
			double wacht = bezigMetTrade ? 4 : 15;
			if (laatsteOphalen.AddSeconds(wacht) > DateTime.UtcNow) return;
			laatsteOphalen = DateTime.UtcNow;
			ophalenBezig = true;
			System.Threading.ThreadPool.QueueUserWorkItem(delegate (object o) { OphalenWerk(); });
		}

		private void OphalenWerk()
		{
			try
			{
				string url; string key; string geheim;
				lock (slot) { url = dashUrl; key = dashKey; geheim = dashGeheim; }
				if (url.Length == 0) return;
				string body = "{\"p_geheim\":\"" + Esc(geheim) + "\",\"p_status\":" + StatusJson() + "}";
				HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url + "/rest/v1/rpc/syncer_ophalen");
				req.Method = "POST";
				req.Timeout = 8000;
				req.ReadWriteTimeout = 8000;
				req.ContentType = "application/json";
				req.Headers["apikey"] = key;
				req.Headers["Authorization"] = "Bearer " + key;
				byte[] bytes = Encoding.UTF8.GetBytes(body);
				req.ContentLength = bytes.Length;
				using (Stream st = req.GetRequestStream()) { st.Write(bytes, 0, bytes.Length); }
				string antwoord;
				using (HttpWebResponse rsp = (HttpWebResponse)req.GetResponse())
				using (StreamReader sr = new StreamReader(rsp.GetResponseStream(), Encoding.UTF8))
				{
					antwoord = sr.ReadToEnd();
				}
				string tekst = JsonTekst(antwoord);
				if (tekst == null)
				{
					if (laatsteOphaalFout.AddMinutes(5) < DateTime.UtcNow)
					{
						laatsteOphaalFout = DateTime.UtcNow;
						Schrijf("TradingSyncer: het dashboard kent deze geheime code niet, of er zijn nog geen instellingen opgeslagen. Er wordt niets gekopieerd tot dat klopt.");
					}
					return;
				}
				lock (slot)
				{
					if (tekst != remoteTekst) { remoteTekst = tekst; remoteNieuw = true; }
				}
			}
			catch (Exception ex)
			{
				if (laatsteOphaalFout.AddMinutes(5) < DateTime.UtcNow)
				{
					laatsteOphaalFout = DateTime.UtcNow;
					Schrijf("TradingSyncer: geen verbinding met het dashboard (" + ex.Message + "). Hij werkt door met de laatste instellingen.");
				}
			}
			finally { ophalenBezig = false; }
		}

		// ---------- accounts ----------
		private void OnAccountStatus(object sender, AccountStatusEventArgs e)
		{
			Abonneer();
		}

		private void Abonneer()
		{
			lock (Account.All)
			{
				foreach (Account a in Account.All)
				{
					if (ingeschreven.Contains(a.Name)) continue;
					bool isMaster = a.Name == master;
					bool isVolger = false;
					lock (slot) { foreach (Volger v in volgers) if (v.Naam == a.Name) isVolger = true; }
					if (isMaster)
					{
						a.ExecutionUpdate += OnMasterExecutie;
						masterRek = a;
						lock (slot)
						{
							masterNet.Clear();
							lock (a.Positions)
							{
								foreach (Position p in a.Positions)
									if (p.MarketPosition != MarketPosition.Flat)
										masterNet[p.Instrument.FullName] = p.Quantity * (p.MarketPosition == MarketPosition.Long ? 1 : -1);
							}
						}
						ingeschreven.Add(a.Name);
						Schrijf("TradingSyncer volgt hoofdaccount " + a.Name);
					}
					else if (isVolger)
					{
						a.OrderUpdate += OnVolgerOrder;
						ingeschreven.Add(a.Name);
						Schrijf("TradingSyncer kent volger " + a.Name);
					}
				}
			}
		}

		private Account Vind(string naam)
		{
			lock (Account.All)
			{
				foreach (Account a in Account.All) if (a.Name == naam) return a;
			}
			return null;
		}

		private static int NetVan(Account a, string instrument)
		{
			lock (a.Positions)
			{
				foreach (Position p in a.Positions)
				{
					if (p.MarketPosition == MarketPosition.Flat) continue;
					if (p.Instrument.FullName == instrument) return p.Quantity * (p.MarketPosition == MarketPosition.Long ? 1 : -1);
				}
			}
			return 0;
		}

		private static bool Actief(Order o)
		{
			return o.OrderState == OrderState.Working || o.OrderState == OrderState.Accepted
				|| o.OrderState == OrderState.Submitted || o.OrderState == OrderState.ChangePending
				|| o.OrderState == OrderState.ChangeSubmitted || o.OrderState == OrderState.TriggerPending;
		}

		private static bool KoopKant(Order o)
		{
			return o.OrderAction == OrderAction.Buy || o.OrderAction == OrderAction.BuyToCover;
		}

		private bool Past(Volger v, Instrument i)
		{
			if (!v.Aan) return false;
			if (v.Instrumenten.Count == 0) return true;
			string wortel = i.MasterInstrument != null ? i.MasterInstrument.Name.ToUpperInvariant() : i.FullName.ToUpperInvariant();
			return v.Instrumenten.Contains(wortel) || v.Instrumenten.Contains(i.FullName.ToUpperInvariant());
		}

		private int Schaal(Volger v, int aantal)
		{
			if (v.Vast) return (int)Math.Round(v.Waarde);
			double x = aantal * v.Waarde;
			double r;
			if (afronden == "omlaag") r = Math.Floor(x + 1e-9);
			else if (afronden == "omhoog") r = Math.Ceiling(x - 1e-9);
			else r = Math.Round(x, MidpointRounding.AwayFromZero);
			return (int)r;
		}

		// ---------- hoofdaccount: wat er gebeurt wordt gekopieerd ----------
		private void OnMasterExecutie(object sender, ExecutionEventArgs e)
		{
			try
			{
				Execution ex = e.Execution;
				if (ex == null || ex.Instrument == null || ex.Order == null) return;
				if (ex.Order.Name != null && ex.Order.Name.StartsWith(Voorvoegsel)) return;
				string sleutel = ex.Instrument.FullName;
				int teken = (ex.Order.OrderAction == OrderAction.Buy || ex.Order.OrderAction == OrderAction.BuyToCover) ? 1 : -1;
				int delta = ex.Quantity * teken;
				int oud;
				lock (slot)
				{
					if (!masterNet.TryGetValue(sleutel, out oud)) oud = 0;
					masterNet[sleutel] = oud + delta;
				}
				int nieuw = oud + delta;
				Schrijf("TradingSyncer: hoofdaccount " + sleutel + " " + oud + " -> " + nieuw);

				if (nieuw == 0)
				{
					Plan("sluit", ex.Instrument, 0, 0, 1.5);
				}
				else if (oud == 0 || (Math.Sign(oud) == Math.Sign(nieuw) && Math.Abs(nieuw) > Math.Abs(oud)))
				{
					Open(ex.Instrument, Math.Sign(nieuw), Math.Abs(nieuw) - Math.Abs(oud));
				}
				else if (Math.Sign(oud) == Math.Sign(nieuw))
				{
					Verklein(ex.Instrument, Math.Abs(oud), Math.Abs(oud) - Math.Abs(nieuw));
				}
				else
				{
					// omgedraaid: eerst dicht, dan de nieuwe kant open
					Plan("sluit", ex.Instrument, 0, 0, 0.2);
					Plan("open", ex.Instrument, Math.Sign(nieuw), Math.Abs(nieuw), 1.7);
				}
			}
			catch (Exception ex2)
			{
				Meld("Kopie mislukt (hoofdaccount-gebeurtenis): " + ex2.Message);
			}
		}

		private void Plan(string soort, Instrument i, int richting, int aantal, double seconden)
		{
			lock (slot)
			{
				Taak t = new Taak();
				t.Soort = soort; t.Instr = i; t.Richting = richting; t.Aantal = aantal;
				t.Klaar = DateTime.UtcNow.AddSeconds(seconden);
				taken.Add(t);
			}
		}

		private List<Volger> Lijst()
		{
			lock (slot) { return new List<Volger>(volgers); }
		}

		private void Open(Instrument i, int richting, int aantal)
		{
			foreach (Volger v in Lijst())
			{
				try
				{
					if (!Past(v, i)) continue;
					Account a = Vind(v.Naam);
					if (a == null) { Meld("Volger " + v.Naam + " niet gevonden in NinjaTrader (niet verbonden?). Overgeslagen."); continue; }
					int netto = NetVan(a, i.FullName);
					if (netto != 0 && Math.Sign(netto) != richting)
					{
						Meld(v.Naam + ": NIET gekopieerd, want daar staat al een positie in de andere richting (" + i.FullName + ").");
						continue;
					}
					int qty = Schaal(v, aantal);
					int ruimte = v.Max - Math.Abs(netto);
					if (qty > ruimte) qty = ruimte;
					if (qty <= 0) { Meld(v.Naam + ": niet gekopieerd, het maximum van " + v.Max + " contracten is bereikt of het aantal werd 0 (" + i.FullName + ")."); continue; }
					Markt(a, i, richting > 0 ? OrderAction.Buy : OrderAction.SellShort, qty, "in");
				}
				catch (Exception ex) { Meld(v.Naam + ": kopie mislukt: " + ex.Message); }
			}
		}

		private void Verklein(Instrument i, int oudAantal, int eraf)
		{
			foreach (Volger v in Lijst())
			{
				try
				{
					if (!Past(v, i)) continue;
					Account a = Vind(v.Naam);
					if (a == null) continue;
					int netto = NetVan(a, i.FullName);
					if (netto == 0) continue;
					int qty = (int)Math.Round(Math.Abs(netto) * (double)eraf / oudAantal, MidpointRounding.AwayFromZero);
					if (qty < 1) qty = 1;
					if (qty > Math.Abs(netto)) qty = Math.Abs(netto);
					Markt(a, i, netto > 0 ? OrderAction.Sell : OrderAction.BuyToCover, qty, "deels");
				}
				catch (Exception ex) { Meld(v.Naam + ": deels sluiten mislukt: " + ex.Message); }
			}
		}

		private void SluitAlles(Instrument i)
		{
			foreach (Volger v in Lijst())
			{
				try
				{
					if (!Past(v, i)) continue;
					Account a = Vind(v.Naam);
					if (a == null) continue;
					if (NetVan(a, i.FullName) == 0) { AnnuleerSpiegels(a, i.FullName); continue; }
					if (testmodus) { Schrijf("TradingSyncer TEST: zou " + i.FullName + " sluiten op " + v.Naam); continue; }
					a.Flatten(new List<Instrument> { i });
					Schrijf("TradingSyncer: " + i.FullName + " gesloten op " + v.Naam);
				}
				catch (Exception ex) { Meld(v.Naam + ": sluiten mislukt: " + ex.Message); }
			}
		}

		private void Markt(Account a, Instrument i, OrderAction actie, int qty, string soort)
		{
			if (testmodus)
			{
				Schrijf("TradingSyncer TEST: zou op " + a.Name + " " + actie + " " + qty + " " + i.FullName + " doen (" + soort + ")");
				lock (slot) { laatsteActie = "TEST " + a.Name + " " + actie + " " + qty + " " + i.FullName; }
				return;
			}
			Order o = a.CreateOrder(i, actie, OrderType.Market, OrderEntry.Automated, TimeInForce.Day, qty, 0, 0, "", Voorvoegsel + soort, NinjaTrader.Core.Globals.MaxDate, null);
			a.Submit(new[] { o });
			Schrijf("TradingSyncer: " + a.Name + " " + actie + " " + qty + " " + i.FullName + " (" + soort + ")");
			lock (slot) { laatsteActie = a.Name + " " + actie + " " + qty + " " + i.FullName; }
		}

		private void AnnuleerSpiegels(Account a, string instrument)
		{
			List<Order> weg = new List<Order>();
			lock (a.Orders)
			{
				foreach (Order o in a.Orders)
					if (o.Name != null && o.Name.StartsWith(Voorvoegsel) && o.Instrument != null && o.Instrument.FullName == instrument && Actief(o))
						weg.Add(o);
			}
			if (weg.Count > 0 && !testmodus) a.Cancel(weg);
		}

		// ---------- elke seconde: taken afwerken, stop en target gelijk houden ----------
		private void Tik()
		{
			tikken++;
			if (laatsteCheck.AddSeconds(10) < DateTime.UtcNow) { laatsteCheck = DateTime.UtcNow; LeesConfig(false); Abonneer(); }
			OphalenStarten();
			if (remoteNieuw) { LeesConfig(true); remoteNieuw = false; Abonneer(); }
			if (tikken % 120 == 1)
				Schrijf("TradingSyncer leeft. Hoofdaccount " + (masterRek != null ? "verbonden" : "NIET gevonden") + ", volgers: " + Lijst().Count + ", testmodus: " + (testmodus ? "aan" : "uit"));
			if (masterRek == null) return;

			// taken
			List<Taak> klaar = new List<Taak>();
			lock (slot)
			{
				foreach (Taak t in taken) if (t.Klaar <= DateTime.UtcNow) klaar.Add(t);
				foreach (Taak t in klaar) taken.Remove(t);
			}
			foreach (Taak t in klaar)
			{
				try
				{
					if (t.Soort == "sluit") SluitAlles(t.Instr);
					else if (t.Soort == "open") Open(t.Instr, t.Richting, t.Aantal);
				}
				catch (Exception ex) { Meld("Taak mislukt: " + ex.Message); }
			}

			SpiegelBeschermers();
		}

		// Stop- en targetorders van het hoofdaccount worden op de volgers nagebouwd, verschoven en weggehaald.
		private void SpiegelBeschermers()
		{
			List<Order> mo = new List<Order>();
			lock (masterRek.Orders)
			{
				foreach (Order o in masterRek.Orders)
				{
					if (o.Instrument == null || !Actief(o)) continue;
					if (o.Name != null && o.Name.StartsWith(Voorvoegsel)) continue;
					if (o.OrderType != OrderType.Limit && o.OrderType != OrderType.StopMarket && o.OrderType != OrderType.StopLimit) continue;
					mo.Add(o);
				}
			}

			HashSet<string> actieveIds = new HashSet<string>();
			foreach (Order o in mo)
			{
				int net;
				lock (slot) { if (!masterNet.TryGetValue(o.Instrument.FullName, out net)) net = 0; }
				if (net == 0) continue;                                       // geen positie: dit is een instaporder, die kopieren we pas bij de vulling
				bool beschermt = net > 0 ? !KoopKant(o) : KoopKant(o);
				if (!beschermt) continue;
				actieveIds.Add(o.OrderId);

				foreach (Volger v in Lijst())
				{
					try
					{
						if (!Past(v, o.Instrument)) continue;
						Account a = Vind(v.Naam);
						if (a == null) continue;
						int fnet = NetVan(a, o.Instrument.FullName);
						if (fnet == 0 || Math.Sign(fnet) != Math.Sign(net)) continue;   // volger zit er (nog) niet in
						int qty = Math.Min(Schaal(v, o.Quantity), Math.Abs(fnet));
						if (qty <= 0) continue;
						string sleutel = o.OrderId + "|" + v.Naam;
						Order m;
						bool bekend;
						lock (slot) { bekend = spiegel.TryGetValue(sleutel, out m); }
						if (!bekend)
						{
							if (testmodus) { Schrijf("TradingSyncer TEST: zou " + o.OrderType + " op " + v.Naam + " zetten voor " + qty + " " + o.Instrument.FullName); lock (slot) { spiegel[sleutel] = null; } continue; }
							string oco = string.IsNullOrEmpty(o.Oco) ? "" : "SYN" + o.Oco + v.Naam;
							string naam = Voorvoegsel + (o.OrderType == OrderType.Limit ? "target" : "stop");
							Order nieuw = a.CreateOrder(o.Instrument, o.OrderAction, o.OrderType, OrderEntry.Automated, TimeInForce.Gtc, qty, o.LimitPrice, o.StopPrice, oco, naam, NinjaTrader.Core.Globals.MaxDate, null);
							a.Submit(new[] { nieuw });
							lock (slot) { spiegel[sleutel] = nieuw; }
							Schrijf("TradingSyncer: " + naam + " gezet op " + v.Naam + " (" + qty + " " + o.Instrument.FullName + ")");
						}
						else if (m != null && Actief(m))
						{
							bool wijzig = false;
							if (o.OrderType == OrderType.Limit && Math.Abs(m.LimitPrice - o.LimitPrice) > 1e-9) { m.LimitPriceChanged = o.LimitPrice; wijzig = true; }
							if ((o.OrderType == OrderType.StopMarket || o.OrderType == OrderType.StopLimit) && Math.Abs(m.StopPrice - o.StopPrice) > 1e-9) { m.StopPriceChanged = o.StopPrice; wijzig = true; }
							if (m.Quantity != qty) { m.QuantityChanged = qty; wijzig = true; }
							if (wijzig) { a.Change(new[] { m }); Schrijf("TradingSyncer: order verschoven op " + v.Naam); }
						}
					}
					catch (Exception ex) { Meld(v.Naam + ": stop/target kopieren mislukt: " + ex.Message); }
				}
			}

			// orders op het hoofdaccount die weg zijn: de gespiegelde ook weg
			List<string> verwijder = new List<string>();
			List<KeyValuePair<string, Order>> alle;
			lock (slot) { alle = new List<KeyValuePair<string, Order>>(spiegel); }
			foreach (KeyValuePair<string, Order> kv in alle)
			{
				string masterId = kv.Key.Substring(0, kv.Key.IndexOf('|'));
				if (actieveIds.Contains(masterId)) continue;
				try
				{
					if (kv.Value != null && Actief(kv.Value))
					{
						string vnaam = kv.Key.Substring(kv.Key.IndexOf('|') + 1);
						Account a = Vind(vnaam);
						if (a != null) a.Cancel(new[] { kv.Value });
					}
				}
				catch { }
				verwijder.Add(kv.Key);
			}
			if (verwijder.Count > 0) lock (slot) { foreach (string k in verwijder) spiegel.Remove(k); }

			// een volger zonder positie mag geen losse stop of target overhouden
			foreach (Volger v in Lijst())
			{
				try
				{
					Account a = Vind(v.Naam);
					if (a == null || testmodus) continue;
					List<Order> los = new List<Order>();
					lock (a.Orders)
					{
						foreach (Order o in a.Orders)
							if (o.Name != null && (o.Name.StartsWith(Voorvoegsel + "stop") || o.Name.StartsWith(Voorvoegsel + "target")))
								if (Actief(o) && o.Instrument != null && NetVan(a, o.Instrument.FullName) == 0) los.Add(o);
					}
					if (los.Count > 0) a.Cancel(los);
				}
				catch { }
			}
		}

		// een kopie die door het account of de broker geweigerd wordt
		private void OnVolgerOrder(object sender, OrderEventArgs e)
		{
			try
			{
				Order o = e.Order;
				if (o == null || o.Name == null || !o.Name.StartsWith(Voorvoegsel)) return;
				if (e.OrderState == OrderState.Rejected)
				{
					Account a = (Account)sender;
					Meld(a.Name + ": order geweigerd (" + o.Name.Substring(Voorvoegsel.Length) + " " + (o.Instrument != null ? o.Instrument.FullName : "") + "). " + e.ErrorCode + " " + e.Comment);
				}
			}
			catch { }
		}

		// ---------- meldingen ----------
		private void Meld(string tekst)
		{
			Schrijf("TradingSyncer: " + tekst);
			lock (slot) { meldingen++; }
			try
			{
				DateTime nu = DateTime.UtcNow;
				lock (slot)
				{
					DateTime vorige;
					if (laatsteMelding.TryGetValue(tekst, out vorige) && (nu - vorige).TotalSeconds < 60) return;
					laatsteMelding[tekst] = nu;
				}
				if (tgToken.Length == 0 || tgChat.Length == 0) return;
				WebClient wc = new WebClient();
				wc.Encoding = Encoding.UTF8;
				NameValueCollection nv = new NameValueCollection();
				nv["chat_id"] = tgChat;
				nv["text"] = "\u26a0\ufe0f Syncer: " + tekst;
				wc.UploadValuesCompleted += (s, a) => { wc.Dispose(); };
				wc.UploadValuesAsync(new Uri("https://api.telegram.org/bot" + tgToken + "/sendMessage"), "POST", nv);
			}
			catch { }
		}

		private void Schrijf(string tekst)
		{
			try { NinjaTrader.Code.Output.Process(tekst, PrintTo.OutputTab1); } catch { }
			try { Log(tekst, LogLevel.Information); } catch { }
		}
	}
}
