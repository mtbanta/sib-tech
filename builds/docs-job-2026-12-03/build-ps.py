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
'## Index (one line per paragraph of the moved block)','']
def label(k):
    # One index line per paragraph of the moved block (a paragraph starts at a non-blank line after a blank one), so no entry can be
    # missed whatever its shape (group 2, rounds 3 and 4). An "Earlier entry" stub takes its title from the next line.
    l=moved[k]
    if '**' in l and l.split('**')[1].strip(): return '- '+l.split('**')[1][:120]
    nxt=next((m for m in moved[k+1:] if m.strip()),'')
    if l.rstrip().endswith(':') and '**' in nxt and nxt.split('**')[1].strip(): return '- '+nxt.split('**')[1][:120]
    return '- '+l[:120]
def stub_title(k):
    prev=next((m for m in reversed(moved[:k]) if m.strip()),'')
    return prev.startswith('Earlier entry') and prev.rstrip().endswith(':') and moved[k-1].strip()!=''
idx=[label(k) for k,l in enumerate(moved) if l.strip() and (k==0 or moved[k-1]=='') and not stub_title(k)]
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
