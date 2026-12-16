//+------------------------------------------------------------------+
//|                                  XAUUSD_M30_MeanReversion.mq5    |
//|  Trading Challenge: XAUUSD M30 Mean Reversion Battle             |
//|                                                                  |
//|  Idea: fade stretched moves back toward the recent average.      |
//|  Entry inputs (only): RSI(14), ATR(14), spread_now,              |
//|    spread_pctile(period=100), cost_spread_flag(k=1.5, period=50) |
//|  Exits: SL 1.2 x ATR, partial TP at 1R and 2R, then trail the    |
//|    remainder by 1.2 x ATR.                                       |
//|  Risk: 1% per trade sized from SL distance, SL on every order,   |
//|    no new trades after a 3% daily loss, max one open position.   |
//|  Hard rules: single file, standard library only, no DLL,         |
//|    no WebRequest/sockets/SendMail/SendNotification/SendFTP.      |
//+------------------------------------------------------------------+
#property copyright "Mean Reversion Battle entry"
#property version   "1.00"
#property strict

#include <Trade\Trade.mqh>

//--- Strategy inputs
input group "Indicators"
input int      InpRsiPeriod        = 14;     // RSI period
input double   InpRsiOversold      = 30.0;   // RSI oversold (buy zone)
input double   InpRsiOverbought    = 70.0;   // RSI overbought (sell zone)
input int      InpAtrPeriod        = 14;     // ATR period
input double   InpMaxBarRangeAtr   = 2.0;    // Skip if signal bar range > x ATR (shock bar)

input group "Spread filters"
input int      InpMaxSpreadPoints  = 30;     // Skip entries when spread_now > this (points)
input int      InpSpreadPctPeriod  = 100;    // spread_pctile period (bars)
input double   InpMaxSpreadPctile  = 80.0;   // Skip if spread_pctile > this (0-100)
input double   InpCostSpreadK      = 1.5;    // cost_spread_flag k
input int      InpCostSpreadPeriod = 50;     // cost_spread_flag period (bars)

input group "Exits"
input double   InpSlAtrMult        = 1.2;    // Stop-loss = x ATR from entry
input double   InpTp1R             = 1.0;    // Partial TP 1 at x R
input double   InpTp2R             = 2.0;    // Partial TP 2 at x R
input double   InpTp1ClosePct      = 33.0;   // % of initial volume closed at TP1
input double   InpTp2ClosePct      = 33.0;   // % of initial volume closed at TP2
input double   InpTrailAtrMult     = 1.2;    // Trail remainder by x ATR (after TP2)
input bool     InpBreakevenAtTp1   = true;   // Move SL to entry after TP1

input group "Risk"
input double   InpRiskPct          = 1.0;    // Risk per trade (% of balance, max 1)
input double   InpDailyLossPct     = 3.0;    // Stop new trades after this daily loss (%)

input group "Sessions (London + New York)"
input int      InpServerGmtOffset  = 2;      // Broker server time offset from GMT (hours)
input int      InpSessionStartGmt  = 7;      // London open (GMT hour)
input int      InpSessionEndGmt    = 21;     // New York close (GMT hour)

input group "Misc"
input ulong    InpMagic            = 20261216;
input int      InpSlippagePoints   = 30;

//--- Globals
CTrade   g_trade;
int      g_rsiHandle = INVALID_HANDLE;
int      g_atrHandle = INVALID_HANDLE;
datetime g_lastBarTime = 0;
datetime g_dayStart    = 0;
double   g_dayStartBalance = 0.0;
bool     g_dayLocked   = false;

//+------------------------------------------------------------------+
//| Helpers                                                          |
//+------------------------------------------------------------------+
double Pt()     { return SymbolInfoDouble(_Symbol, SYMBOL_POINT); }
int    Dg()     { return (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS); }
double NormPx(double p) { return NormalizeDouble(p, Dg()); }

bool GetBuf(int handle, int shift, double &val)
{
   double b[];
   if(CopyBuffer(handle, 0, shift, 1, b) != 1) return false;
   val = b[0];
   return (val != EMPTY_VALUE);
}

//--- spread_now: current spread in points
int SpreadNow()
{
   return (int)SymbolInfoInteger(_Symbol, SYMBOL_SPREAD);
}

//--- spread_pctile(period): % of the last `period` closed bars whose
//    recorded spread is <= the current spread (0..100).
double SpreadPctile(int period)
{
   int sp[];
   int n = CopySpread(_Symbol, PERIOD_CURRENT, 1, period, sp);
   if(n <= 0) return 100.0;   // no data -> treat as worst case
   int now = SpreadNow(), cnt = 0;
   for(int i = 0; i < n; i++) if(sp[i] <= now) cnt++;
   return 100.0 * cnt / n;
}

