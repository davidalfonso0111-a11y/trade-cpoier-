#region Using declarations
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Net;
using System.Text;
using System.Timers;
using NinjaTrader.Cbi;
using NinjaTrader.NinjaScript;
#endregion

// Trading-coach brug voor NinjaTrader 8 (eindversie).
// - Meldt "positie geopend" en "positie gesloten (TP/BE/SL)" aan je n8n-coach.
// - Stuurt elke minuut een levensteken (heartbeat) naar de coach. Valt dat weg, dan krijgt je vriendin een melding.
// - Vraagt elke 3 seconden aan de coach of er getraden mag worden (venster, feestdagen, lockout, 15 minuten extra na "Yes").
// - Mag er niet getraden worden: alle orders weg en posities dicht. Uitzondering: een trade die al liep
//   mag je afmaken. Zijn stop en target blijven staan, maar bijkopen of een tweede trade kan niet.
// - Staat de dag op slot (stopregel, geen antwoord, feestdag): alles dicht, geen uitzondering.
// Hij opent zelf nooit een positie.
namespace NinjaTrader.NinjaScript.AddOns
{
	public class TradingCoachBridge : AddOnBase
	{
		// ===== Instellingen: vul de drie regels hieronder in. Venster en tijdzone moeten gelijk zijn aan de n8n-sjabloon. =====
		private const string WebhookUrl = "https://VERVANG-MET-JOUW-ADRES/webhook/trading-ninja";
		private const string StatusUrl  = "https://VERVANG-MET-JOUW-ADRES/webhook/trading-status";
		private const string Secret     = "VERVANG_MET_EEN_EIGEN_GEHEIM";   // zelfde als GEHEIM in de n8n-nodes

		private const int    StartUur = 9, StartMin = 0;     // venster opent (New York-tijd)
		private const int    EindUur  = 11, EindMin  = 30;   // venster sluit (New York-tijd)
		private const string TijdzoneWindows = "Eastern Standard Time";   // New York, schuift zelf mee met zomer/wintertijd

		private const double BePercentage = 0.15;     // BE als |uitslag| kleiner is dan 0,15% van het totale kapitaal
		private const double NoodDrempel  = 25.0;     // als het kapitaal niet uit te lezen is: dollar-drempel

		// Accounts die alleen een kopie zijn van je hoofdaccount (TradingSyncer). Hun trades worden NIET aan de coach gemeld,
		// anders telt de coach 1 kopie-trade als meerdere trades. De bewaking (venster, lockout) geldt wel voor ze.
		// Voorbeeld: { "VOLGER1", "VOLGER2" }
		private static readonly string[] CopierVolgers = { };

		private const bool   ForceerBuitenVenster = true;   // zet op false om het sluiten uit te zetten
		private const bool   MeldSim101           = false;  // sim-account Sim101 meldt niets aan de coach, maar wordt wel bewaakt
		private static readonly string[] Genegeerd = { "Playback101", "Backtest" };
		private const int    StatusVerlooptNaSeconden = 300;  // geen antwoord van de coach: val terug op het vaste venster
		// =========================

		private class Pos
		{
			public int Netto;
			public double Gemiddelde;
			public double Pnl;
			public DateTime EntryTijd;     // UTC
			public double EntryPrijs;
			public int MaxContracten;
			public int Richting;           // 1 long, -1 short
			public double ExitWaarde;
			public int ExitAantal;
		}

		private readonly HashSet<string> geabonneerd = new HashSet<string>();
		private readonly HashSet<string> geforceerd = new HashSet<string>();
		private readonly Dictionary<string, Pos> posities = new Dictionary<string, Pos>();
		private readonly Dictionary<string, int> toegestaan = new Dictionary<string, int>();   // account|instrument -> toegestane (getekende) maat
		private readonly object slot = new object();
		private readonly object handhaafSlot = new object();
		private Timer bewaker;
		private volatile bool serverGelockt;     // coach: dag op slot
		private volatile bool serverMag;         // coach: nieuwe trades toegestaan
		private DateTime laatsteStatusUtc = DateTime.MinValue;
		private volatile bool pollBezig;
		private TimeZoneInfo tijdzone;
		private int tikken;
		private DateTime laatsteHartslagUtc = DateTime.MinValue;

