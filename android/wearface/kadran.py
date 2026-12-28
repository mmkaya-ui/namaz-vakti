# Kadranın XML'ini üretir: altı görünüm, beş renk, dört element yeri.
import sys
NOW='([HOUR_0_23] * 60 + [MINUTE])'
MAX='[COMPLICATION.RANGED_VALUE_MAX]'; MIN='[COMPLICATION.RANGED_VALUE_MIN]'
LEFT=f'(({MAX} - {NOW} + 2880) % 1440)'
FRAC=f'clamp(1 - {LEFT} / ({MAX} - {MIN}), 0, 1)'
# Saat, elementin anlattığı aralığın dışındaysa (düzenleme ekranındaki örnek saat, vakit girdikten sonraki ilk an) kalan süre yazılmaz.
LIVE=f'{LEFT} <= {MAX} - {MIN}'
H=f'round(floor({LEFT} / 60))'; M=f'round({LEFT} - 60 * floor({LEFT} / 60))'
ACC='[CONFIGURATION.accent.0]'
CLOCK=['%s:%s','[HOUR_0_23_Z]','[MINUTE_Z]']
SOFT='#B4C0BA'; W='#FFFFFF'
def esc(s): return s.replace('&','&amp;').replace('<','&lt;').replace('>','&gt;').replace('"','&quot;')
def amb(v): return f'<Variant mode="AMBIENT" target="alpha" value="{v}" />'
def text(t,y,size,color,weight='SEMI_BOLD',x=0,w=384,dim=190,extra=''):
    fmt,*p=t if isinstance(t,list) else ['%s',t]
    h=round(size*1.3); top=round(y-size*0.36-h/2)
    ps=''.join(f'<Parameter expression="{esc(e)}" />' for e in p)
    return f'''<PartText x="{x}" y="{top}" width="{w}" height="{h}" alpha="255">{amb(dim)}{extra}
  <Text align="CENTER" ellipsis="TRUE" maxLines="1"><Font family="SYNC_TO_DEVICE" size="{size}" weight="{weight}" color="{color}"><Template>{fmt}{ps}</Template></Font></Text>
</PartText>'''
def full(name,inner,a=255,ambient=None,extra='',tint=None):
    v=amb(ambient) if ambient is not None else ''
    return f'<PartDraw x="0" y="0" width="384" height="384" name="{name}" alpha="{a}"{extra}>{v}{inner}</PartDraw>'
def arc(color,th,start='0',end='360',cap='BUTT',tr=''):
    return f'<Arc centerX="192" centerY="192" width="348" height="348" startAngle="{start}" endAngle="{end}" direction="CLOCKWISE">{tr}<Stroke color="{color}" thickness="{th}" cap="{cap}" /></Arc>'
def tr(target,value): return f'<Transform target="{target}" value="{esc(value)}" />'
def cond(cases,default=''):
    e=''.join(f'<Expression name="e{i}"><![CDATA[{c}]]></Expression>' for i,(c,_) in enumerate(cases))
    b=''.join(f'<Compare expression="e{i}">{x}</Compare>' for i,(_,x) in enumerate(cases))
    return f'<Condition><Expressions>{e}</Expressions>{b}{"<Default>"+default+"</Default>" if default else ""}</Condition>'
def group(name,inner): return f'<Group x="0" y="0" width="384" height="384" name="{name}">{inner}</Group>'
def left_text(y,size,color,weight='NORMAL',suffix=''):
    return cond([(f'{LIVE} && {LEFT} >= 60',text([f'sure_saat{suffix}',H,M],y,size,color,weight)),(LIVE,text([f'sure_dakika{suffix}',M],y,size,color,weight))])
def looks(d): return '<ListConfiguration id="look">'+''.join(f'<ListOption id="{i}">{group("g"+str(i),x)}</ListOption>' for i,x in d.items() if x)+'</ListConfiguration>'

