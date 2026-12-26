"""Tests hors réseau, sans clé et sans écriture sur le site."""
import json
import tempfile
import unittest
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch

from ba_accueil import render_legacy
from ba_catalogue import (CINEMA, Catalogue, base, fr_date, make_item, parse_day, prepare, suggestions,
                          today, video_url)
from ba_sources import (CHANNELS, SITES, TMDb, feed_release, france_release, parse_feed,
                        publisher_links, publisher_row, resolve_search, select_videos, title_from_feed)
from scraper_bandes_annonces import options, rebuild, run

NOW = today()
DAY = NOW + timedelta(days=34)
URL = 'https://www.pathefilms.com/fr/films/exemple/'


def row(title="L’Île", key="abcde123456", day=DAY, **kw):
    return make_item('youtube::'+key, title, 'film', fr_date(day), '', 'https://youtu.be/'+key if key else '',
                     '', 'youtube', verified_fr=3, evidence=URL, **kw)


class TestCatalogue(unittest.TestCase):
    def test_no_friday_assumption(self):
        item=prepare(dict(row(),source="cinehorizons",verified_fr=2,release_label="23 juillet 2027"))
        self.assertFalse(item.get("verified_fr"))
        self.assertEqual(item["release_iso"],"2027-07-23")

    def test_exact(self):
        for label in ('février 2027','2027','31 février 2027', 'printemps 2027','2027-13-01','Série 2027'):
            self.assertIsNone(parse_day(label))
        self.assertEqual(parse_day('1er février 2027'),parse_day('2027-02-01'))
        self.assertEqual(parse_day('2/4/2027'),parse_day('2027-04-02'))

    def test_v3(self):
        item=prepare(dict(row(),release_label='Avril 2027',release_iso='2027-04-01'))
        self.assertEqual(item['release_iso'],'')
        self.assertNotIn('verified_fr',item)

    def test_alias(self):
        c=Catalogue()
        c.add(row("Untitled test"))
        c.add(row("Titre français"))
        self.assertEqual(len(c.items),1)
        self.assertEqual(c.items[0]['title'],'Titre français')
        self.assertIn('Untitled test',c.items[0]['aliases'])

    def test_work_and_video(self):
        c=Catalogue()
        c.add(row("L’Île",audio="VOSTFR"))
        c.add(row("L'ile (VF)", "xyzde123456",audio="VF"))
        c.add(row("L’Île",audio="VOSTFR"))
        self.assertEqual(len(c.items),1)
        self.assertEqual(c.items[0]['audio'],'VF')
        self.assertEqual(len(c.items[0]['variants']),1)
        self.assertEqual(len(suggestions(c.items,NOW,DAY,12)),1)

    def test_identity(self):
        c=Catalogue()
        for index,t in enumerate(['Foule S01','Foule (saison 1)','Foule saison 2','Foule','Foule 2']):
            c.add(row(t,str(index)*11))
        self.assertEqual(len(c.items),4)
        self.assertEqual(base('Série A S02'),'serie a')

    def test_ids(self):
        c=Catalogue()
        c.add(row("La Passagère",tmdb_id=23))
        c.add(row("The passenger","66666666666",tmdb_id=23))
        c.add(row("La Passagère","77777777777",tmdb_id=45))
        self.assertEqual(len(c.items),2)

    def test_franchise_aliases(self):
        c = Catalogue()
        for n, title in enumerate(["Sonic 4", "Sonic the Hedgehog 4", "Sonic 3", "Dune Part III", "Dune : Troisième partie"]):
            c.add(row(title, str(n)*11))
        self.assertEqual(len(c.items), 3)

    def test_kaamelott_parts(self):
        c = Catalogue()
        for n, title in enumerate(["KAAMELOTT – DEUXIEME VOLET", "Kaamelott - Deuxième Volet Partie 2", "Kaamelott - Deuxième Volet Partie 1"]):
            c.add(row(title, str(n)*11))
        self.assertEqual(len(c.items), 3)

    def test_conflict(self):
        c=Catalogue()
        c.add(row())
        c.add(dict(row(day=DAY+timedelta(days=2)),evidence='https://www.youtube.com/watch?v=abcde123456'))
        self.assertTrue(c.items[0]['date_conflict'])
        self.assertFalse(suggestions(c.items,NOW,DAY,5))

    def test_update(self):
        c=Catalogue()
        c.add(row())
        c.add(row(day=DAY+timedelta(days=2)))
        self.assertEqual(c.items[0]['release_iso'],(DAY+timedelta(days=2)).isoformat())

    def test_only_future(self):
        rows=[row(day=NOW),row(day=NOW-timedelta(days=1)),dict(row(),verified_fr=0),row(day=DAY+timedelta(days=1)),row(key='')]
        result=suggestions(rows,NOW+timedelta(days=1),DAY,10)
        self.assertEqual(len(result),1)
        self.assertNotIn("video",result[0])

    def test_url(self):
        self.assertEqual(video_url("javascript:alert(1)"),'')
        self.assertEqual(video_url("https://fake.com/embed/123"),'')
        self.assertEqual(video_url("//www.youtube.com/embed/abcdef12345?params=1"),'https://www.youtube.com/embed/abcdef12345')
        self.assertIn("&lt;img",render_legacy([row("<img src=x>")]))


