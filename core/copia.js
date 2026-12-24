// Copia local de los expedientes. La primera vez descarga todo; después, solo lo que cambió.
// En disco queda cifrada con una llave que sale del código de acceso: sin iniciar sesión no se puede leer.
import {db,collection,query,where,getDocsFromServer,Timestamp} from './firebase.js';
const CAMPOS=['cedula','nombre','busca','carrera','periodo','sede','modalidad','requisitos','modalidadTitulacion'],V=1;
const filas=new Map();let desde=null,cuenta='',orden=null;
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
export const copia={
  async abrir(id){cuenta=id;filas.clear();desde=null;await leerDisco();return this.actualizar()},
  // Devuelve cuántos expedientes se leyeron de Firebase.
  async actualizar(){
    const col=collection(db,'requisitos_expedientes'),s=await getDocsFromServer(desde?query(col,where('actualizado','>',new Timestamp(...desde))):query(col));
    for(const d of s.docs){const x=d.data(),r={id:d.id};for(const c of CAMPOS)if(c in x)r[c]=x[c];if(x.inscripcion?.fecha)r.inscrito=x.inscripcion.fecha.toMillis();filas.set(d.id,r);
      const t=x.actualizado&&[x.actualizado.seconds,x.actualizado.nanoseconds];if(t&&(!desde||t[0]>desde[0]||t[0]===desde[0]&&t[1]>desde[1]))desde=t}
    if(s.docs.length){orden=null;await guardar()}
    return s.docs.length;
  },
  async recargar(){filas.clear();desde=null;orden=null;return this.actualizar()},
  get lista(){return orden??=[...filas.values()].sort((a,b)=>a.busca<b.busca?-1:a.busca>b.busca?1:0)}
};