# Yazı iki parçadır: ilk beş harf vaktin saati, gerisi "İkindiye kalan" (telefondaki dilde).
T='subText([COMPLICATION.TEXT], 0, 5)'; U='subText([COMPLICATION.TEXT], 5, textLength([COMPLICATION.TEXT]))'; N='[COMPLICATION.TITLE]'
# --- saat (element gelmese de görünür)
def hand(name,length,width,color,angle):
    y=192-length
    return (f'<PartDraw x="0" y="0" width="384" height="384" pivotX="0.5" pivotY="0.5" angle="0" name="{name}">{tr("angle",angle)}'
      f'<RoundRectangle x="{192-width/2-3}" y="{y-3}" width="{width+6}" height="{length+width/2+6}" cornerRadiusX="{width/2+3}" cornerRadiusY="{width/2+3}"><Fill color="#000000" /></RoundRectangle>'
      f'<RoundRectangle x="{192-width/2}" y="{y}" width="{width}" height="{length+width/2}" cornerRadiusX="{width/2}" cornerRadiusY="{width/2}"><Fill color="{color}" /></RoundRectangle></PartDraw>')
import math
def ticks():
    o=''
    for i in range(12):
        if i in (3,9): continue  # orada yuvarlak elementler var
        a=math.radians(i*30-90); r=142 if i%3 else 128
        o+=f'<Line startX="{192+152*math.cos(a):.1f}" startY="{192+152*math.sin(a):.1f}" endX="{192+r*math.cos(a):.1f}" endY="{192+r*math.sin(a):.1f}"><Stroke color="{"#6E7A74" if i%3 else W}" thickness="{4 if i%3 else 7}" cap="ROUND" /></Line>'
    return o
marker=(f'<PartDraw x="0" y="0" width="384" height="384" pivotX="0.5" pivotY="0.5" angle="0" name="simdi">{tr("angle",f"180 + {NOW} / 4")}'
  '<Ellipse x="177" y="3" width="30" height="30"><Fill color="#000000" /></Ellipse><Ellipse x="182" y="8" width="20" height="20"><Fill color="#FFFFFF" /></Ellipse></PartDraw>')
clocks=looks({0:text(CLOCK,208,98,W), 1:text(CLOCK,92,44,W,'MEDIUM')+full('iz',arc('#26332D',18),255,0), 2:text(CLOCK,98,82,W), 3:full('cizgi',ticks(),255,150)+full('iz2',arc('#26332D',16),255,0),
  4:text(CLOCK,106,78,W), 5:text(CLOCK,80,42,SOFT,'MEDIUM')})
hands=looks({0:marker,3:hand('saat',84,15,W,'[HOUR_0_11_MINUTE] * 30')+hand('dakika',132,9,W,'[MINUTE] * 6')
  +full('gobek',f'<Ellipse x="181" y="181" width="22" height="22"><Fill color="{ACC}" /></Ellipse><Ellipse x="188" y="188" width="8" height="8"><Fill color="#000000" /></Ellipse>',255,150)})
# --- vakit bilgisi, görünüme göre
kalan='[COMPLICATION.RANGED_VALUE_MAX]'
s={}
s[0]=text(['%s %s',N,T],256,34,ACC)+left_text(294,27,SOFT)
s[1]=(full('dolu',arc(ACC,18,cap='ROUND',tr=tr('endAngle',f'360 * {FRAC}')),255,0)+full('dolu2',arc('#AEB8B3',3,tr=tr('endAngle',f'360 * {FRAC}')),0,255)
  +cond([(LIVE,group('v1a',text(U,134,28,SOFT,'NORMAL',w=260,x=62)+text(['%s:%s',H,f'numberFormat("00", {M})'],242,114,W,'BOLD')+text(T,302,42,ACC)))],
    group('v1b',text(N,134,28,SOFT,'NORMAL',w=260,x=62)+text(T,242,114,ACC,'BOLD'))))
