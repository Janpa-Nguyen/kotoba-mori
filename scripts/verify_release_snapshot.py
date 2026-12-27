#!/usr/bin/env python3
"""Verify public source and reproduce exact V269 pack from authorized local release inputs.
No network, provider calls, secret reads outside the supplied release directory, or overwrite.
"""
from pathlib import Path,PurePosixPath
import argparse,hashlib,json,os,stat,shutil,sys
ROOT=Path(__file__).resolve().parents[1]
def digest(p):
 h=hashlib.sha256()
 with p.open('rb') as f:
  for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
 return h.hexdigest()
def link_or_reparse(p):
 s=p.lstat();return stat.S_ISLNK(s.st_mode) or bool(getattr(s,'st_file_attributes',0)&getattr(stat,'FILE_ATTRIBUTE_REPARSE_POINT',0))
def relpath(s):
 p=PurePosixPath(s)
 if not s or p.is_absolute() or str(p)!=s or '\\' in s or ':' in s or any(x in ('','..','.') for x in p.parts):raise ValueError('unsafe manifest path')
 return p.parts
def safe_file(root,rel):
 q=root
 for x in relpath(rel):
  q=q/x
  if not q.exists() or link_or_reparse(q):raise ValueError('missing or linked file: '+rel)
 if not q.is_file():raise ValueError('not a regular file: '+rel)
 return q
def files(root):
 if not root.is_dir() or link_or_reparse(root):raise ValueError('invalid directory')
 stack=[root];out=set()
 while stack:
  d=stack.pop()
  for e in os.scandir(d):
   p=Path(e.path)
   if link_or_reparse(p):raise ValueError('link/reparse in input')
   if e.is_dir(follow_symlinks=False):stack.append(p)
   elif e.is_file(follow_symlinks=False):out.add(p.relative_to(root).as_posix())
   else:raise ValueError('nonregular input file')
 return out
def ownmap(rows):
 return hashlib.sha256(''.join(r['path']+'\t'+str(r['bytes'])+'\t'+r['sha256']+'\n' for r in rows).encode()).hexdigest()
def prodmap(rows,prefix=''):
 return hashlib.sha256(''.join(r['sha256']+'  '+r['path'][len(prefix):]+'\n' for r in rows).encode()).hexdigest()
def manifest():
 m=json.loads((ROOT/'release/v269-manifest.json').read_bytes())
 if m.get('schema')!=1 or m.get('release')!='V269' or m.get('fullPackedRuntimeIncludedInGit') is not False:raise ValueError('unexpected release manifest')
 rows=m['records'];paths=[r['path'] for r in rows]
 if paths!=sorted(paths) or len(set(x.casefold() for x in paths))!=len(paths):raise ValueError('duplicate or unsorted paths')
 repo_paths=set()
 for r in rows:
  relpath(r['path'])
  if not isinstance(r['bytes'],int) or r['bytes']<0 or len(r['sha256'])!=64 or any(c not in '0123456789abcdef' for c in r['sha256']):raise ValueError('bad packed record')
  kind=r['input']
  if kind not in ('exact','redacted-template','owner-controlled-release'):raise ValueError('unknown input classification')
  if kind!='owner-controlled-release':
   relpath(r['repoPath'])
   if not r['repoPath'].startswith(('dist/','api-source/','release/')) or r['repoPath'].casefold() in repo_paths:raise ValueError('bad source mapping')
   repo_paths.add(r['repoPath'].casefold())
   if kind=='exact' and (r['repoBytes']!=r['bytes'] or r['repoSHA256']!=r['sha256']):raise ValueError('exact source mismatch')
 if len(rows)!=m['counts']['packedFiles'] or sum(r['bytes'] for r in rows)!=m['counts']['packedBytes']:raise ValueError('packed count mismatch')
 st=[r for r in rows if r['path'].startswith('static/')];fu=[r for r in rows if r['path'].startswith('functions/')]
 if ownmap(rows)!=m['packedMapSHA256'] or ownmap(st)!=m['staticMapSHA256'] or ownmap(fu)!=m['functionsMapSHA256']:raise ValueError('manifest map mismatch')
 maps=m['verifiedProductionReleaseMaps']
 if prodmap(rows)!=maps['output'] or prodmap(st,'static/')!=maps['static'] or prodmap(fu,'functions/')!=maps['functions']:raise ValueError('production map mismatch')
 aux=m.get('auxiliarySourceFiles')
 expected_aux={'sdk-source/firebase-auth/'+n for n in ('bundle.mjs','entry.mjs','package-lock.json','package.json')}|{'scripts/character-library/import-kanjidic.ps1','scripts/character-library/build-vietnamese-readings.py','scripts/character-library/build-vietnamese-meanings.py','docs/character-library-refresh.md'}
 if not isinstance(aux,list) or len(aux)!=8 or {x['path'] for x in aux}!=expected_aux:raise ValueError('SDK recipe path set mismatch')
 for x in aux:
  relpath(x['path'])
  if not isinstance(x['bytes'],int) or x['bytes']<0 or len(x['sha256'])!=64 or any(c not in '0123456789abcdef' for c in x['sha256']):raise ValueError('SDK recipe pin')
 recipe=m['generatedSDKRecipe'];by_path={x['path']:x for x in rows}
 for k,bk,sk in [('runtimePath','runtimeBytes','runtimeSHA256'),('legacyRuntimePath',None,'legacyRuntimeSHA256')]:
  packed=by_path[recipe[k]]
  if packed['input']!='owner-controlled-release' or packed['sha256']!=recipe[sk] or (bk and packed['bytes']!=recipe[bk]):raise ValueError('SDK runtime map mismatch')
 if recipe['sourceDirectory']!='sdk-source/firebase-auth' or recipe['runtimePath']!='static/km-firebase-auth-persistent.js' or recipe['legacyRuntimePath']!='static/km-firebase-auth.js' or recipe['offlineRebuildVerified'] is not True or recipe['runtimeStillOwnerControlled'] is not True:raise ValueError('SDK recipe metadata mismatch')
 return m
