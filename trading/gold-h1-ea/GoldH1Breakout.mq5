//+------------------------------------------------------------------+
//| GoldH1Breakout.mq5 - demo-only gold breakout bot for MetaTrader 5 |
//|                                                                  |
//| Buy : an H1 candle closes above the highest high of the 20       |
//|       candles before it, and above EMA 200.                      |
//| Sell: an H1 candle closes below the lowest low of the 20 candles |
//|       before it, and below EMA 200.                              |
//| SL and TP are both 3 x ATR(14, Wilder). Out after 60 candles.    |
//+------------------------------------------------------------------+
#property copyright "Practice use on demo accounts"
#property version   "1.00"

#include <Trade/Trade.mqh>

input double InpLots          = 0.01;   // Lot size
input double InpMaxRiskPct    = 2.0;    // Skip a trade that could lose more than this % of balance
input int    InpMaxLossesDay  = 2;      // Stop for the day after this many losses
input bool   InpCountAll      = true;   // Count your own losing trades in that limit too
input double InpMaxSpread     = 0.50;   // Skip a trade if the spread is wider than this ($)
input int    InpBreakout      = 20;     // Candles to break out of
input int    InpEma           = 200;    // Trend EMA
input int    InpAtr           = 14;     // ATR period
input double InpAtrMult       = 3.0;    // SL and TP distance in ATR
input int    InpMaxHold       = 60;     // Close after this many H1 candles
input long   InpMagic         = 20261229; // Marks this bot's trades

#define HISTORY_BARS 1000

CTrade   trade;
datetime lastBar = 0;
string   status  = "Waiting for the next H1 candle to close.";

//--- Demo only. This is not an input on purpose.
bool IsDemo()
  {
   return AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_DEMO;
  }

int OnInit()
  {
   if(!IsDemo())
     {
      Alert("GoldH1Breakout only runs on a DEMO account. Nothing was started.");
      return INIT_FAILED;
     }
   string name = _Symbol;
   StringToUpper(name);
   if(StringFind(name, "GOLD") < 0 && StringFind(name, "XAU") < 0)
     {
      Alert("GoldH1Breakout is only for gold. Attach it to a GOLD or XAUUSD chart.");
      return INIT_FAILED;
     }
   if(InpLots <= 0 || InpAtrMult <= 0 || InpBreakout < 2 || InpEma < 2 || InpAtr < 2 ||
      InpMaxHold < 1 || InpBreakout + 5 > HISTORY_BARS || InpEma * 3 > HISTORY_BARS)
     {
      Alert("GoldH1Breakout: one of the settings is not valid.");
      return INIT_PARAMETERS_INCORRECT;
     }
   trade.SetExpertMagicNumber(InpMagic);
   trade.SetTypeFillingBySymbol(_Symbol);
   trade.SetDeviationInPoints(30);
   // Start with the next candle, so attaching the bot never enters a late trade.
   lastBar = iTime(_Symbol, PERIOD_H1, 0);
   Show();
   return INIT_SUCCEEDED;
  }

void OnDeinit(const int reason)
  {
   Comment("");
  }

void Show()
  {
   Comment("Gold H1 breakout (demo)\n", status, "\nLosses today: ", LossesToday(), " of ", InpMaxLossesDay);
  }

void Say(string text)
  {
   status = text;
   Print("GoldH1Breakout: ", text);
   Show();
  }

void OnTick()
  {
   if(!IsDemo())
      return;
   datetime bar = iTime(_Symbol, PERIOD_H1, 0);
   if(bar == 0 || bar == lastBar)
      return;

   MqlRates r[];
   ArraySetAsSeries(r, true);            // r[0] is the last CLOSED candle
   int n = CopyRates(_Symbol, PERIOD_H1, 1, HISTORY_BARS, r);
   if(n < HISTORY_BARS)
     {
      status = "Loading price history. Scroll the H1 chart back if this stays.";
      Show();
      return;                            // lastBar is unchanged, so the next tick tries again
     }
   lastBar = bar;
   CheckBar(r, n);
  }

//--- Runs once, just after each H1 candle closes.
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
      if(iBarShift(_Symbol, PERIOD_H1, opened) < InpMaxHold)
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

   double hi = r[1].high, lo = r[1].low;
   for(int i = 2; i <= InpBreakout; i++)
     {
      hi = MathMax(hi, r[i].high);
      lo = MathMin(lo, r[i].low);
     }

   double close = r[0].close;
   int    side  = 0;
   if(close > hi && close > ema)
      side = 1;
   if(close < lo && close < ema)
      side = -1;
   if(side == 0)
     {
      Say("No trade. Buy needs a close above " + DoubleToString(MathMax(hi, ema), 2) +
          ", sell needs a close below " + DoubleToString(MathMin(lo, ema), 2) + ".");
      return;
     }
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
   Enter(side, InpAtrMult * atr);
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
   bool sent = side > 0 ? trade.Buy(InpLots, _Symbol, price, sl, tp, "H1 breakout")
                        : trade.Sell(InpLots, _Symbol, price, sl, tp, "H1 breakout");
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
