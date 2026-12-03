import sys
out=sys.argv[1]
s=open('CLAUDE.md',encoding='utf-8').read()
assert s.endswith('\n')
lines=s[:-1].split('\n')
st=[i for i,l in enumerate(lines) if l.startswith('- **State on ')]
assert st==list(range(st[0],st[-1]+1))
latest=st[-1]
moved=[lines[i] for i in st[:-1]]
rr=lines.index('## Research runs')
research=lines[rr:]
carried=open(out+'/carried.txt',encoding='utf-8').read().rstrip('\n').split('\n')
pointer=open(out+'/pointer.txt',encoding='utf-8').read().rstrip('\n').split('\n')
rule=open(out+'/rule-ps.txt',encoding='utf-8').read().rstrip('\n').split('\n')+['']
ci=next(i for i,l in enumerate(lines) if l.startswith('**Standing rule (Michael, 2026-12-01): archiving the C2 log.**'))
assert lines[ci+1]=='' and ci<st[0]
new=lines[:ci+2]+rule+lines[ci+2:st[0]]+carried+[lines[latest]]+lines[latest+1:rr]+pointer
open(out+'/CLAUDE.proposed.md','w',encoding='utf-8').write('\n'.join(new)+'\n')
idx=['# CLAUDE.md archive 1 (moved out of CLAUDE.md on <date of approval>, by Michael\'s documents job of 2026-12-03)','',
'Word for word from CLAUDE.md. These lines are the release history. What they describe stays as built, and Michael\'s decisions in them still stand unless a later line, the C2 log or CLAUDE.md changes them; the rulings that govern how the builder works, or that would otherwise stand only here, are copied word for word into CLAUDE.md ("Standing rulings carried out of the release history").','',
'## Index','','- Release history: the "State on ..." lines, 2026-11-05 (evening) to 2026-12-02 (6:25 PM), from CLAUDE.md\'s "Build C2" section','- Research runs: the whole "## Research runs" section','',
'## Release history (from CLAUDE.md, "Build override", the "Build C2" list)','']
arch_head='\n'.join(idx)
arch='\n'.join([arch_head]+moved+['','<!-- research runs section follows -->']+research)+'\n'
open(out+'/claude-md-archive-1.proposed.md','w',encoding='utf-8').write(arch)
# proof: rebuild the old file from the new file and the archive
A=arch[:-1].split('\n'); N=new
m_start=A.index('## Release history (from CLAUDE.md, "Build override", the "Build C2" list)')+2
m_end=A.index('<!-- research runs section follows -->')-1
moved_back=A[m_start:m_end]; research_back=A[m_end+2:]
r0=N.index(rule[0]); N=N[:r0]+N[r0+len(rule):]
c0=N.index(carried[0]); c1=c0+len(carried)
assert N[c0:c1]==carried
p0=N.index(pointer[0])
rebuilt=N[:c0]+moved_back+N[c1:p0]+research_back
ok=('\n'.join(rebuilt)+'\n')==s
print('byte-for-byte rebuild:', ok)
print('moved state lines:', len(moved), 'research lines:', len(research))