s[2]='<PartImage x="0" y="0" width="384" height="384" tintColor="'+ACC+'" alpha="255">'+amb(150)+'<Image resource="[COMPLICATION.MONOCHROMATIC_IMAGE]" /></PartImage>'
HA='([HOUR_0_11_MINUTE] * 30)'
def far(color,th): return arc(color,th,cap='ROUND',tr=tr('startAngle',HA)+tr('endAngle',f'{HA} + {LEFT} / 2'))
s[3]=cond([(LIVE,group('v3a',full('yol',far(ACC,16),255,0)+full('yol2',far('#AEB8B3',4),0,255)))])+text(N,262,27,SOFT,'NORMAL')+text(T,302,38,ACC)
s[4]=text(['%s %s',N,T],306,36,W)+left_text(342,27,SOFT)
s[5]=text(N,142,52,W,w=330,x=27)+text(T,258,132,ACC,'BOLD')+left_text(306,30,W,'MEDIUM','_kaldi')
FACE='app.namazvezikir.android/app.namazvezikir.android.watch.'
def slot(i,name,x,y,w,h,types,policy,inner,bound,custom):
    return (f'<ComplicationSlot x="{x}" y="{y}" width="{w}" height="{h}" slotId="{i}" name="{name}" displayName="yer_{name}" supportedTypes="{types}" isCustomizable="{custom}">'
            f'{policy}{bound}{inner}</ComplicationSlot>')
def own(cls,typ,fallback='EMPTY'): 
    return f'<DefaultProviderPolicy primaryProvider="{FACE}{cls}" primaryProviderType="{typ}" defaultSystemProvider="{fallback}" defaultSystemProviderType="{"SHORT_TEXT" if fallback!="EMPTY" else "EMPTY"}" />'
def only(looks,inner,w=384,h=384,n='o'):
    # Eski sistemler complicationSlotIds'i dinlemez; görünmemesi gereken element burada da gizlenir.
    return cond([(' || '.join(f'[CONFIGURATION.look] == {l}' for l in looks),f'<Group x="0" y="0" width="{w}" height="{h}" name="{n}">{inner}</Group>')])
img=lambda res,extra='': f'<PartImage x="0" y="0" width="384" height="384"{extra}><Image resource="{res}" /></PartImage>'
bb=lambda x,y,w,h: f'<BoundingBox x="{x}" y="{y}" width="{w}" height="{h}" />'
# Wear OS 6.1 elementi bu kutunun dışında çizmez; kutu çizimin tamamını kaplamazsa görünüm siyah kalır.
ALL=bb(0,0,384,384)
ring=('<PartImage x="0" y="0" width="384" height="384" alpha="255">'+amb(0)+'<Image resource="[COMPLICATION.SMALL_IMAGE]" /></PartImage>'
      '<PartImage x="0" y="0" width="384" height="384" alpha="0">'+amb(255)+'<Image resource="[COMPLICATION.SMALL_IMAGE_AMBIENT]" /></PartImage>')