class TestSources(unittest.TestCase):
    def test_channels(self):
        self.assertEqual(len(set(x[1] for x in CHANNELS)),20)
        self.assertTrue(all(c.startswith('@') or len(c)==24 for _,c,_ in CHANNELS))

    def test_date_fr(self):
        d={'release_dates':{'results':[{'iso_3166_1':'US','release_dates':[{'type':3,'release_date':'2027-05-07'}]},
                                       {'iso_3166_1':'FR','release_dates':[{'type':4,'release_date':'2027-05-01'},
                                          {'type':1,'release_date':'2027-04-10'},{'type':3,'release_date':'2027-05-05T00:00:00Z'}]}]}}
        self.assertEqual(france_release(d),parse_day("05/05/2027"))
        self.assertIsNone(france_release({'release_date':'2027-05-07'}))

    def test_yt(self):
        self.assertEqual(title_from_feed("UNE ÎLE | Nouvelle bande-annonce officielle VF [Au cinéma le 5 mai 2027]"),"UNE ÎLE")
        self.assertEqual(title_from_feed("Bande-annonce officielle VF - Un titre"),"Un titre")
        self.assertFalse(feed_release("Le 18 février au cinéma")[1])
        self.assertFalse(feed_release("Une histoire qui débute le 5 juin 2027.")[1])
        self.assertFalse(feed_release("Au cinéma le 7 mai 2027 aux États-Unis")[1])
        self.assertEqual(feed_release("Au cinéma le 1er septembre 2027")[0],"1er septembre 2027")

    def test_atom(self):
        raw=f"""<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015"
         xmlns:media="http://search.yahoo.com/mrss/"><entry><yt:videoId>aaa12345678</yt:videoId>
         <title>Rêves - Saison 2 | Bande-annonce officielle VF | Netflix France</title>
         <published>{NOW}T12:00:00Z</published><media:group><media:description>Dès le {fr_date(DAY)} sur Netflix</media:description>
         </media:group></entry></feed>"""
        found=parse_feed(raw,"Netflix France","Netflix",NOW)
        self.assertEqual((found[0]["audio"],found[0]["kind"],found[0]["verified_fr"]),("VF","serie",3))
        self.assertFalse(parse_feed(raw.replace("Bande-annonce","Interview"),"Netflix","Netflix",NOW))
        self.assertFalse(parse_feed(raw,"Netflix","Netflix",DAY))

    def test_distributors(self):
        cases=[
            ('Pathé Films','/fr/films/bunker/','<h1>Bunker</h1>Date de sortie salles : '),
            ('Haut et Court','/films/test/','<h1>Haut Et Court</h1><h1>Bunker</h1>Date de sortie '),
            ('Diaphana','/film/test/','<h1>Bunker</h1>'),
            ('Le Pacte','/france/film/test','<h1>Bunker / Au cinéma le '),
            ('Ad Vitam','/films/test/','<h2>Bunker</h2>Au cinéma le '),
            ('SND','/movies/100','<h1>Bunker</h1>Au cinéma le ')]
        self.assertEqual(len(cases),len(SITES))
        for source,path,head in cases:
            with self.subTest(source=source):
                links = publisher_links(source,f'<div><a href="{path}">Fiche</a><a href="https://youtu.be/aaaaaaaaaaa">Bande annonce</a></div>')
                url,vid=next(iter(links.items()))
                r=publisher_row(source,url,head+fr_date(DAY)+'</h1>',vid)
                self.assertEqual(r["release_iso"],DAY.isoformat())
                self.assertEqual(r["title"],'Bunker')
                self.assertIn('aaaaaaaaaaa',r['video'])
                self.assertFalse(publisher_links(source,f'<a href="https://inconnu.fr{path}">Test</a>'))

    def test_tmdb(self):
        video={"site":"YouTube","type":"Trailer","official":True,"key":"abcde123456","published_at":str(NOW),"iso_639_1":"fr"}
        self.assertEqual(select_videos([video,dict(video,official=False),dict(video,type="Clip")],NOW),[video])
        self.assertIsNone(resolve_search(row(),[{'title':"L'île"},{'title':"L'île"}]))
        api=TMDb(None,"abc",NOW,10)
        info={'title':'Une île','release_dates':{'results':[{'iso_3166_1':'FR','release_dates':[{'type':3,'release_date':str(DAY)}]}]}}
        with patch.object(api,'request',return_value=info):
            r=api.detail("movie",1)
            self.assertFalse(r[0]['video'])
            self.assertTrue(r[0]['verified_fr'])
        api=TMDb(None,"abc",NOW,10)
        with patch.object(api,'request',return_value=dict(info,videos={"results":[video]})):
            self.assertTrue(api.detail("movie",1)[0]['video'])

    def test_no_episode_as_premiere(self):
        v={"site":"YouTube","type":"Trailer","official":True,"key":"abcde123456","published_at":str(NOW),"iso_639_1":"fr"}
        api=TMDb(None,"abc",NOW,10)
        info={'name':'Une île','next_episode_to_air':{'air_date':str(DAY),'season_number':2},
              'seasons':[{'season_number':2,'air_date':str(NOW)}]}
        with patch.object(api,'request',side_effect=[info,{'results':[v]}]):
            r=api.detail("tv",1)[0]
            self.assertEqual(r['release_iso'],str(NOW))
            self.assertFalse(r['verified_fr'])


