/* node --test tests/seances.test.cjs */
const {test}=require('node:test');
const assert=require('node:assert/strict');
global.OC=require('../magazine/moteur.js');
const {period,exact,inPeriod,dateText,evidence,label}=require('../magazine/seances.js');
const {calendar}=require('../magazine/semaine.js');

const film={
  kind:'film',platform:'🎥 Cinéma',release_iso:'2026-12-30',
  verified_fr:5,evidence:'https://distributeur.example/film',
  date_check:{status:'source_fr_et_tmdb',fr:'2026-12-30'}
};
const week=period('2026-12-30');
test('mercredi au mardi, y compris au changement d’année',()=>{
  assert.equal(week.from,'2026-12-30');
  assert.equal(week.to,'2027-01-05');
  assert.deepEqual(period('2027-01-05'),week);
  assert.deepEqual(period('2027-01-06'),period('2027-01-02',1));
  assert.equal(period('2026-12-29').to,'2026-12-29');
  assert.equal(period('2027-03-28').from,'2027-03-24');
  assert.equal(period('2027-10-31').to,'2027-11-02');
  assert.equal(period('2028-02-29').to,'2028-02-29');
});
test('les deux bornes sont incluses une seule fois',()=>{
  for (const [date,expected] of [['2026-12-29',false],['2026-12-30',true],['2027-01-05',true],['2027-01-06',false]]){
    const row={...film,release_iso:date,date_check:{status:'source_fr'}};
    assert.equal(inPeriod(row,week),expected);
  }
  assert.equal(inPeriod(film,period('2027-01-06')),false);
});
test('une date imprécise ou impossible ne devient jamais un jour de sortie',()=>{
  for (const value of ['2027','mars 2027','2027-03','2027-02-29','2027-02-31','2027-13-02','',null]){
    assert.equal(exact({...film,release_iso:value,date_check:{},release_label:'mars 2027'}),'');
  }
  assert.ok(dateText({release_label:'mars 2027'}).includes('mars 2027'));
  assert.equal(dateText({...film,date_conflict:true}),'Date à confirmer');
});
test('pas de sélection ni de justificatif sans date française cohérente et sourcée',()=>{
  assert.equal(evidence(film),film.evidence);
  for (const delta of [
    {date_conflict:true},{verified_fr:2},{verified_fr:null},{evidence:''},
    {evidence:'javascript:void(0)'},{evidence:'//example.org'},{evidence:'/interne'},
    {evidence:'https://user:pass@example.org/'},{date_check:null},
    {date_check:{status:'tmdb_fr'}},{date_check:{status:'a_confirmer'}},
    {date_check:{status:'tmdb_fr',fr:'2026-12-31'}},
    {date_check:{status:'source_fr_et_tmdb',fr:film.release_iso,result:{fr:'2026-12-29'}}}
  ]){
    const row={...film,...delta};
    assert.equal(inPeriod(row,week),false);
    assert.equal(evidence(row),'');
  }
});
test('un jeu, un animé, une série ou un film en streaming ne sont pas des sorties en salles',()=>{
  for (const [kind,type] of Object.entries({jeu:'Jeu vidéo',anime:'Animé',serie:'Série'})){
    assert.equal(label({kind}),type);
    assert.equal(inPeriod({...film,kind},week),false);
  }
  for(const platform of ['Netflix','',undefined])assert.equal(inPeriod({...film,platform},week),false);
});
test('l’export agenda produit une journée civile et échappe le texte',()=>{
  const text=calendar({id:'exemple',title:'Un film, une suite\nAutre ligne',date:'2026-12-31',label:'Film',platform:'Cinéma'});
  assert.ok(text.includes('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101'));
  assert.ok(text.includes('SUMMARY:Un film\\, une suite\\nAutre ligne'));
  assert.ok(text.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
});
