// Tests de l'import Apps Script dans un contexte local isolé.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const script = fs.readFileSync(path.join(__dirname,'../assets/js/sheets/BandesAnnonces.gs'),'utf8');
const env = {console, Date, JSON};
vm.createContext(env);
vm.runInContext(script,env);
const {ba4Identite_:id,ba4Deja_:same,ba4Choix_:pick}=env;
const proposal = (title,extra={})=>({title,kind:"film",release_iso:"2027-01-21",verified_fr:3,
  evidence:'https://www.pathefilms.com/fr/films/exemple/',...extra});
const known = id({titre:"Le Problème à 3 corps S02 [hebdo x8]",cat:"📺 Séries",annee:2027});
assert(same(known,id(proposal("Le probleme a 3 corps (saison 2)"))));
assert(!same(known,id(proposal("Le problème à 3 corps (saison 3)"))));
assert(!same(id(proposal("Dune")),id(proposal("Dune 2"))));
assert(!same(id(proposal("Dune")),id(proposal("Dune",{kind:"serie"}))));
assert(same(id(proposal("Le Dernier Tramway")),id(proposal("Le Dernier Tramwai"))));
assert(same(id(proposal("Les Simpson",{aliases:["The Simpsons"]})),id({titre:"The Simpsons",cat:"🎬 Films"})));
assert(same(id(proposal("A",{tmdb_id:21})),id({titre:"B",cat:"🎬 Films",lien:'https://www.themoviedb.org/movie/21-titre'})));
assert(!same(id(proposal("A",{tmdb_id:21})),id(proposal("A",{tmdb_id:22}))));
assert(same(id(proposal("Star Wars : Strafighter")),id(proposal("Star Wars : Starfighter"))));
const batch = [proposal("Le problème à 3 corps saison 2"),proposal("Disparu",{release_iso:"2027-02-31"}),
  proposal("Disparu",{release_iso:"2026-12-24"}),proposal("Film A"),proposal("Film A",{release_iso:"2027-01-19"}),
  proposal("Film B",{evidence:"https://www.allocine.fr.imposteur.fr/fake"}),proposal("Film C"),proposal("Film D")];
const r=pick(batch,[known],"2026-12-24",[2026,2027],2);
assert.equal(r.bilan.doublons,2);
assert.equal(r.bilan.invalides,3);
assert.equal(r.bilan.differees,1);
assert.deepEqual(Array.from(r.ajout,a=>a.title),['Film A','Film C']);

const properties = {};
let serial=0, written=[], locked=false, closed=0, triggers=[], hasCalendar=true, received=true;
const sheet = {
 getLastRow:()=>2+written.length,getMaxRows:()=>500,
 getRange:(row,col,n,k)=>({
   getDisplayValues:()=>row===1?[['TITRE','DATE SORTIE','CATÉGORIE']]:[['Film A','21/01/2027','🎬 Films','',''],...written.map(a=>a.slice(3,8))],
   getRichTextValues:()=>Array.from({length:n},()=>[null]),
   setValues:lines=>{assert.equal(col,1);assert.equal(k,10);written.push(...lines);},
   insertCheckboxes(){}, setNumberFormat(){}
 })
};
Object.assign(env,{
 NOM_FEUILLE:'cal', NOM_FEUILLE_EN_ATTENTE:'pending', PLATEFORMES:['🎥 Cinéma','📺 Netflix'], YEARS:[2026,2027],
 _parcourirEntrees:()=>hasCalendar?[{titre:'Film C',cat:'🎬 Films',annee:2027}]:[],
 _getOrCreateFeuilleEnAttente:()=>sheet,_neutraliserFormule:s=>s.replace(/^=/,' ='),
 SpreadsheetApp:{getActiveSpreadsheet:()=>({getSheetByName:n=>n==='cal'?{}:sheet}),flush(){},getUi:()=>({alert(){}})},
 Utilities:{formatDate:()=> '2026-12-24',getUuid:()=> 'test'+(++serial)},
 UrlFetchApp:{fetch:()=>({getResponseCode:()=>received?200:502,getContentText:()=>JSON.stringify({schema:4,propositions:batch})})},
 LockService:{getScriptLock:()=>({tryLock:()=>!locked,releaseLock:()=>{closed++}})},
 PropertiesService:{getScriptProperties:()=>({getProperties:()=>properties, setProperties:v=>Object.assign(properties,v)})},
 ScriptApp:{getProjectTriggers:()=>triggers,newTrigger:name=>({timeBased:()=>({everyHours:()=>({create:()=>triggers.push({getHandlerFunction:()=>name})})})}),
  deleteTrigger:t=>{triggers=triggers.filter(x=>x!==t)}}
});
env.apercuBandesAnnonces();
assert.equal(written.length,0);
env.installerBandesAnnonces();
env.installerBandesAnnonces();
assert.equal(triggers.length,1);
assert.equal(written.length,2);
assert.equal(written[0][3],"Le problème à 3 corps saison 2");
assert.equal(written[1][3],"Film D");
assert.equal(written[1][4],"21/01/2027");
written=[]; // Refus manuel des lignes.
env.ba4Importer_();
assert.equal(written.length,0);
env.arreterBandesAnnonces();
assert.equal(triggers.length,0);
hasCalendar=false;
assert.throws(()=>env.ba4Importer_(),/illisible/);
locked=true;
assert.throws(()=>env.ba4Importer_(),/occupé/);
received=false;
assert.throws(()=>env.ba4Importer_(),/invalide/);
assert.equal(written.length,0);
assert(closed>0);
console.log("Import Google Sheets simulé, tous les contrôles sont passés.");