//--- cost_spread_flag(k, period): true when the current spread is
//    more than k times the average spread of the last `period` bars.
bool CostSpreadFlag(double k, int period)
{
   int sp[];
   int n = CopySpread(_Symbol, PERIOD_CURRENT, 1, period, sp);
   if(n <= 0) return true;    // no data -> block
   double sum = 0;
   for(int i = 0; i < n; i++) sum += sp[i];
   double avg = sum / n;
   if(avg <= 0) avg = 1;
   return (SpreadNow() > k * avg);
}

//--- London + New York session check, in GMT using the server offset.
bool InSession()
{
   datetime gmt = TimeCurrent() - InpServerGmtOffset * 3600;
   MqlDateTime t; TimeToStruct(gmt, t);
   if(t.day_of_week == 0 || t.day_of_week == 6) return false;
   return (t.hour >= InpSessionStartGmt && t.hour < InpSessionEndGmt);
}

//--- Our open position (max one). Returns ticket or 0.
ulong OurPosition()
{
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong tk = PositionGetTicket(i);
      if(tk == 0) continue;
      if(PositionGetString(POSITION_SYMBOL) == _Symbol &&
         (ulong)PositionGetInteger(POSITION_MAGIC) == InpMagic)
         return tk;
   }
   return 0;
}

double NormVolDown(double v)
{
   double step = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   double vmax = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   if(step <= 0) step = 0.01;
   v = MathFloor(v / step + 1e-9) * step;
   if(v > vmax) v = vmax;
   int volDigits = (int)MathMax(0, MathCeil(-MathLog10(step)));
   return NormalizeDouble(v, volDigits);
}

//--- Lots so that a stop of `slDist` price units loses <= risk% of balance.
double LotsForRisk(ENUM_ORDER_TYPE type, double entry, double slDist)
{
   double riskPct   = MathMin(InpRiskPct, 1.0);   // challenge cap: 1%
   double riskMoney = AccountInfoDouble(ACCOUNT_BALANCE) * riskPct / 100.0;
   double sl = (type == ORDER_TYPE_BUY) ? entry - slDist : entry + slDist;
   double lossPerLot = 0.0;
   if(!OrderCalcProfit(type, _Symbol, 1.0, entry, sl, lossPerLot) || lossPerLot == 0.0)
   {
      double tv = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE_LOSS);
      double ts = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
      if(tv <= 0 || ts <= 0) return 0.0;
      lossPerLot = slDist / ts * tv;
   }
   lossPerLot = MathAbs(lossPerLot);
   if(lossPerLot <= 0) return 0.0;
   double lots = NormVolDown(riskMoney / lossPerLot);
   if(lots < SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN)) return 0.0; // would exceed 1%
   return lots;
}

//--- Per-position state stored in terminal global variables
//    (survives EA restarts): initial R distance, initial volume, stage.
string GvKey(ulong tk, string f) { return "MRB_" + (string)tk + "_" + f; }
void   GvSet(ulong tk, string f, double v) { GlobalVariableSet(GvKey(tk, f), v); }
double GvGet(ulong tk, string f, double def)
{
   string k = GvKey(tk, f);
   return GlobalVariableCheck(k) ? GlobalVariableGet(k) : def;
}
void GvCleanup()
{
   for(int i = GlobalVariablesTotal() - 1; i >= 0; i--)
   {
      string name = GlobalVariableName(i);
      if(StringFind(name, "MRB_") != 0) continue;
      string parts[];
      if(StringSplit(name, '_', parts) < 3) continue;
      ulong tk = (ulong)StringToInteger(parts[1]);
      if(!PositionSelectByTicket(tk)) GlobalVariableDel(name);
   }
}

//+------------------------------------------------------------------+
//| Daily loss guard                                                 |
//+------------------------------------------------------------------+
void UpdateDay()
{
   MqlDateTime t; TimeToStruct(TimeCurrent(), t);
   t.hour = 0; t.min = 0; t.sec = 0;
   datetime today = StructToTime(t);
   if(today != g_dayStart)
   {
      g_dayStart        = today;
      g_dayStartBalance = AccountInfoDouble(ACCOUNT_BALANCE);
      g_dayLocked       = false;
   }
   if(!g_dayLocked && g_dayStartBalance > 0)
   {
      double now = MathMin(AccountInfoDouble(ACCOUNT_BALANCE),
                           AccountInfoDouble(ACCOUNT_EQUITY));
      double lossPct = (g_dayStartBalance - now) / g_dayStartBalance * 100.0;
      if(lossPct >= InpDailyLossPct)
      {
         g_dayLocked = true;
         PrintFormat("Daily loss %.2f%% reached: no new trades until tomorrow.", lossPct);
      }
   }
}

