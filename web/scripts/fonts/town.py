"""Makes the two pixel faces.

    python town.py DotGothic16-Regular.ttf

Town 16 is sampled dot by dot from DotGothic16 (OFL) and made one dot heavier.
Town 8 is Nokori's own, drawn in town8.json. Needs fontTools and brotli.
"""
import json, os, sys
from fontTools.ttLib import TTFont
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.recordingPen import DecomposingRecordingPen

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(os.path.dirname(HERE)), "public", "fonts", "")
f=TTFont(sys.argv[1]); gs=f.getGlyphSet(); cm=f.getBestCmap(); P=61.62
def polys(g):
    p=DecomposingRecordingPen(gs); gs[g].draw(p); out=[];cur=[]
    for op,a in p.value:
        if op=="moveTo": cur=[a[0]]
        elif op in("lineTo",): cur.append(a[0])
        elif op=="qCurveTo": cur.append(a[-1])
        elif op in("closePath","endPath"): out.append(cur)
    return out
def inside(ps,x,y):
    w=0
    for p in ps:
        for i in range(len(p)):
            (x0,y0),(x1,y1)=p[i],p[(i+1)%len(p)]
            if (y0<=y)!=(y1<=y):
                xi=x0+(y-y0)*(x1-x0)/(y1-y0)
                if xi>x: w+=1 if y1>y0 else -1
    return w!=0
def bits(ch):
    g=cm[ord(ch)]; ps=polys(g); adv=round(f["hmtx"][g][0]/62.5)
    s=set()
    for r in range(-3,14):
        for c in range(-1,adv+1):
            if inside(ps,28+P*(c+.5)+3,-28+P*(r+.5)): s.add((c,r))
    return s,adv
def build(name,glyphs,em,asc,desc,out):
    fb=FontBuilder(em*64,isTTF=True); order=[".notdef"]; cmap={}; gl={}; hm={}
    pen=TTGlyphPen(None); gl[".notdef"]=pen.glyph(); hm[".notdef"]=(em*32,0)
    for ch,(s,adv) in glyphs.items():
        n="u%04X"%ord(ch); order.append(n); cmap[ord(ch)]=n; pen=TTGlyphPen(None)
        rows={}
        for c,r in s: rows.setdefault(r,[]).append(c)
        for r,cs in rows.items():
            cs.sort(); a=b=cs[0]; runs=[]
            for c in cs[1:]+[None]:
                if c==b+1 if c is not None else False: b=c; continue
                runs.append((a,b)); a=b=c
            for a,b in runs:
                x0,x1,y0,y1=a*64,(b+1)*64,r*64,(r+1)*64
                pen.moveTo((x0,y0));pen.lineTo((x0,y1));pen.lineTo((x1,y1));pen.lineTo((x1,y0));pen.closePath()
        gl[n]=pen.glyph(); hm[n]=(adv*64,min([c for c,_ in s],default=0)*64)
    fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap); fb.setupGlyf(gl); fb.setupHorizontalMetrics(hm)
    fb.setupHorizontalHeader(ascent=asc*64,descent=-desc*64); fb.setupOS2(sTypoAscender=asc*64,sTypoDescender=-desc*64,sTypoLineGap=0,usWinAscent=asc*64,usWinDescent=desc*64)
    fb.setupNameTable({"familyName":name,"styleName":"Regular","licenseDescription":"SIL Open Font License 1.1"}); fb.setupPost()
    fb.font.flavor="woff2"; fb.save(out)
    print(out,round(os.path.getsize(out)/1024,1),"KB",len(glyphs),"glyphs")
latin="".join(chr(c) for c in range(0x20,0x7f))+"–’×·"+"".join(chr(c) for c in range(0xC0,0x180))
G={}
for ch in latin:
    if ord(ch) not in cm: continue
    s,adv=bits(ch); adv=max(adv,4)
    if ch==" ": G[ch]=(s,6); continue
    if not s: continue
    m=min(c for c,_ in s); s={(c-m,r) for c,r in s}; b=s|{(c+1,r) for c,r in s}
    G[ch]=(b,max(c for c,_ in b)+2)
build("Town 16",G,16,14,3,OUT+"town16.woff2")
s5=json.load(open(os.path.join(HERE,"town8.json"),encoding="utf8"))
T={}
for ch,rows in s5.items():
    rows=rows.split("/"); s={(c,6-i) for i,row in enumerate(rows) for c,v in enumerate(row) if v=="#"}
    T[ch]=(s,max(len(r) for r in rows)+1)
build("Town 8",T,10,8,2,OUT+"town8.woff2")