class TestExports(unittest.TestCase):
    def test_replay(self):
        with tempfile.TemporaryDirectory() as t:
            path=Path(t)/'scripts'
            path.mkdir()
            groups={'a':[row(),row('Test B',key=''),row("L’Île",'22222222222',audio='VF')]}
            dest=path.parent/'bande_annonces.json'
            with patch('scraper_bandes_annonces.collect',return_value=groups):
                run(options(['--dry-run']),path)
                self.assertFalse(dest.exists())
                run(options([]),path)
                saved=dest.read_bytes()
                self.assertEqual(json.loads(saved)['count'],1)
                self.assertEqual(len(json.loads(saved)['propositions']),2)
                run(options([]),path)
                self.assertEqual(saved,dest.read_bytes())
            with patch('scraper_bandes_annonces.collect',return_value={}):
                run(options([]),path)
                self.assertEqual(saved,dest.read_bytes())

    def test_invalid_file(self):
        with tempfile.TemporaryDirectory() as t:
            dest=Path(t)/'bande_annonces.json'
            dest.write_text('{"count":21,"items":[]}')
            with self.assertRaises(ValueError): run(options(['--purge-only']),Path(t)/'scripts')

    def test_per_source_cap(self):
        items,_,history,_=rebuild({'items':[]},[],{'a':[row(),row('B','22222222222')]},options(['--max-new-per-source','1']))
        self.assertEqual(len(history),1)
        self.assertEqual(len(items),1)