//+------------------------------------------------------------------+
//| Entry logic (evaluated once per new closed bar)                  |
//+------------------------------------------------------------------+
void TryEntry()
{
   if(g_dayLocked)            return;
   if(OurPosition() != 0)     return;   // max one open position
   if(!InSession())           return;

   //--- spread filters
   int spreadNow = SpreadNow();
   if(spreadNow > InpMaxSpreadPoints)                       return;
   if(SpreadPctile(InpSpreadPctPeriod) > InpMaxSpreadPctile) return;
   if(CostSpreadFlag(InpCostSpreadK, InpCostSpreadPeriod))  return;

   //--- indicators on closed bars
   double rsi1, rsi2, atr1;
   if(!GetBuf(g_rsiHandle, 1, rsi1) || !GetBuf(g_rsiHandle, 2, rsi2)) return;
   if(!GetBuf(g_atrHandle, 1, atr1) || atr1 <= 0)                   return;

   //--- skip shock bars: a range far beyond ATR is momentum, not a stretch to fade
   double barRange = iHigh(_Symbol, PERIOD_CURRENT, 1) - iLow(_Symbol, PERIOD_CURRENT, 1);
   if(barRange > InpMaxBarRangeAtr * atr1) return;

   //--- mean reversion: stretched (RSI extreme) and starting to turn back
   bool buySig  = (rsi2 < InpRsiOversold   && rsi1 > rsi2);
   bool sellSig = (rsi2 > InpRsiOverbought && rsi1 < rsi2);
   if(!buySig && !sellSig) return;

   ENUM_ORDER_TYPE type = buySig ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   double entry  = (type == ORDER_TYPE_BUY) ? SymbolInfoDouble(_Symbol, SYMBOL_ASK)
                                            : SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double slDist = InpSlAtrMult * atr1;

   //--- respect broker minimum stop distance
   double minStop = (SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) + spreadNow) * Pt();
   if(slDist < minStop) return;

   double sl   = NormPx(type == ORDER_TYPE_BUY ? entry - slDist : entry + slDist);
   double lots = LotsForRisk(type, entry, slDist);
   if(lots <= 0) return;

   bool ok = (type == ORDER_TYPE_BUY)
             ? g_trade.Buy (lots, _Symbol, 0.0, sl, 0.0, "MRB")
             : g_trade.Sell(lots, _Symbol, 0.0, sl, 0.0, "MRB");
   if(!ok || (g_trade.ResultRetcode() != TRADE_RETCODE_DONE &&
              g_trade.ResultRetcode() != TRADE_RETCODE_PLACED))
   {
      PrintFormat("Entry failed: %d %s", g_trade.ResultRetcode(), g_trade.ResultRetcodeDescription());
      return;
   }

   ulong tk = OurPosition();
   if(tk != 0 && PositionSelectByTicket(tk))
   {
      //--- R is measured from the actual fill and the actual stop
      double fill = PositionGetDouble(POSITION_PRICE_OPEN);
      double psl  = PositionGetDouble(POSITION_SL);
      GvSet(tk, "R",     MathAbs(fill - psl));
      GvSet(tk, "VOL0",  PositionGetDouble(POSITION_VOLUME));
      GvSet(tk, "STAGE", 0);
   }
}

//+------------------------------------------------------------------+
//| Position management: partials at 1R / 2R, then ATR trail         |
//+------------------------------------------------------------------+
bool ClosePart(ulong tk, double vol)
{
   double vmin = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double cur  = PositionGetDouble(POSITION_VOLUME);
   vol = NormVolDown(vol);
   if(vol < vmin) return false;               // too small to split
   if(cur - vol < vmin) return false;         // would leave an invalid remainder
   return g_trade.PositionClosePartial(tk, vol);
}

void ModifySl(ulong tk, double newSl)
{
   newSl = NormPx(newSl);
   double tp = PositionGetDouble(POSITION_TP);
   if(!g_trade.PositionModify(tk, newSl, tp))
      PrintFormat("SL modify failed: %d", g_trade.ResultRetcode());
}