def verify_file(p,n,h,label):
 if p.stat().st_size!=n or digest(p)!=h:raise ValueError('byte/hash mismatch: '+label)
def verify_repo(m):
 expected=set()
 for r in m['records']:
  if r['input']=='owner-controlled-release':continue
  p=safe_file(ROOT,r['repoPath']);verify_file(p,r['repoBytes'],r['repoSHA256'],r['repoPath']);expected.add(r['repoPath'])
 allowed=set(x for x in expected if x.startswith(('dist/','api-source/')))|{'dist/auth-config.example.js'}
 actual=set()
 for d in ('dist','api-source'):
  actual|={d+'/'+x for x in files(ROOT/d)}
 if actual!=allowed:raise ValueError('unexpected or missing public source paths')
 extra=set()
 for r in m['auxiliarySourceFiles']:
  p=safe_file(ROOT,r['path']);verify_file(p,r['bytes'],r['sha256'],r['path']);extra.add(r['path'])
 if {'sdk-source/'+x for x in files(ROOT/'sdk-source')}!={x for x in extra if x.startswith('sdk-source/')}:raise ValueError('unexpected or missing SDK source recipe')
 if {'scripts/character-library/'+x for x in files(ROOT/'scripts/character-library')}!={x for x in extra if x.startswith('scripts/character-library/')}:raise ValueError('unexpected or missing dictionary import recipe')
 return len(expected)
def verify_pack(m,root):
 root=Path(root).absolute()
 if files(root)!={r['path'] for r in m['records']}:raise ValueError('packed input path set mismatch')
 for r in m['records']:verify_file(safe_file(root,r['path']),r['bytes'],r['sha256'],r['path'])
 return root
def materialize(m,owner,out):
 owner=verify_pack(m,owner);out=Path(out).absolute()
 if out.exists() or not out.parent.is_dir() or link_or_reparse(out.parent):raise ValueError('output must be new, existing regular parent')
 if out==owner or owner in out.parents or ROOT in out.parents:raise ValueError('output must be separate from owner input and repository')
 out.mkdir()
 for r in m['records']:
  src=safe_file(ROOT,r['repoPath']) if r['input']=='exact' else safe_file(owner,r['path'])
  dst=out.joinpath(*relpath(r['path']));dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dst)
 verify_pack(m,out)
def main():
 p=argparse.ArgumentParser(description=__doc__);g=p.add_mutually_exclusive_group(required=True)
 g.add_argument('--verify-repo',action='store_true');g.add_argument('--verify-pack',type=Path);g.add_argument('--materialize',type=Path);p.add_argument('--output',type=Path)
 a=p.parse_args();m=manifest();n=verify_repo(m)
 if a.verify_repo:
  if a.output:p.error('--output only for --materialize')
  print(f'PASS public source snapshot: {n} mapped files + 8 pinned auxiliary recipe/document files; no provider or deploy. V269 private runtime inputs are not included.')
 elif a.verify_pack:
  if a.output:p.error('--output only for --materialize')
  verify_pack(m,a.verify_pack);print(f'PASS owner-controlled exact V269 packed release: {m["counts"]["packedFiles"]} files, {m["counts"]["packedBytes"]} bytes.')
 else:
  if not a.output:p.error('--materialize requires --output')
  materialize(m,a.materialize,a.output);print('PASS materialized exact V269 release; no deployment.')
if __name__=='__main__':
 try:main()
 except (ValueError,OSError,KeyError,TypeError) as e:print('STOP: '+str(e),file=sys.stderr);sys.exit(1)
