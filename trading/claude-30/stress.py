"""Tries to break the contest winner: higher fees, nearby settings, single years, fresh markets."""
import copy,json,time
import bot,research as R
D=86400;bot.use_chart(1440)
now=time.time();base=json.loads((bot.HERE/'rules.json').read_text());base.update(account=10000,min_order=1);base['risk'].update(risk_pct=1,max_drawdown_pct=1000)
split=1653955200
def go(data,rule,cost,a,z,ro=None):
    c=copy.deepcopy(base);c['markets']={s:dict(name=s,cost_pct=cost(s)) for s in data};c['risk'].update(ro or {})
    e=bot.Engine(c);e.replay(data,{s:bot.signals(rule,b) for s,b in data.items()},a,z);e.finish(z);return R.score(e,c)
def show(l,x):print(f"{l:<34} n={x['trades']:<4} win={x['win']:.0f}% R={x['avg_r']:+.3f} t={x['t']:+.2f} ret={x['ret']:+.1f}% dd={x['dd']:.1f}",flush=True)
data={s:bot.fetch(s,now) for s in base['markets']}
c=lambda s:base['markets'][s]['cost_pct'];rule=dict(R.KINDS['Breakout 20, buy only'],minutes=1440)
P=(('older',1437350400,split),('newer',split,now))
for p,a,z in P:
    show(p+' base',go(data,rule,c,a,z));show(p+' fees x2',go(data,rule,lambda s:2*c(s),a,z));show(p+' fees x4',go(data,rule,lambda s:4*c(s),a,z))
    for n in(10,15,25,30,40):show(f'{p} window {n}',go(data,dict(rule,n=n),c,a,z))
    for t in(2,4):show(f'{p} trail {t}',go(data,dict(rule,trail=t),c,a,z))
for y in range(2016,2027):
    a=int(time.mktime((y,1,1,0,0,0,0,0,0)));show(f'year {y}',go(data,rule,c,a,min(now,a+365*D)))
other={}
for s in('SPY','EEM','EWJ','TLT','SI=F','CL=F','HG=F','ZC=F','EURUSD=X','JPY=X','LTC-USD','XRP-USD','ADA-USD','BCH-USD','EOS-USD','DASH-USD'):
    try:other[s]=bot.fetch(s,now)
    except Exception as e:print(s,'failed',e)
crypto={s:b for s,b in other.items() if s.endswith('-USD')};trad={s:b for s,b in other.items() if s not in crypto}
for l,g,k in(('fresh coins',crypto,.15),('fresh other markets',trad,.03)):
    for p,a,z in P:show(l+' '+p,go(g,rule,lambda s:k,a,z))
