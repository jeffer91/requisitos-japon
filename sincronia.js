// Trae a los estudiantes que ya están en la base de EstuTit (encuesta). Solo lee de allí; nunca la modifica.
import {db,doc,collection,query,getDocsFromServer,getDocFromServer,getCountFromServer,writeBatch,setDoc,serverTimestamp} from './core/firebase.js';
import {requisitosIniciales} from './core/catalogo.js';
import {copia} from './core/copia.js';
import {guardarListas,indexar} from './core/datos.js';
import {carreraDe} from './core/carreras.js';
import {norm,limpio,canon,idExpediente} from './core/texto.js';
export function convertir(perfiles,conExpediente,listas){
  const nuevos=[],omitidos=[];
  for(const p of perfiles){
    if(conExpediente.has(p.id))continue;
    const x={cedula:p.id,nombre:limpio((p.apellidos||'')+' '+(p.nombres||'')).toUpperCase().slice(0,120)};
    if(!/^\d{10}$/.test(p.id)||!x.nombre||!limpio(p.carrera)){omitidos.push(p.id);continue}
    for(const [k,l,falta] of [['carrera','carreras',''],['periodo','periodos','Sin período'],['sede','sedes','Sin sede'],['modalidad','modalidades','Sin definir']]){x[k]=(k==='carrera'?carreraDe:canon)(listas[l],limpio(p[k])||falta);if(!listas[l].includes(x[k]))listas[l].push(x[k])}
    nuevos.push(x);
  }
  return {nuevos,omitidos};
}
// Con una sola lectura sabe si hay cambios; solo entonces descarga las listas.
export async function sincronizar(cuenta,l,{forzar=false,avance=()=>{}}={}){
  const origen=collection(db,'estutit_encuesta_perfiles'),marca=doc(db,'requisitos_config','sincronia');
  const total=(await getCountFromServer(query(origen))).data().count,m=await getDocFromServer(marca);
  // Una sola vez: índice por cédula para los expedientes que ya existían.
  if(copia.lista.length&&!m.data()?.indice){
    const r=copia.lista;for(let i=0;i<r.length;i+=400){const b=writeBatch(db);r.slice(i,i+400).forEach(x=>indexar(b,x.cedula,x.id));await b.commit();avance('Preparando la consulta por cédula: '+Math.min(i+400,r.length)+' de '+r.length+'…')}
    await setDoc(marca,{perfiles:m.data()?.perfiles??-1,indice:true,fecha:serverTimestamp()});
  }
  if(!forzar&&m.exists()&&m.data().perfiles===total)return {creados:0,listas:l,omitidos:[]};
  avance('Buscando estudiantes en Firebase…');
  const ps=(await getDocsFromServer(query(origen))).docs.map(d=>({id:d.id,...d.data()}));
  const hay=new Set(copia.lista.map(r=>r.cedula));
  const listas=structuredClone(l),{nuevos,omitidos}=convertir(ps,hay,listas);
  if(nuevos.length)await guardarListas(listas);
  for(let i=0;i<nuevos.length;i+=100){
    const b=writeBatch(db),t=serverTimestamp();
    for(const x of nuevos.slice(i,i+100)){const id=await idExpediente(x.cedula,x.carrera,x.periodo);indexar(b,x.cedula,id);b.set(doc(db,'requisitos_expedientes',id),{...x,busca:norm(x.nombre),requisitos:requisitosIniciales(),habilitado:false,origen:'estutit',creado:t,actualizado:t,por:cuenta.usuario})}
    await b.commit();avance('Trayendo estudiantes: '+Math.min(i+100,nuevos.length)+' de '+nuevos.length+'…');
  }
  await setDoc(marca,{perfiles:total,indice:true,fecha:serverTimestamp()});
  return {creados:nuevos.length,listas,omitidos};
}
