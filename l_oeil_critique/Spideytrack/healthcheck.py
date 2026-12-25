"""Diagnostic local, sans modification de la base ni des captures."""
import argparse,json,datetime, pathlib, shutil, sys, zipfile
ROOT=pathlib.Path(__file__).resolve().parent
KEYS=('tom','andrew','tobey')
def check(root):
    db=json.loads((root/'marveldle/database.json').read_text()); state=json.loads((root/'marveldle/state.json').read_text()); errors=[]; dates=set(); missing=[]
    for day,r in db['days'].items():
        d=r['date']; datetime.date.fromisoformat(d)
        if d in dates: errors.append('Date en double : '+d)
        dates.add(d)
        for k in KEYS:
            c=r.get('chars',{}).get(k)
            if not c: missing.append(f'{d} {k} : résultat'); continue
            p=(root/c.get('screenshot','')).resolve()
            if not p.is_relative_to(root) or not p.is_file(): missing.append(f'{d} {k} : capture'); continue
            try:
                from PIL import Image
                with Image.open(p) as im: im.verify()
            except Exception as e: errors.append(f'{p.name}: {e}')
    if state['current_day']!=max(map(int,db['days']),default=0)+1: errors.append('Compteur incohérent')
    return {'days':len(db['days']),'latest':max(dates,default=None),'errors':errors,'missing':missing}
def main():
    p=argparse.ArgumentParser();p.add_argument('--root',type=pathlib.Path,default=ROOT);p.add_argument('--backup',type=pathlib.Path);p.add_argument('--report',type=pathlib.Path);a=p.parse_args();r=check(a.root.resolve());out=json.dumps(r,ensure_ascii=False,indent=2);print(out)
    if a.report:a.report.write_text(out,encoding='utf-8')
    if a.backup:
        a.backup.mkdir(parents=True,exist_ok=True)
        with zipfile.ZipFile(a.backup/('spideytrack-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S')+'.zip'),'x',zipfile.ZIP_DEFLATED) as z:
            for f in (a.root/'marveldle').rglob('*'):
                if f.is_file():z.write(f,f.relative_to(a.root))
    return int(bool(r['errors'] or r['missing']))
if __name__=='__main__':sys.exit(main())
