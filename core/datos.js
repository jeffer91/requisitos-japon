import {db,doc,collection,query,where,orderBy,limit,startAfter,getDocsFromServer,getDocFromServer,runTransaction,writeBatch,deleteField,arrayUnion,serverTimestamp,setDoc} from './firebase.js';
import {requisito,estadoDe,faltantesParaCarpeta} from './catalogo.js';
import {norm,limpio,idExpediente,cedula as aCedula} from './texto.js';
export const POR_PAGINA=25;
const fila=d=>({id:d.id,...d.data()});
export async function listas(){const s=await getDocFromServer(doc(db,'requisitos_config','listas'));return {carreras:[],periodos:[],sedes:[],modalidades:[],...(s.exists()?s.data():{})}}
export const guardarListas=l=>setDoc(doc(db,'requisitos_config','listas'),{carreras:l.carreras,periodos:l.periodos,sedes:l.sedes,modalidades:l.modalidades});
// filtros: {texto, carrera, periodo, extra:[campo,valor], condiciones:[[campo,operador,valor],…]}. El texto busca por cédula o por inicio del nombre.
export async function expedientes(f={},cursor=null,tam=POR_PAGINA){
  const t=norm(f.texto),c=[];
  if(/^\d{9,10}$/.test(t))c.push(where('cedula','==',aCedula(t)),orderBy('__name__'));
  else if(t)c.push(where('busca','>=',t),where('busca','<=',t+'\uf8ff'),orderBy('busca'));
  else{if(f.carrera)c.push(where('carrera','==',f.carrera));if(f.periodo)c.push(where('periodo','==',f.periodo));if(f.extra)c.push(where(f.extra[0],'==',f.extra[1]));for(const x of f.condiciones||[])c.push(where(...x));c.push(orderBy(f.carrera||f.periodo||f.extra||f.condiciones?.length?'__name__':'busca'))}
  const s=await getDocsFromServer(query(collection(db,'requisitos_expedientes'),...c,...(cursor?[startAfter(cursor)]:[]),limit(tam)));
  return {filas:s.docs.map(fila),cursor:s.docs.length===tam?s.docs.at(-1):null};
}
export const expediente=async id=>{const s=await getDocFromServer(doc(db,'requisitos_expedientes',id));return s.exists()?fila(s):null};
export const nota=async(id,codigo,rol)=>{const s=await getDocFromServer(doc(db,'requisitos_notas',id+'_'+codigo+'_'+rol));return s.exists()?s.data().texto:''};
export async function cambiarEstado(cuenta,id,codigo,rol,nuevo,texto){
  const c=requisito(codigo),ref=doc(db,'requisitos_expedientes',id),hist=doc(collection(db,'requisitos_historial'));texto=texto.trim();
  if(nuevo==='Rechazado'&&!texto)throw Error('Escribe el motivo del rechazo.');
  return runTransaction(db,async tx=>{
    const s=await tx.get(ref);if(!s.exists())throw Error('El expediente ya no existe.');
    const r=fila(s),anterior=estadoDe(r,codigo,rol),req=structuredClone(r.requisitos);
    if(rol==='secretaria'&&nuevo==='Aprobado'){
      if(c.doble&&estadoDe(r,codigo,'area')!=='Aprobado')throw Error('Primero debe aprobar el área responsable.');
      if(codigo==='C'){const f=faltantesParaCarpeta(r);if(f.length)throw Error('La carpeta se aprueba al final. Faltan: '+f.map(x=>x.nombre).join(', ')+'.')}
    }
    req[codigo][rol]=nuevo;let revalidar=false;
    if(rol==='area'&&anterior!==nuevo&&req[codigo].secretaria==='Aprobado'){req[codigo].secretaria='Pendiente';revalidar=true}
    if(codigo!=='C'&&req.C.secretaria==='Aprobado'&&faltantesParaCarpeta({requisitos:req}).length)req.C.secretaria='Pendiente';
    tx.update(ref,{requisitos:req,ultimo:{codigo,rol,hist:hist.id},actualizado:serverTimestamp()});
    tx.set(hist,{expediente:id,codigo,rol,anterior,nuevo,observacion:texto,usuario:cuenta.usuario,nombre:cuenta.nombre,fecha:serverTimestamp()});
    if(texto)tx.set(doc(db,'requisitos_notas',id+'_'+codigo+'_'+rol),{texto,usuario:cuenta.usuario,fecha:serverTimestamp()});
    return {...r,requisitos:req,revalidar};
  });
}
// Aplica el mismo cambio a varios estudiantes, de a pocos. Un fallo no detiene a los demás.
export async function cambiarVarios(cuenta,ids,codigo,rol,nuevo,texto,alAvanzar){
  const cola=[...ids],errores=[];
  await Promise.all(Array.from({length:Math.min(6,cola.length)},async()=>{while(cola.length){const id=cola.shift();try{alAvanzar(await cambiarEstado(cuenta,id,codigo,rol,nuevo,texto))}catch(e){errores.push({id,e});if(e.code==='resource-exhausted'||e.code==='permission-denied')cola.length=0}}}));
  return errores;
}
// Lista de titulación: qué período revisan las áreas y qué períodos tienen lista.
export async function proceso(){const s=await getDocFromServer(doc(db,'requisitos_config','proceso'));return {activo:'',periodos:[],...(s.exists()?s.data():{})}}
export const guardarProceso=p=>setDoc(doc(db,'requisitos_config','proceso'),{activo:p.activo,periodos:p.periodos});
export async function marcarProceso(ids,periodo,avance=()=>{}){
  for(let i=0;i<ids.length;i+=400){const b=writeBatch(db);ids.slice(i,i+400).forEach(id=>b.update(doc(db,'requisitos_expedientes',id),{proceso:periodo||deleteField(),actualizado:serverTimestamp()}));await b.commit();avance(Math.min(i+400,ids.length))}
}
// Índice público: con la cédula exacta se llega al expediente. No se puede listar.
export const indexar=(b,cedula,id)=>b.set(doc(db,'requisitos_cedulas',cedula),{ids:arrayUnion(id)},{merge:true});
export async function porCedula(cedula){
  const s=await getDocFromServer(doc(db,'requisitos_cedulas',cedula));let ids=s.exists()?s.data().ids:[];
  // Sin índice todavía: se deduce el expediente desde la lista de EstuTit, de donde se importó.
  if(!ids.length){const p=await getDocFromServer(doc(db,'estutit_encuesta_perfiles',cedula));if(p.exists()&&limpio(p.data().carrera))ids=[await idExpediente(cedula,p.data().carrera,limpio(p.data().periodo)||'Sin período')]}
  return (await Promise.all(ids.map(expediente))).filter(Boolean);
}
