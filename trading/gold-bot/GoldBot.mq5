//+------------------------------------------------------------------+
//| GoldBot.mq5 - demo-only gold trading bot for MetaTrader 5         |
//|                                                                  |
//| Three agree (default)                                            |
//|   Buy : for the first time, RSI(14) is above 50, Stochastic      |
//|         (14,3,3) %K is above %D and MACD(12,26,9) is above its   |
//|         signal line, with the close above EMA 200.               |
//|   Sell: the exact opposite, below EMA 200.                       |
//|   SL and TP are both 2 x ATR(14).                                |
//| Breakout                                                         |
//|   Close beyond the 20 candles before it, on the EMA 200 side.    |
//|   SL and TP are both 3 x ATR(14).                                |
//| Both close after 60 candles. Entries are on the next candle.     |
//+------------------------------------------------------------------+
#property copyright "Practice use on demo accounts"
#property version   "2.00"

#include <Trade/Trade.mqh>

enum ENUM_STRATEGY
  {
   THREE_AGREE = 0,  // RSI + Stochastic + MACD agree
   BREAKOUT    = 1   // 20-candle breakout
  };

input ENUM_STRATEGY   InpStrategy  = THREE_AGREE; // Strategy
input ENUM_TIMEFRAMES InpTimeframe = PERIOD_H1;   // Timeframe the bot reads (H1 is the most tested)
input double InpLots          = 0.01;   // Lot size
input double InpMaxRiskPct    = 2.0;    // Skip a trade that could lose more than this % of balance
input int    InpMaxLossesDay  = 2;      // Stop for the day after this many losses
input bool   InpCountAll      = true;   // Count your own losing trades in that limit too
input double InpMaxSpread     = 0.50;   // Skip a trade if the spread is wider than this ($)
input int    InpBreakout      = 20;     // Candles to break out of
input int    InpEma           = 200;    // Trend EMA
input int    InpAtr           = 14;     // ATR period
input double InpAtrMult       = 0;      // SL and TP in ATR (0 = tested value: 2 or 3)
input int    InpMaxHold       = 60;     // Close after this many candles
input long   InpMagic         = 20261229; // Marks this bot's trades

#define HISTORY_BARS 1000

CTrade   trade;
datetime lastBar = 0;
string   status  = "Waiting for the next candle to close.";

//--- Demo only. This is not an input on purpose.
bool IsDemo()
  {
   return AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_DEMO;
  }

int OnInit()
  {
   if(!IsDemo())
     {
      Alert("GoldBot only runs on a DEMO account. Nothing was started.");
      return INIT_FAILED;
     }
   string name = _Symbol;
   StringToUpper(name);
   if(StringFind(name, "GOLD") < 0 && StringFind(name, "XAU") < 0)
     {
      Alert("GoldBot is only for gold. Attach it to a GOLD or XAUUSD chart.");
      return INIT_FAILED;
     }
   if(InpLots <= 0 || InpAtrMult < 0 || InpBreakout < 2 || InpEma < 2 || InpAtr < 2 ||
      InpMaxHold < 1 || InpBreakout + 5 > HISTORY_BARS || InpEma * 3 > HISTORY_BARS)
     {
      Alert("GoldBot: one of the settings is not valid.");
      return INIT_PARAMETERS_INCORRECT;
     }
   trade.SetExpertMagicNumber(InpMagic);
   trade.SetTypeFillingBySymbol(_Symbol);
   trade.SetDeviationInPoints(30);
   // Start with the next candle, so attaching the bot never enters a late trade.
   lastBar = iTime(_Symbol, InpTimeframe, 0);
   Show();
   return INIT_SUCCEEDED;
  }

void OnDeinit(const int reason)
  {
   Comment("");
  }

void Show()
  {
   Comment("Gold bot (demo), ", InpStrategy == THREE_AGREE ? "RSI + Stochastic + MACD" : "breakout", ", ", EnumToString(InpTimeframe), "\n", status, "\nLosses today: ", LossesToday(), " of ", InpMaxLossesDay);
  }

void Say(string text)
  {
   status = text;
   Print("GoldBot: ", text);
   Show();
  }

void OnTick()
  {
   if(!IsDemo())
      return;
   datetime bar = iTime(_Symbol, InpTimeframe, 0);
   if(bar == 0 || bar == lastBar)
      return;

   MqlRates r[];
   ArraySetAsSeries(r, true);            // r[0] is the last CLOSED candle
   int n = CopyRates(_Symbol, InpTimeframe, 1, HISTORY_BARS, r);
   if(n < HISTORY_BARS)
     {
      status = "Loading price history. Scroll the chart back if this stays.";
      Show();
      return;                            // lastBar is unchanged, so the next tick tries again
     }
   lastBar = bar;
   CheckBar(r, n);
  }

