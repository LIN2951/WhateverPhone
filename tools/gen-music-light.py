"""由 css/music.css 自动生成音乐浅色主题 css/music-light.css。
规则：低饱和度的中性色做明暗反转（黑底→白底、白字→黑字），彩色强调色保留；阴影只减淡不反转。
修改 music.css 后重新运行：python3 tools/gen-music-light.py"""
import re, colorsys, tinycss2, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
src = (root/'css/music.css').read_text()
COLOR_PROPS = {'color','background','background-color','background-image','border','border-color','border-top','border-bottom',
 'border-left','border-right','border-top-color','border-bottom-color','outline','outline-color','fill','stroke','caret-color',
 'box-shadow','text-shadow','filter','-webkit-text-fill-color','text-decoration-color','column-rule'}
SHADOW = {'box-shadow','text-shadow','filter'}
NAMED = {'white':(255,255,255,1),'black':(0,0,0,1),'#fff':(255,255,255,1),'#000':(0,0,0,1)}
def parse_hex(h):
    h=h[1:]
    if len(h) in (3,4): h=''.join(c*2 for c in h)
    r,g,b=int(h[0:2],16),int(h[2:4],16),int(h[4:6],16)
    a=int(h[6:8],16)/255 if len(h)==8 else 1
    return r,g,b,a
def fmt(r,g,b,a):
    r,g,b=[max(0,min(255,round(x))) for x in (r,g,b)]
    return f'#{r:02x}{g:02x}{b:02x}' if a>=0.999 else f'rgba({r}, {g}, {b}, {round(a,3)})'
def tx(rgba, shadow):
    r,g,b,a=rgba
    h,l,s=colorsys.rgb_to_hls(r/255,g/255,b/255)
    if shadow:
        if l<0.3: return fmt(r,g,b,a*0.45)
        return fmt(r,g,b,a)
    if s>0.22 and 0.15<l<0.92: return fmt(r,g,b,a)  # 彩色强调色保持
    nl=1-l
    # 深色半透明面板 → 浅色时提高一点不透明度，保证可读
    if l<0.25 and a<1: a=min(0.92,a*1.35+0.08)
    if l>0.85 and a<0.5: a=min(0.5,a*1.15)
    nr,ng,nb=colorsys.hls_to_rgb(h,nl,s)
    return fmt(nr*255,ng*255,nb*255,a)
COLOR_RE=re.compile(r'#[0-9a-fA-F]{3,8}\b|rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(?:,\s*[\d.%]+\s*)?\)|\b(?:white|black)\b')
def tx_value(v, shadow):
    def rep(m):
        t=m.group(0)
        if t.startswith('#'):
            if len(t)-1 not in (3,4,6,8): return t
            c=parse_hex(t)
        elif t.startswith('rgb'):
            n=[x.strip() for x in t[t.index('(')+1:-1].split(',')]
            a=float(n[3].rstrip('%'))/(100 if n[3].endswith('%') else 1) if len(n)>3 else 1
            c=(float(n[0]),float(n[1]),float(n[2]),a)
        else: c=NAMED[t.lower()]
        return tx(c, shadow)
    return COLOR_RE.sub(rep, v)
def prefix(sel):
    out=[]
    for part in sel.split(','):
        p=part.strip()
        if not p: continue
        if p in (':root','html'): out.append('html.wmc-light')
        elif p.startswith('html'): out.append('html.wmc-light'+p[4:])
        elif p.startswith('body'): out.append('html.wmc-light '+p)
        else: out.append('html.wmc-light '+p)
    return ', '.join(out)
def rules(nodes):
    res=[]
    for n in nodes:
        if n.type=='qualified-rule':
            sel=tinycss2.serialize(n.prelude).strip()
            decls=tinycss2.parse_declaration_list(n.content, skip_whitespace=True, skip_comments=True)
            body=[]
            for d in decls:
                if d.type!='declaration': continue
                name=d.lower_name; val=tinycss2.serialize(d.value).strip()
                if name.startswith('--') or name in COLOR_PROPS:
                    if 'url(' in val and name.startswith('background'): continue
                    nv=tx_value(val, name in SHADOW)
                    if nv!=val: body.append(f'  {name}: {nv}{" !important" if d.important else ""};')
            if body: res.append(prefix(sel)+' {\n'+'\n'.join(body)+'\n}')
        elif n.type=='at-rule' and n.lower_at_keyword in ('media','supports') and n.content:
            inner=rules(tinycss2.parse_rule_list(n.content, skip_whitespace=True, skip_comments=True))
            if inner: res.append('@'+n.lower_at_keyword+' '+tinycss2.serialize(n.prelude).strip()+' {\n'+'\n'.join(inner)+'\n}')
    return res
out=rules(tinycss2.parse_stylesheet(src, skip_whitespace=True, skip_comments=True))
extra='''
/* 浅色主题：整体底色与背景图 */
html.wmc-light, html.wmc-light body { background: #f4f4f6 !important; color: #1d1e22; }
html.wmc-light body { background-image: none !important; }
html.wmc-light body::before { background: rgba(244, 244, 246, 0.6) !important; }
html.wmc-light img { filter: none; }
'''
(root/'css/music-light.css').write_text('/* 自动生成：python3 tools/gen-music-light.py —— 请勿手改，手动微调写在文件末尾的 extra 里 */\n'+'\n'.join(out)+'\n'+extra+'\n/* @@MANUAL@@ */\n')
print(len(out),'rules')