class TestDateAudit(unittest.TestCase):
    def weak(self, title="L’Île", **overrides):
        item = row(title)
        item.update(verified_fr=2,evidence="https://www.allocine.fr/film/fichefilm_gen_cfilm=123.html")
        item.update(overrides)
        return item

    def fake(self, info, search=None):
        api=TMDb(None,"fixture",NOW,100)
        def request(path, **params):
            if path.startswith("search/"):
                return {"results":search if search is not None else [{
                    "id":123,"title":info.get("title"),"name":info.get("name")} ]}
            return dict(info,id=123)
        api.request=request
        return api

    def test_fr_over_us_and_cache(self):
        from ba_dates import audit_rows, restore_candidate
        fr=DAY-timedelta(days=2)
        item=self.weak()
        api=self.fake({"title":"L’Île","release_dates":{"results":[
            {"iso_3166_1":"US","release_dates":[{"type":3,"release_date":str(DAY)}]},
            {"iso_3166_1":"FR","release_dates":[{"type":3,"release_date":str(fr)}]}]}})
        audit_rows([item],api)
        self.assertEqual(item["release_iso"],str(fr))
        self.assertEqual(item["date_raw"]["release_iso"],str(DAY))
        self.assertEqual(item["date_check"]["status"],"tmdb_fr")
        self.assertEqual(len(suggestions([item],NOW,DAY,10)),1)
        previous=restore_candidate(item)
        audit_rows([previous],None)
        self.assertEqual(previous,item)

    def test_no_fr_and_limited_not_national(self):
        from ba_dates import audit_rows
        for releases in [[{"iso_3166_1":"US","release_dates":[{"type":3,"release_date":str(DAY)}]}],
                         [{"iso_3166_1":"FR","release_dates":[{"type":2,"release_date":str(DAY)},
                           {"type":4,"release_date":str(DAY-timedelta(days=1))}]}]]:
            item=self.weak()
            audit_rows([item],self.fake({"title":"L’Île","release_dates":{"results":releases}}))
            self.assertEqual(item["release_iso"],"")
            self.assertFalse(suggestions([item],NOW,DAY,10))
            self.assertTrue(item["video"])

    def test_official_fr_conflict(self):
        from ba_dates import audit_rows
        item=row()
        audit_rows([item],self.fake({"title":"L’Île","release_dates":{"results":[
            {"iso_3166_1":"FR","release_dates":[{"type":3,"release_date":str(DAY+timedelta(days=7))}]}]}}))
        self.assertEqual(item["date_check"]["status"],"conflit")
        self.assertFalse(suggestions([item],NOW,DAY,10))

    def test_tv_international_not_fr(self):
        from ba_dates import audit_rows
        def series(official):
            return self.weak("Série exemple saison 2",kind="serie",platform="Netflix",
                verified_fr=3 if official else 0,
                evidence="https://www.youtube.com/watch?v=abcde123456",
                publisher="Netflix France" if official else "Chaîne inconnue")
        api=self.fake({"name":"Série exemple","seasons":[{"season_number":2,"air_date":str(DAY-timedelta(days=1))}]})
        a,b=series(False),series(True)
        audit_rows([a,b],api)
        self.assertFalse(a["release_iso"])
        self.assertEqual(b["release_iso"],str(DAY))
        self.assertEqual(b["date_check"]["status"],"source_fr")
        self.assertEqual(b["date_check"]["international"],str(DAY-timedelta(days=1)))

    def test_homonyms_and_id_mismatch(self):
        from ba_dates import audit_rows
        a=self.weak()
        audit_rows([a],self.fake({"title":"L’Île"},[{"id":123,"title":"L’Île"},{"id":124,"title":"L’Île"}]))
        self.assertEqual(a["date_check"]["reason"],"identite_ambigue")
        b=self.weak(tmdb_id=123)
        audit_rows([b],self.fake({"title":"Autre film"}))
        self.assertEqual(b["date_check"]["reason"],"identite_non_confirmee")

    def test_unknown_and_source_without_key(self):
        from ba_dates import audit_rows
        a,b=self.weak(),row()
        audit_rows([a,b])
        self.assertEqual(a["date_check"]["status"],"a_confirmer")
        self.assertEqual(b["date_check"]["status"],"source_fr")

    def test_disqualify_feed_contexts(self):
        self.assertFalse(feed_release("Au cinéma le 5 mai 2027 aux États-Unis",CINEMA)[1])
        self.assertFalse(feed_release("Avant-première au cinéma le 5 mai 2027",CINEMA)[1])
        self.assertFalse(feed_release("Au cinéma le 5 mai 2027. En salles le 12 mai 2027.", CINEMA)[1])
        self.assertFalse(feed_release("Dès le 5 mai 2027 sur Netflix",CINEMA)[1])

    def test_reuse_fresh_discovery(self):
        from ba_dates import audit_rows
        item=self.weak(tmdb_id=123,date_tmdb={"id":123,"fr":str(DAY-timedelta(days=2)),
                                                "checked_on":str(NOW)})
        audit_rows([item],None)
        self.assertEqual(item["release_iso"],str(DAY-timedelta(days=2)))
        self.assertEqual(item["date_check"]["reason"],"decouverte_tmdb")
        # La preuve d'une autre fiche ne doit jamais être réutilisée.
        wrong=self.weak(tmdb_id=456,date_tmdb=item["date_tmdb"])
        audit_rows([wrong],None)
        self.assertEqual(wrong["release_iso"],"")

    def test_old_queue_needs_reverification(self):
        old= self.weak()
        old.pop("video")
        old["verified_fr"]=2
        q=suggestions([old],NOW,DAY,10)
        self.assertEqual(len(q),1)
        items, queue, _, report=rebuild({"items":[],"propositions":q},[],{},options([]),verify_dates=True)
        self.assertEqual(queue,[])
        self.assertEqual(report["verification_dates"]["a_confirmer"],1)


if __name__ == '__main__':
    unittest.main()