fixed=[
 slot(1,'halka',0,0,384,384,'SMALL_IMAGE EMPTY',own('FaceElement','SMALL_IMAGE'),f'<Complication type="SMALL_IMAGE">{only([0],ring,n="k1")}</Complication>',ALL,'FALSE'),
 slot(3,'ufuk',0,0,384,384,'MONOCHROMATIC_IMAGE EMPTY',own('FaceElement','MONOCHROMATIC_IMAGE'),'<Complication type="MONOCHROMATIC_IMAGE">'+only([4],f'<PartImage x="0" y="0" width="384" height="384" tintColor="{ACC}">{amb(150)}<Image resource="[COMPLICATION.MONOCHROMATIC_IMAGE]" /></PartImage>',n='k3')+'</Complication>',ALL,'FALSE'),
 slot(0,'vakit',0,0,384,384,'RANGED_VALUE EMPTY',own('FaceElement','RANGED_VALUE'),'<Complication type="RANGED_VALUE">'+cond([(f'[CONFIGURATION.look] == {i}',group(f'v{i}',x)) for i,x in s.items()])+'</Complication>',ALL,'FALSE'),
 slot(2,'tablo',0,0,384,384,'PHOTO_IMAGE EMPTY',own('FaceElement','PHOTO_IMAGE'),'<Complication type="PHOTO_IMAGE">'+only([2],f'<PartImage x="0" y="0" width="384" height="384">{amb(170)}<Image resource="[COMPLICATION.PHOTO_IMAGE]" /></PartImage>',n='k2')+'</Complication>',ALL,'FALSE'),
]
# --- kullanıcının seçtiği elementler
T='[COMPLICATION.TEXT]'
def line(i,name,x,y,w,policy,looks,size=25):
    f=lambda t: f'<PartText x="0" y="0" width="{w}" height="36">{amb(170)}<Text align="CENTER" ellipsis="TRUE" maxLines="1"><Font family="SYNC_TO_DEVICE" size="{size}" weight="MEDIUM" color="{SOFT}"><Template>{t}</Template></Font></Text></PartText>'
    P=lambda e:f'<Parameter expression="{e}" />'
    st=cond([('[COMPLICATION.TITLE] != null',f('%s %s'+P(T)+P(N)))],f('%s'+P(T)))
    return slot(i,name,x,y,w,36,'SHORT_TEXT LONG_TEXT EMPTY',policy,f'<Complication type="SHORT_TEXT">{only(looks,st,w,36,"c"+str(i))}</Complication><Complication type="LONG_TEXT">{only(looks,f("%s"+P(T)),w,36,"d"+str(i))}</Complication>',bb(0,0,w,36),'TRUE')
def roundslot(i,name,x,y,policy):
    d=88
    def t(e,y0,size,c,w): return f'<PartText x="8" y="{y0}" width="{d-16}" height="{round(size*1.3)}">{amb(180)}<Text align="CENTER" ellipsis="TRUE" maxLines="1"><Font family="SYNC_TO_DEVICE" size="{size}" weight="{w}" color="{c}"><Template>%s<Parameter expression="{e}" /></Template></Font></Text></PartText>'
    def fit(y0,size):
        g=lambda k,z: f'<Group x="0" y="0" width="{d}" height="{d}" name="y{i}{k}">{t(T,y0+(size-z)//2,z,W,"SEMI_BOLD")}</Group>'
        return cond([(f'textLength({T}) > 5',g('c',min(size,19))),(f'textLength({T}) > 4',g('b',min(size,24)))],g('a',size))
    def circ(c,th,tt='',a=255,am=None): return f'<PartDraw x="0" y="0" width="{d}" height="{d}" alpha="{a}">{amb(am) if am is not None else ""}<Arc centerX="44" centerY="44" width="80" height="80" startAngle="0" endAngle="360" direction="CLOCKWISE">{tt}<Stroke color="{c}" thickness="{th}" cap="ROUND" /></Arc></PartDraw>'
    im=lambda y0,s: f'<PartImage x="{44-s//2}" y="{y0}" width="{s}" height="{s}" tintColor="{ACC}">{amb(180)}<Image resource="[COMPLICATION.MONOCHROMATIC_IMAGE]" /></PartImage>'
    two=lambda: cond([('[COMPLICATION.MONOCHROMATIC_IMAGE] != null',f'<Group x="0" y="0" width="{d}" height="{d}" name="r{i}a">{im(14,26)}{fit(40,25)}</Group>'),
        ('[COMPLICATION.TITLE] != null',f'<Group x="0" y="0" width="{d}" height="{d}" name="r{i}b">{fit(16,29)}{t(N,49,17,ACC,"MEDIUM")}</Group>')],fit(26,28))
    fr='([COMPLICATION.RANGED_VALUE_VALUE] - [COMPLICATION.RANGED_VALUE_MIN]) / ([COMPLICATION.RANGED_VALUE_MAX] - [COMPLICATION.RANGED_VALUE_MIN])'
    inner=(f'<Complication type="SHORT_TEXT">{only([3],circ("#26332D",3)+two(),d,d,"s"+str(i))}</Complication>'
      f'<Complication type="RANGED_VALUE">{only([3],circ("#26332D",7,am=0)+circ(ACC,7,tr("endAngle","360 * "+fr),am=150)+two(),d,d,"t"+str(i))}</Complication>'
      f'<Complication type="MONOCHROMATIC_IMAGE">{only([3],circ("#26332D",3)+im(24,40),d,d,"u"+str(i))}</Complication>')
    return slot(i,name,x,y,d,d,'SHORT_TEXT RANGED_VALUE MONOCHROMATIC_IMAGE EMPTY',policy,inner,f'<BoundingOval x="0" y="0" width="{d}" height="{d}" />','TRUE')
