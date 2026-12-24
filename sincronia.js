// Trae a los estudiantes que ya están en la base de EstuTit (encuesta). Solo lee de allí; nunca la modifica.
import {db,doc,collection,query,getDocsFromServer,getDocFromServer,getCountFromServer,writeBatch,setDoc,serverTimestamp} from './core/firebase.js';
import {requisitosIniciales} from './core/catalogo.js';
import {guardarListas} from './core/datos.js';
import {norm,limpio,canon,idExpediente} from './core/texto.js';
export function convertir(perfiles,conExpediente,listas){
  const nuevos=[],omitidos=[];
  for(const p of perfiles){
    if(conExpediente.has(p.id))continue;
    const x={cedula:p.id,nombre:limpio((p.apellidos||'')+' '+(p.nombres||'')).toUpperCase().slice(0,120)};
    if(!/^\d{10}$/.test(p.id)||!x.nombre||!limpio(p.carrera)){omitidos.push(p.id);continue}
    for(const [k,l,falta] of [['carrera','carreras',''],['periodo','periodos','Sin período'],['sede','sedes','Sin sede'],['modalidad','modalidades','Sin definir']]){x[k]=canon(listas[l],limpio(p[k])||falta);if(!listas[l].includes(x[k]))listas[l].push(x[k])}
    nuevos.push(x);
  }
  return {nuevos,omitidos};
}
// Con una sola lectura sabe si hay cambios; solo entonces descarga las listas.
export async function sincronizar(cuenta,l,{forzar=false,avance=()=>{}}={}){
  const origen=collection(db,'estutit_encuesta_perfiles'),marca=doc(db,'requisitos_config','sincronia');
  const total=(await getCountFromServer(query(origen))).data().count,m=await getDocFromServer(marca);
  if(!forzar&&m.exists()&&m.data().perfiles===total)return {creados:0,listas:l,omitidos:[]};
  avance('Buscando estudiantes en Firebase…');
  const ps=(await getDocsFromServer(query(origen))).docs.map(d=>({id:d.id,...d.data()}));
  const hay=new Set((await getDocsFromServer(query(collection(db,'requisitos_expedientes')))).docs.map(d=>d.data().cedula));
  const listas=structuredClone(l),{nuevos,omitidos}=convertir(ps,hay,listas);
  if(nuevos.length)await guardarListas(listas);
  for(let i=0;i<nuevos.length;i+=100){
    const b=writeBatch(db),t=serverTimestamp();
    for(const x of nuevos.slice(i,i+100))b.set(doc(db,'requisitos_expedientes',await idExpediente(x.cedula,x.carrera,x.periodo)),{...x,busca:norm(x.nombre),requisitos:requisitosIniciales(),habilitado:false,origen:'estutit',creado:t,actualizado:t,por:cuenta.usuario});
    await b.commit();avance('Trayendo estudiantes: '+Math.min(i+100,nuevos.length)+' de '+nuevos.length+'…');
  }
  await setDoc(marca,{perfiles:total,fecha:serverTimestamp()});
  return {creados:nuevos.length,listas,omitidos};
}