		protected override void OnStateChange()
		{
			try
			{
				if (State == State.SetDefaults)
				{
					Name = "TradingCoachBridge";
					Schrijf("TradingCoachBridge final: SetDefaults");
				}
				else if (State == State.Configure)
				{
					Schrijf("TradingCoachBridge final: Configure");
				}
				else if (State == State.Active)
				{
					Schrijf("TradingCoachBridge final: Active, starten...");
					try { ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12; } catch { }
					try { tijdzone = TimeZoneInfo.FindSystemTimeZoneById(TijdzoneWindows); }
					catch { tijdzone = TimeZoneInfo.Local; }

					Account.AccountStatusUpdate += OnAccountStatus;
					Abonneer();

					bewaker = new Timer(3000);
					bewaker.Elapsed += (s, a) =>
					{
						try { Poll(); Handhaaf(); Hartslag(); }
						catch (Exception ex) { Schrijf("TradingCoachBridge fout in timer: " + ex.Message); }
					};
					bewaker.AutoReset = true;
					bewaker.Start();

					Schrijf("TradingCoachBridge actief. Vast venster " + StartUur.ToString("00") + ":" + StartMin.ToString("00")
						+ " - " + EindUur.ToString("00") + ":" + EindMin.ToString("00") + " New York-tijd. Handhaven: "
						+ (ForceerBuitenVenster ? "AAN" : "UIT"));
				}
				else if (State == State.Terminated)
				{
					Account.AccountStatusUpdate -= OnAccountStatus;
					if (bewaker != null) { bewaker.Stop(); bewaker.Dispose(); bewaker = null; }
					lock (Account.All)
					{
						foreach (Account a in Account.All)
						{
							a.ExecutionUpdate -= OnExecutionUpdate;
							a.OrderUpdate -= OnOrderUpdate;
						}
					}
					geabonneerd.Clear();
				}
			}
			catch (Exception ex)
			{
				Schrijf("TradingCoachBridge FOUT in " + State + ": " + ex.Message);
			}
		}

		// ---------- tijd en toestemming ----------
		private bool InVast()
		{
			DateTime nu = TimeZoneInfo.ConvertTime(DateTime.UtcNow, tijdzone);
			if (nu.DayOfWeek == DayOfWeek.Saturday || nu.DayOfWeek == DayOfWeek.Sunday) return false;
			TimeSpan t = nu.TimeOfDay;
			return t >= new TimeSpan(StartUur, StartMin, 0) && t < new TimeSpan(EindUur, EindMin, 0);
		}

		private bool StatusVers()
		{
			return (DateTime.UtcNow - laatsteStatusUtc).TotalSeconds < StatusVerlooptNaSeconden;
		}

		// Mogen er nu nieuwe trades geopend worden? De coach beslist (feestdagen, lockout, extra 15 minuten). Zonder coach geldt het vaste venster.
		private bool MagNieuw()
		{
			if (StatusVers()) return serverMag && !serverGelockt;
			return InVast();
		}

		private bool DagOpSlot()
		{
			return StatusVers() && serverGelockt;
		}

		private void Hartslag()
		{
			tikken++;
			if (tikken % 20 == 1)
				Schrijf("TradingCoachBridge leeft. Accounts: " + (geabonneerd.Count == 0 ? "geen (nog niet verbonden)" : string.Join(", ", geabonneerd))
					+ ". Mag nieuw: " + (MagNieuw() ? "ja" : "nee") + ". Op slot: " + (DagOpSlot() ? "ja" : "nee")
					+ ". Coach bereikbaar: " + (StatusVers() ? "ja" : "nee") + ".");

			DateTime nu = DateTime.UtcNow;
			if ((nu - laatsteHartslagUtc).TotalSeconds < 60) return;
			laatsteHartslagUtc = nu;
			Stuur("heartbeat", TelOpenPosities().ToString(), 0, "", "", null, 0, DateTime.MinValue, DateTime.MinValue, 0, 0, false, 0, 0);
		}

