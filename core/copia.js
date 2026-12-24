// Copia local de los expedientes. La primera vez descarga todo; después, solo lo que cambió.
// En disco queda cifrada con una llave que sale del código de acceso: sin iniciar sesión no se puede leer.
import {db,collection,query,where,getDocsFromServer,Timestamp} from './firebase.js';
const CAMPOS=['cedula','nombre','busca','carrera','periodo','sede','modalidad','requisitos','modalidadTitulacion','proceso'],V=2;
const filas=new Map();let desde=null,cuenta='',orden=null,solo=null;
const abrirDB=()=>new Promise((ok,no)=>{const r=indexedDB.open('requisitos-japon',1);r.onupgradeneeded=()=>r.result.createObjectStore('copia');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function disco(modo,fn){const d=await abrirDB();return new Promise((ok,no)=>{const t=d.transaction('copia',modo),q=fn(t.objectStore('copia'));t.oncomplete=()=>{d.close();ok(q.result)};t.onerror=t.onabort=()=>{d.close();no(t.error)}})}
async function llave(){const h=sessionStorage.getItem('rq-copia');return h&&crypto.subtle.importKey('raw',Uint8Array.from(h.match(/../g),x=>parseInt(x,16)),'AES-GCM',false,['encrypt','decrypt'])}
async function leerDisco(){
  try{const k=await llave(),g=k&&await disco('readonly',s=>s.get(cuenta));if(!g)return;
    const x=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:g.iv},k,g.datos)));if(x.v!==V)return;
    x.filas.forEach(r=>filas.set(r.id,r));desde=x.desde;
  }catch{filas.clear();desde=null} // copia dañada o de otro código: se descarga otra vez
}
async function guardar(){
  try{const k=await llave();if(!k)return;const iv=crypto.getRandomValues(new Uint8Array(12)),datos=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(JSON.stringify({v:V,desde,filas:[...filas.values()]})));await disco('readwrite',s=>s.put({iv,datos},cuenta))}catch{} // sin espacio o en modo privado: funciona solo en memoria
}
const resumen=(id,x)=>{const r={id};for(const c of CAMPOS)if(c in x)r[c]=x[c];return r};
const marca=t=>t&&[t.seconds,t.nanoseconds],mayor=(a,b)=>!a||b&&(b[0]>a[0]||b[0]===a[0]&&b[1]>a[1])?b||a:a;
const col=()=>collection(db,'requisitos_expedientes'),traer=async(...c)=>(await getDocsFromServer(query(col(),...c))).docs.map(d=>({id:d.id,...d.data()}));
export const copia={
  // Sin opciones: toda la base (administración). Con {planes,area}: solo esas listas y los cambios de esa área.
  async abrir(id,{planes=null,area=''}={}){cuenta=id+(planes?'|'+area+'|'+planes.join('|'):'');solo=planes&&{planes,area};filas.clear();desde=null;orden=null;await leerDisco();return this.actualizar()},
  // Devuelve cuántos expedientes se leyeron de Firebase.
  async actualizar(){
    let n=0;const guarda=x=>{n++;if(solo&&!solo.planes.includes(x.proceso))filas.delete(x.id);else filas.set(x.id,resumen(x.id,x))};
    if(!solo){for(const x of await traer(...(desde?[where('actualizado','>',new Timestamp(...desde))]:[]))){guarda(x);desde=mayor(desde,marca(x.actualizado))}}
    else if(!desde){let m=null;for(const x of await traer(where('proceso','in',solo.planes))){guarda(x);m=mayor(m,marca(x.actualizado))}if(m)desde={lista:m,[solo.area]:m}}
    else for(const k of Object.keys(desde))for(const x of await traer(where('tocado.'+k,'>',new Timestamp(...desde[k])))){guarda(x);desde[k]=mayor(desde[k],marca(x.tocado[k]))}
    if(n){orden=null;await guardar()}return n;
  },
  poner(r){filas.set(r.id,resumen(r.id,r));orden=null},
  async recargar(){filas.clear();desde=null;orden=null;return this.actualizar()},
  get lista(){return orden??=[...filas.values()].sort((a,b)=>a.busca<b.busca?-1:a.busca>b.busca?1:0)}
};
