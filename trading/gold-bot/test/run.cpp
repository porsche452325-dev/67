#include "mt5.h"
#include "bot.inc"
// run CSV [key=value...]: replays every candle. The stop is checked before the target.
int main(int c, char **v) {
   std::ifstream f(v[1]); string l; while(std::getline(f, l)) { MqlRates r; if(sscanf(l.c_str(), "%lld,%lf,%lf,%lf,%lf", &r.time, &r.open, &r.high, &r.low, &r.close) == 5) B.push_back(r); }
   int manual = 0; for(int i = 2; i < c; i++) { string a = v[i]; size_t e = a.find('='); string k = a.substr(0, e); double x = atof(a.substr(e + 1).c_str());
      if(k == "breakout") InpStrategy = BREAKOUT;
      if(k == "loss") InpMaxLossesDay = x;
      if(k == "bal") bal = x;
      if(k == "spread") spread = x;
      if(k == "real") mode = 2;
      if(k == "reject") reject = true;
      if(k == "symbol") _Symbol = a.substr(e + 1);
      if(k == "manual") manual = 1;
      if(k == "risk") InpMaxRiskPct = x; }
   cur = 1000; int init = OnInit(); fprintf(stderr, "init=%d\n", init); if(init) return 0;
   if(manual) P.push_back({nextId++, 1, 1, 0, 1e9, 0, 0});
   for(cur = 1000; cur < (int)B.size(); cur++) { OnTick(); OnTick();
      for(size_t i = P.size(); i-- > 0;) { Pos &p = P[i]; if(!p.magic) continue; const MqlRates &b = B[cur]; int s = p.side;
         if((b.open - p.sl) * s <= 0) finish(i, b.open, "gap"); else if(s > 0 ? b.low <= p.sl : b.high >= p.sl) finish(i, p.sl, "sl"); else if(s > 0 ? b.high >= p.tp : b.low <= p.tp) finish(i, p.tp, "tp"); } }
   fprintf(stderr, "last=%s\n", lastSay.c_str()); }