		private int TelOpenPosities()
		{
			int n = 0;
			foreach (Account a in Rekeningen())
			{
				lock (a.Positions)
				{
					foreach (Position p in a.Positions)
						if (p.MarketPosition != MarketPosition.Flat) n++;
				}
			}
			return n;
		}

		// Vraagt de coach wat er mag. Lukt dat niet (geen internet), dan blijft de laatst bekende stand 5 minuten gelden.
		private void Poll()
		{
			if (pollBezig) return;
			pollBezig = true;
			try
			{
				WebClient wc = new WebClient();
				wc.Encoding = Encoding.UTF8;
				wc.Headers["ngrok-skip-browser-warning"] = "1";
				wc.DownloadStringCompleted += (s, a) =>
				{
					try
					{
						if (a.Error == null && a.Result != null)
						{
							string r = a.Result.Replace(" ", "");
							if (r.Contains("\"allowed\":"))
							{
								bool nieuwSlot = r.Contains("\"locked\":true");
								bool nieuwMag = r.Contains("\"allowed\":true");
								if (nieuwSlot != serverGelockt)
									Schrijf(nieuwSlot ? "LOCKOUT aan: de coach heeft de dag op slot gezet." : "Lockout uit.");
								if (nieuwMag != serverMag)
									Schrijf(nieuwMag ? "Nieuwe trades toegestaan." : "Nieuwe trades niet (meer) toegestaan.");
								serverGelockt = nieuwSlot;
								serverMag = nieuwMag;
								laatsteStatusUtc = DateTime.UtcNow;
							}
						}
					}
					finally { pollBezig = false; wc.Dispose(); }
				};
				wc.DownloadStringAsync(new Uri(StatusUrl + "?secret=" + Secret));
			}
			catch { pollBezig = false; }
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
					if (Array.IndexOf(Genegeerd, a.Name) >= 0) continue;
					if (geabonneerd.Contains(a.Name)) continue;
					a.ExecutionUpdate += OnExecutionUpdate;
					a.OrderUpdate += OnOrderUpdate;
					geabonneerd.Add(a.Name);
					Schrijf("TradingCoachBridge luistert naar account " + a.Name);
				}
			}
		}

		private List<Account> Rekeningen()
		{
			List<Account> lijst = new List<Account>();
			lock (Account.All)
			{
				foreach (Account a in Account.All)
					if (geabonneerd.Contains(a.Name)) lijst.Add(a);
			}
			return lijst;
		}

		// ---------- handhaven ----------
		private void OnOrderUpdate(object sender, OrderEventArgs e)
		{
			if (!ForceerBuitenVenster) return;
			Handhaaf();
		}

		private static bool ActieveOrder(Order o)
		{
			return o.OrderState == OrderState.Working || o.OrderState == OrderState.Accepted
				|| o.OrderState == OrderState.Submitted || o.OrderState == OrderState.ChangePending
				|| o.OrderState == OrderState.ChangeSubmitted || o.OrderState == OrderState.TriggerPending;
		}

		private static bool KoopKant(Order o)
		{
			return o.OrderAction == OrderAction.Buy || o.OrderAction == OrderAction.BuyToCover;
		}

		private void Handhaaf()
		{
			if (!ForceerBuitenVenster || tijdzone == null) return;
			if (!System.Threading.Monitor.TryEnter(handhaafSlot)) return;
			try
			{
				bool mag = MagNieuw();
				bool slotDag = DagOpSlot();

				foreach (Account a in Rekeningen())
				{
					// huidige posities
					Dictionary<string, int> nu = new Dictionary<string, int>();   // instrument -> getekende maat
					Dictionary<string, Instrument> instr = new Dictionary<string, Instrument>();
					lock (a.Positions)
					{
						foreach (Position p in a.Positions)
						{
							if (p.MarketPosition == MarketPosition.Flat) continue;
							int maat = p.Quantity * (p.MarketPosition == MarketPosition.Long ? 1 : -1);
							nu[p.Instrument.FullName] = maat;
							instr[p.Instrument.FullName] = p.Instrument;
						}
					}

					if (mag && !slotDag)
					{
						// toegestaan: onthoud de huidige maat als toegestane maat
						lock (slot)
						{
							List<string> weg = new List<string>();
							foreach (string k in toegestaan.Keys)
								if (k.StartsWith(a.Name + "|") && !nu.ContainsKey(k.Substring(a.Name.Length + 1))) weg.Add(k);
							foreach (string k in weg) toegestaan.Remove(k);
							foreach (KeyValuePair<string, int> kv in nu) toegestaan[a.Name + "|" + kv.Key] = kv.Value;
						}
						continue;
					}

					// 1) posities die niet mogen blijven staan
					List<Instrument> teSluiten = new List<Instrument>();
					foreach (KeyValuePair<string, int> kv in nu)
					{
						bool blijf = false;
						if (!slotDag)
						{
							int toegelaten;
							lock (slot) { if (!toegestaan.TryGetValue(a.Name + "|" + kv.Key, out toegelaten)) toegelaten = 0; }
							// een lopende trade mag blijven, maar niet groter worden of omdraaien
							if (toegelaten != 0 && Math.Sign(toegelaten) == Math.Sign(kv.Value) && Math.Abs(kv.Value) <= Math.Abs(toegelaten))
							{
								blijf = true;
								lock (slot) { toegestaan[a.Name + "|" + kv.Key] = kv.Value; }   // verkleinen mag, daarna niet meer groter
							}
						}
						if (!blijf) teSluiten.Add(instr[kv.Key]);
					}

					// 2) orders annuleren
					List<Order> teAnnuleren = new List<Order>();
					lock (a.Orders)
					{
						foreach (Order o in a.Orders)
						{
							if (!ActieveOrder(o) || o.Instrument == null) continue;
							string naam = o.Instrument.FullName;
							bool sluitInstrument = false;
							foreach (Instrument i in teSluiten) if (i.FullName == naam) sluitInstrument = true;

							int maat;
							bool heeftPositie = nu.TryGetValue(naam, out maat);
							if (slotDag || sluitInstrument || !heeftPositie)
							{
								teAnnuleren.Add(o);                    // geen positie of alles dicht: elke order weg
							}
							else
							{
								bool koop = KoopKant(o);
								bool bijkopen = (maat > 0 && koop) || (maat < 0 && !koop);
								if (bijkopen) teAnnuleren.Add(o);      // zou de positie groter maken: weg
								// stop en target (andere kant) blijven staan
							}
						}
					}
					if (teAnnuleren.Count > 0)
					{
						a.Cancel(teAnnuleren);
						Schrijf((slotDag ? "Lockout: " : "Buiten venster: ") + teAnnuleren.Count + " order(s) geannuleerd op " + a.Name);
						MeldGeblokkeerd("ORDER", a.Name);
					}

					if (teSluiten.Count > 0)
					{
						lock (slot) { foreach (Instrument i in teSluiten) geforceerd.Add(a.Name + "|" + i.FullName); }
						a.Flatten(teSluiten);
						Schrijf((slotDag ? "Lockout: " : "Buiten venster: ") + "positie(s) gesloten op " + a.Name);
						MeldGeblokkeerd("POSITIE", a.Name);
					}
				}
			}
			catch (Exception ex)
			{
				Schrijf("TradingCoachBridge sluitfout: " + ex.Message);
			}
			finally
			{
				System.Threading.Monitor.Exit(handhaafSlot);
			}
		}

		// melding aan de coach dat er iets is geblokkeerd (hoogstens 1x per minuut per soort)
		private readonly Dictionary<string, DateTime> laatsteBlok = new Dictionary<string, DateTime>();
		private void MeldGeblokkeerd(string soort, string rekening)
		{
			try
			{
				DateTime nu = DateTime.UtcNow;
				lock (slot)
				{
					DateTime vorige;
					if (laatsteBlok.TryGetValue(soort, out vorige) && (nu - vorige).TotalSeconds < 60) return;
					laatsteBlok[soort] = nu;
				}
				Stuur("blocked", soort, 0, "", rekening, null, 0, DateTime.MinValue, DateTime.MinValue, 0, 0, true, 0, 0);
			}
			catch { }
		}

		// ---------- kapitaal ----------
		private double TotaalKapitaal()
		{
			double totaal = 0;
			foreach (Account a in Rekeningen())
			{
				if (a.Name == "Sim101") continue;
				try { totaal += a.Get(AccountItem.CashValue, Currency.UsDollar); } catch { }
			}
			return totaal;
		}

		// ---------- trades volgen ----------
		private void OnExecutionUpdate(object sender, ExecutionEventArgs e)
		{
			try
			{
				Account rekening = (Account)sender;
				if (Array.IndexOf(CopierVolgers, rekening.Name) >= 0) return;   // kopie-account: niet aan de coach melden
				Execution ex = e.Execution;
				if (ex == null || ex.Instrument == null || ex.Order == null) return;

				string sleutel = rekening.Name + "|" + ex.Instrument.FullName;
				double puntWaarde = ex.Instrument.MasterInstrument.PointValue;
				int teken = (ex.Order.OrderAction == OrderAction.Buy || ex.Order.OrderAction == OrderAction.BuyToCover) ? 1 : -1;
				int delta = teken * ex.Quantity;
				double prijs = ex.Price;

				bool opening = false;
				bool gesloten = false;
				double pnl = 0;
				Pos kopie = null;
				double exitPrijs = 0;
				bool wasGeforceerd = false;
				DateTime nuUtc = ex.Time.ToUniversalTime();

				lock (slot)
				{
					Pos p;
					if (!posities.TryGetValue(sleutel, out p)) { p = new Pos(); posities[sleutel] = p; }

					int voor = p.Netto;
					if (voor == 0)
					{
						p.Netto = delta; p.Gemiddelde = prijs; p.Pnl = 0;
						p.EntryTijd = nuUtc; p.EntryPrijs = prijs; p.MaxContracten = Math.Abs(delta);
						p.Richting = Math.Sign(delta); p.ExitWaarde = 0; p.ExitAantal = 0;
						opening = true;
					}
					else if (Math.Sign(voor) == Math.Sign(delta))
					{
						double totaal = Math.Abs(voor) + Math.Abs(delta);
						p.Gemiddelde = (p.Gemiddelde * Math.Abs(voor) + prijs * Math.Abs(delta)) / totaal;
						p.EntryPrijs = p.Gemiddelde;
						p.Netto = voor + delta;
						p.MaxContracten = Math.Max(p.MaxContracten, Math.Abs(p.Netto));
					}
					else
					{
						int dicht = Math.Min(Math.Abs(voor), Math.Abs(delta));
						p.Pnl += (prijs - p.Gemiddelde) * Math.Sign(voor) * dicht * puntWaarde;
						p.ExitWaarde += prijs * dicht; p.ExitAantal += dicht;
						p.Netto = voor + delta;
						if (p.Netto == 0 || Math.Sign(p.Netto) != Math.Sign(voor))
						{
							gesloten = true; pnl = p.Pnl;
							exitPrijs = p.ExitAantal > 0 ? p.ExitWaarde / p.ExitAantal : prijs;
							kopie = new Pos { EntryTijd = p.EntryTijd, EntryPrijs = p.EntryPrijs, MaxContracten = p.MaxContracten, Richting = p.Richting };
							wasGeforceerd = geforceerd.Remove(sleutel);
							p.Pnl = 0; p.ExitWaarde = 0; p.ExitAantal = 0;
							if (p.Netto != 0)
							{
								p.Gemiddelde = prijs; p.EntryPrijs = prijs; p.EntryTijd = nuUtc;
								p.MaxContracten = Math.Abs(p.Netto); p.Richting = Math.Sign(p.Netto);
								opening = true;
							}
						}
					}
				}

				bool melden = MeldSim101 || rekening.Name != "Sim101";
				if (melden)
				{
					if (opening) Stuur("entry", "", 0, ex.Instrument.FullName, rekening.Name, null, 0, DateTime.MinValue, DateTime.MinValue, 0, 0, false, 0, 0);
					if (gesloten)
					{
						double kapitaal = TotaalKapitaal();
						double drempel = kapitaal > 0 ? kapitaal * BePercentage / 100.0 : NoodDrempel;
						string uitslag = Math.Abs(pnl) < drempel ? "BE" : (pnl > 0 ? "TP" : "SL");
						Stuur("exit", uitslag, pnl, ex.Instrument.FullName, rekening.Name,
							kopie.Richting > 0 ? "long" : "short", kopie.MaxContracten,
							kopie.EntryTijd, nuUtc, kopie.EntryPrijs, exitPrijs, wasGeforceerd, kapitaal, drempel);
					}
				}

				if (ForceerBuitenVenster) Handhaaf();
			}
			catch (Exception ex2)
			{
				Schrijf("TradingCoachBridge fout: " + ex2.Message);
			}
		}

		private static string Num(double d)
		{
			return d.ToString("0.00####", CultureInfo.InvariantCulture);
		}

		private static string Iso(DateTime t)
		{
			return t == DateTime.MinValue ? "" : t.ToString("yyyy-MM-ddTHH:mm:ss.fffZ", CultureInfo.InvariantCulture);
		}

		private void Stuur(string gebeurtenis, string uitslag, double pnl, string instrument, string rekening,
			string richting, int contracten, DateTime entryT, DateTime exitT, double entryP, double exitP,
			bool geforceerdeSluiting, double kapitaal, double drempel)
		{
			try
			{
				int duur = (entryT == DateTime.MinValue || exitT == DateTime.MinValue) ? 0 : (int)Math.Max(0, (exitT - entryT).TotalSeconds);
				string json = "{\"secret\":\"" + Secret + "\","
					+ "\"event\":\"" + gebeurtenis + "\","
					+ "\"result\":\"" + uitslag + "\","
					+ "\"pnl\":" + Num(pnl) + ","
					+ "\"instrument\":\"" + instrument.Replace("\"", "") + "\","
					+ "\"account\":\"" + rekening.Replace("\"", "") + "\","
					+ "\"direction\":\"" + (richting ?? "") + "\","
					+ "\"contracts\":" + contracten + ","
					+ "\"entry_time\":\"" + Iso(entryT) + "\","
					+ "\"exit_time\":\"" + Iso(exitT) + "\","
					+ "\"duration_seconds\":" + duur + ","
					+ "\"entry_price\":" + Num(entryP) + ","
					+ "\"exit_price\":" + Num(exitP) + ","
					+ "\"capital\":" + Num(kapitaal) + ","
					+ "\"be_threshold\":" + Num(drempel) + ","
					+ "\"forced\":" + (geforceerdeSluiting ? "true" : "false") + "}";

				WebClient wc = new WebClient();
				wc.Encoding = Encoding.UTF8;
				wc.Headers[HttpRequestHeader.ContentType] = "application/json";
				wc.Headers["ngrok-skip-browser-warning"] = "1";
				wc.UploadStringCompleted += (s, a) =>
				{
					if (a.Error != null && gebeurtenis != "heartbeat")
						Schrijf("TradingCoachBridge kon niet melden: " + a.Error.Message);
					wc.Dispose();
				};
				wc.UploadStringAsync(new Uri(WebhookUrl), "POST", json);
			}
			catch (Exception ex)
			{
				Schrijf("TradingCoachBridge verzendfout: " + ex.Message);
			}
		}

		private void Schrijf(string tekst)
		{
			try { NinjaTrader.Code.Output.Process(tekst, PrintTo.OutputTab1); } catch { }
			try { Log(tekst, LogLevel.Information); } catch { }
		}
	}
}