void ManagePosition()
{
   ulong tk = OurPosition();
   if(tk == 0 || !PositionSelectByTicket(tk)) return;

   long   ptype = PositionGetInteger(POSITION_TYPE);
   double open  = PositionGetDouble(POSITION_PRICE_OPEN);
   double sl    = PositionGetDouble(POSITION_SL);
   double px    = (ptype == POSITION_TYPE_BUY) ? SymbolInfoDouble(_Symbol, SYMBOL_BID)
                                               : SymbolInfoDouble(_Symbol, SYMBOL_ASK);

   //--- safety: every position must carry a stop
   double R = GvGet(tk, "R", 0.0);
   if(R <= 0)
   {
      double atr; if(!GetBuf(g_atrHandle, 1, atr)) return;
      R = InpSlAtrMult * atr;
      GvSet(tk, "R", R);
      GvSet(tk, "VOL0", PositionGetDouble(POSITION_VOLUME));
      GvSet(tk, "STAGE", 0);
   }
   if(sl == 0.0)
   {
      ModifySl(tk, ptype == POSITION_TYPE_BUY ? open - R : open + R);
      return;
   }

   double vol0  = GvGet(tk, "VOL0", PositionGetDouble(POSITION_VOLUME));
   int    stage = (int)GvGet(tk, "STAGE", 0);
   double profitDist = (ptype == POSITION_TYPE_BUY) ? px - open : open - px;

   //--- TP1 at 1R
   if(stage == 0 && profitDist >= InpTp1R * R)
   {
      ClosePart(tk, vol0 * InpTp1ClosePct / 100.0);
      stage = 1; GvSet(tk, "STAGE", stage);
      if(PositionSelectByTicket(tk) && InpBreakevenAtTp1)
      {
         bool better = (ptype == POSITION_TYPE_BUY) ? (open > sl) : (open < sl);
         if(better) ModifySl(tk, open);
      }
      if(!PositionSelectByTicket(tk)) return;
      sl = PositionGetDouble(POSITION_SL);
   }

   //--- TP2 at 2R
   if(stage == 1 && profitDist >= InpTp2R * R)
   {
      ClosePart(tk, vol0 * InpTp2ClosePct / 100.0);
      stage = 2; GvSet(tk, "STAGE", stage);
      if(!PositionSelectByTicket(tk)) return;
      sl = PositionGetDouble(POSITION_SL);
   }

   //--- after TP2: trail remainder by 1.2 x ATR (only ever tightens)
   if(stage >= 2)
   {
      double atr; if(!GetBuf(g_atrHandle, 1, atr) || atr <= 0) return;
      double trail = InpTrailAtrMult * atr;
      double minStop = SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * Pt();
      if(trail < minStop) trail = minStop;
      if(ptype == POSITION_TYPE_BUY)
      {
         double newSl = NormPx(px - trail);
         if(newSl > sl + Pt()) ModifySl(tk, newSl);
      }
      else
      {
         double newSl = NormPx(px + trail);
         if(newSl < sl - Pt()) ModifySl(tk, newSl);
      }
   }
}

//+------------------------------------------------------------------+
//| Event handlers                                                   |
//+------------------------------------------------------------------+
int OnInit()
{
   if(InpRiskPct <= 0 || InpSlAtrMult <= 0 || InpAtrPeriod < 1 || InpRsiPeriod < 1)
      return INIT_PARAMETERS_INCORRECT;

   g_rsiHandle = iRSI(_Symbol, PERIOD_CURRENT, InpRsiPeriod, PRICE_CLOSE);
   g_atrHandle = iATR(_Symbol, PERIOD_CURRENT, InpAtrPeriod);
   if(g_rsiHandle == INVALID_HANDLE || g_atrHandle == INVALID_HANDLE)
      return INIT_FAILED;

   g_trade.SetExpertMagicNumber(InpMagic);
   g_trade.SetDeviationInPoints(InpSlippagePoints);
   g_trade.SetTypeFillingBySymbol(_Symbol);

   if(_Period != PERIOD_M30)
      Print("Note: designed for M30; current timeframe is ", EnumToString(_Period));

   UpdateDay();
   GvCleanup();
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   if(g_rsiHandle != INVALID_HANDLE) IndicatorRelease(g_rsiHandle);
   if(g_atrHandle != INVALID_HANDLE) IndicatorRelease(g_atrHandle);
}

void OnTick()
{
   UpdateDay();
   ManagePosition();

   datetime bar = iTime(_Symbol, PERIOD_CURRENT, 0);
   if(bar != g_lastBarTime)
   {
      g_lastBarTime = bar;
      GvCleanup();
      TryEntry();
   }
}
//+------------------------------------------------------------------+
