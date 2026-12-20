import sys, re, copy, xml.etree.ElementTree as ET
src, dst = sys.argv[1], sys.argv[2]
NS = 'http://www.w3.org/2000/svg'; XL = 'http://www.w3.org/1999/xlink'
ET.register_namespace('', NS); ET.register_namespace('xlink', XL)
HREF = f'{{{XL}}}href'
tree = ET.parse(src); root = tree.getroot()
defs = root.find(f'{{{NS}}}defs')
drop = re.compile(r'^(club|diamond|heart|spade)_[2-5]$|^joker|^back')
for g in list(defs):
    if drop.match(g.get('id', '')): defs.remove(g)
SUITS = ('#club', '#diamond', '#heart', '#spade')
CARD_W = 169.075
NUM_W = {'#n_10': 19.15}
for g in defs:
    gid = g.get('id', '')
    m = re.match(r'^(club|diamond|heart|spade)_(\w+)$', gid)
    if not m: continue
    rank = m.group(2)
    uses = [u for u in g if u.tag == f'{{{NS}}}use']
    if rank in ('jack', 'queen', 'king', '1'):
        # keep the corner letters; they are renamed to Swiss/German indices below (B/D/K/A)
        continue
    nums = [u for u in uses if u.get(HREF, '').startswith('#n_')]
    small = [u for u in uses if u.get(HREF) in SUITS and ('2.4' not in (u.get('transform') or ''))]
    tl_num = next(u for u in nums if not u.get('transform'))
    br_num = next(u for u in nums if u.get('transform'))
    tl_suit = next(u for u in small if u.get('transform'))
    br_suit = next(u for u in small if not u.get('transform'))
    w = NUM_W.get(tl_num.get(HREF), 16.75)
    base = next(u for u in uses if u.get(HREF) == '#base')
    bx = float(base.get('x')); cx = bx + 166.57 / 2
    def mat_a(u): return float(re.search(r'matrix\(-1,0,0,-1,([-\d.]+)', u.get('transform')).group(1))
    def clone(u, x): c = copy.deepcopy(u); c.set('x', f"{x:.3f}"); g.append(c)
    # top-right number: right edge mirrors the top-left left edge
    tlx = float(tl_num.get('x')); clone(tl_num, bx + 166.57 - (tlx - bx) - w)
    # bottom-left number (rotated: rendered = a - x .. a - x - w)
    a = mat_a(br_num); brx = float(br_num.get('x'))
    rendered_right = a - brx; target_right = bx + (tlx - bx) + w  # mirror of right edge
    clone(br_num, a - target_right) if False else None
    # rotated element spans [a - x - w, a - x]; we want left edge = bx + (tlx-bx)
    clone(br_num, a - (bx + (tlx - bx)) - w)
    # small suits (centered symbols)
    a = mat_a(tl_suit); r = a - float(tl_suit.get('x')); clone(tl_suit, a - (2 * cx - r))
    r = float(br_suit.get('x')); clone(br_suit, 2 * cx - r)
# Swiss indices: Jack = B (Bube/Buur), Queen = D (Dame), King = K, Ace = A
for gid, letter in (('jack', 'B'), ('queen', 'D')):
    g = next(x for x in defs if x.get('id') == gid)
    for t in g.iter(f'{{{NS}}}text'): t.text = letter
for t in root.iter(f'{{{NS}}}text'):
    t.set('font-family', 'DejaVu Serif, Georgia, Times New Roman, serif')
for el in list(root):
    if el is not defs: root.remove(el)
for a in ('width', 'height', 'viewBox'): root.attrib.pop(a, None)
xml = ET.tostring(root, encoding='unicode').replace('xlink:href="#', 'href="#')
xml = re.sub(r'id="([^"]+)"', r'id="fr-\1"', xml)
xml = re.sub(r'href="#([^"]+)"', r'href="#fr-\1"', xml)
xml = re.sub(r'url\(#([^)]+)\)', r'url(#fr-\1)', xml)
xml = re.sub(r'\s+', ' ', xml)
open(dst, 'w').write(xml); print(len(xml))