//--- Runs once, just after each candle closes.
void CheckBar(const MqlRates &r[], const int n)
  {
   ulong mine = 0;
   bool  other = false;
   FindPosition(mine, other);
   if(mine > 0)
     {
      if(!PositionSelectByTicket(mine))
         return;
      datetime opened = (datetime)PositionGetInteger(POSITION_TIME);
      if(iBarShift(_Symbol, InpTimeframe, opened) < InpMaxHold)
        {
         Say("Trade is open. SL and TP are set.");
         return;
        }
      if(!trade.PositionClose(mine))
        {
         lastBar = 0;                    // try again on the next tick
         Say("Could not close the old trade: " + trade.ResultRetcodeDescription());
         return;
        }
      Say("Closed a trade that reached its time limit.");
     }

   double ema = r[n - 1].close, k = 2.0 / (InpEma + 1);
   for(int i = n - 2; i >= 0; i--)
      ema += k * (r[i].close - ema);

   double atr = 0;
   for(int i = n - 2; i >= 0; i--)
     {
      double tr = MathMax(r[i].high, r[i + 1].close) - MathMin(r[i].low, r[i + 1].close);
      int    c  = n - 1 - i;             // how many ranges so far
      atr = (c <= InpAtr) ? atr + (tr - atr) / c : atr + (tr - atr) / InpAtr;
     }

   int side = InpStrategy == THREE_AGREE ? ThreeAgree(r, n, ema) : Breakout(r, ema);
   if(side == 0)
      return;
   if(other)
     {
      Say("Signal skipped: you already have a gold trade open.");
      return;
     }
   int losses = LossesToday();
   if(losses < 0)
     {
      Say("Signal skipped: could not read today's trades to count losses.");
      return;
     }
   if(losses >= InpMaxLossesDay)
     {
      Say("Signal skipped: the daily loss limit is reached. Back tomorrow.");
      return;
     }
   double mult = InpAtrMult > 0 ? InpAtrMult : (InpStrategy == THREE_AGREE ? 2.0 : 3.0);
   Enter(side, mult * atr);
  }

//--- 1 buy, -1 sell, 0 nothing.
int Breakout(const MqlRates &r[], const double ema)
  {
   double hi = r[1].high, lo = r[1].low;
   for(int i = 2; i <= InpBreakout; i++)
     {
      hi = MathMax(hi, r[i].high);
      lo = MathMin(lo, r[i].low);
     }
   if(r[0].close > hi && r[0].close > ema)
      return 1;
   if(r[0].close < lo && r[0].close < ema)
      return -1;
   Say("No trade. Buy needs a close above " + DoubleToString(MathMax(hi, ema), 2) +
       ", sell needs a close below " + DoubleToString(MathMin(lo, ema), 2) + ".");
   return 0;
  }

//--- 1 when RSI, Stochastic and MACD all point up, -1 when all point down, 0 when they disagree.
int Agree(const double rsi, const double k, const double d, const double hist)
  {
   if(rsi > 50 && k > d && hist > 0)
      return 1;
   if(rsi < 50 && k < d && hist < 0)
      return -1;
   return 0;
  }

//--- Raw stochastic of candle i, before smoothing.
double RawK(const MqlRates &r[], const int i)
  {
   double hi = r[i].high, lo = r[i].low;
   for(int j = i + 1; j < i + 14; j++)
     {
      hi = MathMax(hi, r[j].high);
      lo = MathMin(lo, r[j].low);
     }
   return hi > lo ? 100.0 * (r[i].close - lo) / (hi - lo) : 50.0;
  }

