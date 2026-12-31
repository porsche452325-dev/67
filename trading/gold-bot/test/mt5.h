// A tiny stand-in for the parts of MetaTrader 5 the bot uses, so its real code can run on candles from a CSV.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>
using std::string; typedef long long ll; typedef unsigned long ulong; typedef unsigned int uint; typedef ll datetime;
#define input static
struct MqlRates { datetime time; double open, high, low, close; };
template<class T> struct Arr { std::vector<T> v; T &operator[](int i) { return v.at(i); } const T &operator[](int i) const { return v.at(i); } };
enum { INIT_SUCCEEDED, INIT_FAILED, INIT_PARAMETERS_INCORRECT }; enum ENUM_TIMEFRAMES { PERIOD_H1 }; inline string EnumToString(ENUM_TIMEFRAMES) { return "PERIOD_H1"; }
enum { ACCOUNT_TRADE_MODE, ACCOUNT_BALANCE }; enum { ACCOUNT_TRADE_MODE_DEMO, ACCOUNT_TRADE_MODE_REAL = 2 };
enum { SYMBOL_ASK, SYMBOL_BID }; enum ENUM_ORDER_TYPE { ORDER_TYPE_BUY, ORDER_TYPE_SELL };
enum { POSITION_TIME, POSITION_SYMBOL, POSITION_MAGIC }; enum { DEAL_ENTRY, DEAL_MAGIC, DEAL_PROFIT, DEAL_SWAP, DEAL_COMMISSION };
enum { DEAL_ENTRY_IN, DEAL_ENTRY_OUT, DEAL_ENTRY_INOUT, DEAL_ENTRY_OUT_BY };
enum { TRADE_RETCODE_PLACED = 10008, TRADE_RETCODE_DONE = 10009, TRADE_RETCODE_DONE_PARTIAL = 10010, TRADE_RETCODE_REJECT = 10006 };
struct Pos { ulong id; int side; double e, sl, tp; datetime t; long magic; }; struct Deal { datetime t; double p; long magic; };
static std::vector<MqlRates> B; static int cur = 0; static std::vector<Pos> P; static std::vector<Deal> D; static std::vector<Deal> sel;
static double bal = 10000, spread = 0; static int mode = 0; static bool reject = false; static ulong nextId = 1; static const Pos *ps = nullptr;
static string _Symbol = "GOLD", lastSay; static int _Digits = 2;
inline ll AccountInfoInteger(int) { return mode; } inline double AccountInfoDouble(int) { return bal; }
inline double SymbolInfoDouble(const string &, int w) { return B[cur].open + (w == SYMBOL_ASK ? spread : 0); }
inline datetime iTime(const string &, int, int s) { return B[cur - s].time; } inline datetime TimeCurrent() { return B[cur].time; }
inline int iBarShift(const string &, int, datetime t) { int i = cur; while(i > 0 && B[i].time > t) i--; return cur - i; }
inline int CopyRates(const string &, int, int from, int n, Arr<MqlRates> &a) { a.v.clear(); for(int i = 0; i < n && cur - from - i >= 0; i++) a.v.push_back(B[cur - from - i]); return a.v.size(); }
template<class T> void ArraySetAsSeries(Arr<T> &, bool) {}
inline int PositionsTotal() { return P.size(); } inline ulong PositionGetTicket(int i) { ps = &P[i]; return ps->id; }
inline bool PositionSelectByTicket(ulong t) { for(auto &p : P) if(p.id == t) { ps = &p; return true; } return false; }
inline ll PositionGetInteger(int w) { return w == POSITION_TIME ? ps->t : ps->magic; } inline string PositionGetString(int) { return _Symbol; }
inline bool HistorySelect(datetime a, datetime b) { sel.clear(); for(auto &d : D) if(d.t >= a && d.t <= b) sel.push_back(d); return true; }
inline int HistoryDealsTotal() { return sel.size(); } inline ulong HistoryDealGetTicket(int i) { return i + 1; }
inline ll HistoryDealGetInteger(ulong d, int w) { return w == DEAL_ENTRY ? (ll)DEAL_ENTRY_OUT : sel[d - 1].magic; } inline double HistoryDealGetDouble(ulong d, int w) { return w == DEAL_PROFIT ? sel[d - 1].p : 0; }
inline bool OrderCalcProfit(int t, const string &, double lots, double a, double b, double &r) { r = (t == ORDER_TYPE_BUY ? b - a : a - b) * 100 * lots; return true; }
inline double MathMax(double a, double b) { return std::max(a, b); } inline double MathMin(double a, double b) { return std::min(a, b); } inline double MathAbs(double a) { return std::fabs(a); }
inline double NormalizeDouble(double v, int d) { double m = std::pow(10, d); return std::round(v * m) / m; } inline string DoubleToString(double v, int d) { char s[64]; snprintf(s, 64, "%.*f", d, v); return s; }
inline void StringToUpper(string &s) { for(char &c : s) c = toupper(c); } inline int StringFind(const string &s, const string &f) { size_t p = s.find(f); return p == string::npos ? -1 : (int)p; }
template<class... A> void Comment(A...) {} template<class... A> void Alert(A...) {} inline void Print(const string &, const string &b) { lastSay = b; }
inline void finish(size_t i, double x, const char *why) { Pos p = P[i]; double r = (x - p.e) * p.side; bal += r; D.push_back({B[cur].time, r, p.magic}); printf("%lld,%d,%.2f,%.2f,%.2f,%lld,%.2f,%s\n", p.t, p.side, p.e, p.sl, p.tp, B[cur].time, x, why); P.erase(P.begin() + i); }
struct CTrade {
   uint rc = 0; long magic = 0; void SetExpertMagicNumber(long m) { magic = m; } void SetTypeFillingBySymbol(const string &) {} void SetDeviationInPoints(int) {}
   bool open(int s, double e, double sl, double tp) { rc = reject ? TRADE_RETCODE_REJECT : TRADE_RETCODE_DONE; if(!reject) P.push_back({nextId++, s, e, sl, tp, B[cur].time, magic}); return !reject; }
   bool Buy(double, const string &, double e, double sl, double tp, const string &) { return open(1, e, sl, tp); } bool Sell(double, const string &, double e, double sl, double tp, const string &) { return open(-1, e, sl, tp); }
   bool PositionClose(ulong t) { for(size_t i = 0; i < P.size(); i++) if(P[i].id == t) { finish(i, B[cur].open, "time"); return true; } return false; }
   uint ResultRetcode() { return rc; } string ResultRetcodeDescription() { return "rejected"; } };
// The bot's functions, in the order MetaTrader would find them.
bool IsDemo(); void Show(); void Say(string); void CheckBar(const Arr<MqlRates> &, const int); void Enter(const int, const double); void FindPosition(ulong &, bool &); int LossesToday();
int ThreeAgree(const Arr<MqlRates> &, const int, const double); int Breakout(const Arr<MqlRates> &, const double); int Agree(const double, const double, const double, const double); double RawK(const Arr<MqlRates> &, const int);
