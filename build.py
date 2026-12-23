import sys,glob
src=open('src/app.html').read()
data=open(sorted(glob.glob('data/prices-*.txt'))[-1]).read()
assert '</script' not in data.lower()
open('index.html','w').write(src.replace('/*DATA*/',data))
print('ok', len(data))