int ThreeAgree(const MqlRates &r[], const int n, const double ema)
  {
   double up = 0, down = 0, fast = r[n - 1].close, slow = fast, sig = 0;
   double rsi[2], hist[2], k[4], d[2];
   for(int i = n - 2; i >= 0; i--)
     {
      double move = r[i].close - r[i + 1].close;
      up   += (MathMax(move, 0) - up) / 14;
      down += (MathMax(-move, 0) - down) / 14;
      fast += (r[i].close - fast) * 2.0 / 13;
      slow += (r[i].close - slow) * 2.0 / 27;
      sig  += (fast - slow - sig) * 2.0 / 10;
      if(i < 2)
        {
         rsi[i]  = down > 0 ? 100 - 100 / (1 + up / down) : 100;
         hist[i] = fast - slow - sig;
        }
     }
   for(int i = 0; i < 4; i++)
      k[i] = (RawK(r, i) + RawK(r, i + 1) + RawK(r, i + 2)) / 3;
   for(int i = 0; i < 2; i++)
      d[i] = (k[i] + k[i + 1] + k[i + 2]) / 3;

   int now = Agree(rsi[0], k[0], d[0], hist[0]), before = Agree(rsi[1], k[1], d[1], hist[1]);
   string seen = " RSI " + DoubleToString(rsi[0], 0) + ", Stochastic " + DoubleToString(k[0], 0) + "/" +
                 DoubleToString(d[0], 0) + ", MACD minus signal " + DoubleToString(hist[0], 2) + ".";
   if(now == 0)
      Say("No trade: the three do not agree." + seen);
   else if(now == before)
      Say("No trade: they already agreed on the last candle, so it is late." + seen);
   else if((r[0].close - ema) * now <= 0)
      Say("No trade: they agree, but against the EMA 200 trend." + seen);
   else
      return now;
   return 0;
  }

void Enter(const int side, const double dist)
  {
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK), bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   if(ask <= 0 || bid <= 0 || dist <= 0)
     {
      Say("Signal skipped: no price.");
      return;
     }
   if(ask - bid > InpMaxSpread)
     {
      Say("Signal skipped: spread is " + DoubleToString(ask - bid, 2) + ".");
      return;
     }
   double price = side > 0 ? ask : bid;
   double sl = NormalizeDouble(price - side * dist, _Digits);
   double tp = NormalizeDouble(price + side * dist, _Digits);

   ENUM_ORDER_TYPE type = side > 0 ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   double result = 0, balance = AccountInfoDouble(ACCOUNT_BALANCE);
   if(!OrderCalcProfit(type, _Symbol, InpLots, price, sl, result) || balance <= 0)
     {
      Say("Signal skipped: could not work out the risk.");
      return;
     }
   double pct = 100.0 * MathAbs(result) / balance;
   if(pct > InpMaxRiskPct)
     {
      Say("Signal skipped: one loss would take " + DoubleToString(pct, 1) + "% of the balance. The limit is " +
          DoubleToString(InpMaxRiskPct, 1) + "%.");
      return;
     }
   bool sent = side > 0 ? trade.Buy(InpLots, _Symbol, price, sl, tp, "GoldBot")
                        : trade.Sell(InpLots, _Symbol, price, sl, tp, "GoldBot");
   uint code = trade.ResultRetcode();
   if(sent && (code == TRADE_RETCODE_DONE || code == TRADE_RETCODE_PLACED || code == TRADE_RETCODE_DONE_PARTIAL))
     {
      string did = side > 0 ? "Bought" : "Sold";
      Say(did + " at about " + DoubleToString(price, 2) + ", SL " +
          DoubleToString(sl, 2) + ", TP " + DoubleToString(tp, 2) + ".");
     }
   else
      Say("Order was refused: " + trade.ResultRetcodeDescription());   // no retry, so it never enters late
  }

//--- mine: this bot's open trade. other: any other open trade on this symbol.
void FindPosition(ulong &mine, bool &other)
  {
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong t = PositionGetTicket(i);
      if(t == 0 || PositionGetString(POSITION_SYMBOL) != _Symbol)
         continue;
      if(PositionGetInteger(POSITION_MAGIC) == InpMagic)
         mine = t;
      else
         other = true;
     }
  }

//--- Losing trades closed since midnight, broker server time. -1 if history is not available.
int LossesToday()
  {
   datetime now = TimeCurrent(), day = now - now % 86400;
   if(!HistorySelect(day, now + 86400))
      return -1;
   int n = 0;
   for(int i = HistoryDealsTotal() - 1; i >= 0; i--)
     {
      ulong d = HistoryDealGetTicket(i);
      if(d == 0)
         continue;
      long entry = HistoryDealGetInteger(d, DEAL_ENTRY);
      if(entry != DEAL_ENTRY_OUT && entry != DEAL_ENTRY_OUT_BY && entry != DEAL_ENTRY_INOUT)
         continue;
      if(!InpCountAll && HistoryDealGetInteger(d, DEAL_MAGIC) != InpMagic)
         continue;
      if(HistoryDealGetDouble(d, DEAL_PROFIT) + HistoryDealGetDouble(d, DEAL_SWAP) +
         HistoryDealGetDouble(d, DEAL_COMMISSION) < 0)
         n++;
     }
   return n;
  }
//+------------------------------------------------------------------+