sysp=lambda p,t='SHORT_TEXT': f'<DefaultProviderPolicy defaultSystemProvider="{p}" defaultSystemProviderType="{t}" />'
user=[line(4,'ust',92,88,200,own('HijriElement','SHORT_TEXT','DAY_AND_DATE'),[0,3]),line(5,'alt',114,304,156,'<DefaultProviderPolicy defaultSystemProvider="EMPTY" defaultSystemProviderType="EMPTY" />',[0,1,5],22),
      roundslot(6,'sol',56,148,sysp('STEP_COUNT')),roundslot(7,'sag',240,148,own('QiblaElement','SHORT_TEXT','WATCH_BATTERY'))]
SLOTS={0:'0 1 4 5',1:'0 5',2:'0 2',3:'0 4 6 7',4:'0 3',5:'0 5'}
colors=['#34D399','#FCD34D','#7DD3FC','#FDA48F','#FFFFFF']
names=['halka','sayac','tablo','ibre','ufuk','buyuk']; cn=['yesil','altin','mavi','mercan','beyaz']
xml=f'''<?xml version="1.0" encoding="utf-8"?>
<!-- Namaz ve Zikir kadranı. Kadran kod çalıştırmaz: saati kendisi yazar, vakitleri saat uygulamasının FaceElement servisinden alır. -->
<WatchFace width="384" height="384">
<Metadata key="CLOCK_TYPE" value="DIGITAL" />
<Metadata key="PREVIEW_TIME" value="14:06:00" />
<UserConfigurations>
<ListConfiguration id="look" displayName="ayar_gorunum" defaultValue="'''+(sys.argv[2] if len(sys.argv)>2 else "0")+'''">
'''+''.join(f'<ListOption id="{i}" displayName="gorunum_{n}" icon="kadran_{n}" complicationSlotIds="{SLOTS[i]}" />\n' for i,n in enumerate(names))+'''</ListConfiguration>
<ColorConfiguration id="accent" displayName="ayar_renk" defaultValue="'''+(sys.argv[3] if len(sys.argv)>3 else "0")+'''">
'''+''.join(f'<ColorOption id="{i}" displayName="renk_{n}" colors="{colors[i]}" />\n' for i,n in enumerate(cn))+f'''</ColorConfiguration>
</UserConfigurations>
<Scene backgroundColor="#FF000000">
{clocks}
{chr(10).join(fixed)}
{chr(10).join(user)}
{hands}
</Scene>
</WatchFace>
'''
from xml.dom import minidom
minidom.parseString(xml.encode('utf8'))
import re
xml=re.sub(r'>\s*<','>\n<',xml)
# okunur girinti
out=[];d=0
for l in xml.split('\n'):
    if l.startswith('</'): d-=1
    out.append('  '*d+l)
    if l.startswith('<') and not l.startswith(('</','<?','<!')) and not l.endswith('/>') and '</' not in l: d+=1
open(sys.argv[1],'w',encoding='utf8',newline='\n').write('\n'.join(out))
print(len(xml))
