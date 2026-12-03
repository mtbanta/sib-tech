import sys
d=sys.argv[1]
s=open('PROJECT_STATE.md',encoding='utf-8').read(); L=s.split('\n')
a0=next(i for i,l in enumerate(L) if l.startswith('**Update, 2026-12-02 (6:25 PM CT'))
a1=next(i for i,l in enumerate(L) if l.startswith('Earlier entry, superseded by the paragraph above: **NOT STARTED.**'))
assert L[a1+1]=='' and L[a1+2]=='## Completed'
moved=L[a0:a1+1]
pointer=['Older "Current Stage" entries (2026-12-02, 6:25 PM, back to the start, 2026-10-07) are in `PROJECT_STATE-archive-1.md`, word for word. Open items found in them are carried word for word into "Open Issues".','']
carried=open(d+'/carried-ps.txt',encoding='utf-8').read().split('\n')
if carried[-1]=='': carried=carried[:-1]
oi=L.index('## Open Issues')
new=L[:a0]+pointer+L[a1+1:oi+2]+carried+L[oi+2:]
open(d+'/PROJECT_STATE.proposed.md','w',encoding='utf-8').write('\n'.join(new))
head=['# PROJECT_STATE archive 1 (moved out of PROJECT_STATE.md on 2026-12-03, by Michael\'s documents job of 2026-12-03)','',
'Word for word from PROJECT_STATE.md, "Current Stage". These entries are history: each was superseded by a later one. Michael\'s decisions in them still stand unless a later entry, the C2 log or CLAUDE.md changes them; open items found here are carried into PROJECT_STATE.md\'s "Open Issues".','',
'## Index','']
def label(k):
    l=moved[k]
    if '**' in l and l.split('**')[1].strip(): return '- '+l.split('**')[1][:120]
    nxt=next((m for m in moved[k+1:] if m.strip()),'')
    if '**' in nxt and nxt.split('**')[1].strip(): return '- '+nxt.split('**')[1][:120]
    return '- '+(nxt or l)[:120]
import re
def caps_heading(k):
    # A bare all-capitals bold entry heading (the v33 entry of 2026-11-19), not one that is the title of an "Earlier entry" line just above it.
    l=moved[k]
    if not (l.startswith('**') and '**' in l[2:]): return False
    if re.search(r'[a-z]', re.sub(r'`[^`]*`','',l.split('**')[1])): return False
    prev=next((m for m in reversed(moved[:k]) if m.strip()),'')
    return not (prev.startswith('Earlier entry') and not prev.split('**')[1:2] or prev.rstrip().endswith(':'))
idx=[label(k) for k,l in enumerate(moved) if l.startswith('**Update') or l.startswith('Earlier entry') or caps_heading(k)]
body=['','## Current Stage entries, 2026-12-02 (6:25 PM) back to 2026-10-07','']
arch='\n'.join(head+idx+body)+'\n'+'\n'.join(moved)+'\n'
open(d+'/PROJECT_STATE-archive-1.proposed.md','w',encoding='utf-8').write(arch)
# proof
N=new; A=arch.split('\n')
b0=A.index('## Current Stage entries, 2026-12-02 (6:25 PM) back to 2026-10-07')+2
moved_back=A[b0:b0+len(moved)]
p0=N.index(pointer[0]); N2=N[:p0]+moved_back+N[p0+len(pointer):]
c0=N2.index(carried[0]); N3=N2[:c0]+N2[c0+len(carried):]
print('byte-for-byte rebuild:', '\n'.join(N3)==s)
print('lines now', len(L), 'proposed', len(new), 'archive body lines', len(moved))
