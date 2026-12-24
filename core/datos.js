import {db,doc,collection,query,where,orderBy,limit,startAfter,getDocsFromServer,getDocFromServer,writeBatch,updateDoc,deleteField,arrayUnion,serverTimestamp,setDoc} from './firebase.js';
import {requisito,areaLista,faltantesParaCarpeta} from './catalogo.js';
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
// Cómo queda un expediente tras el cambio, o el motivo por el que no se puede.
export function siguiente(r,c,rol,nuevo){
  const q=structuredClone(r.requisitos),x=q[c.codigo]={...(c.doble&&{area:'Sin verificar'}),secretaria:'Sin verificar',...q[c.codigo]},antes=x[rol];
  if(rol==='secretaria'&&nuevo==='Aprobado'){
    if(c.doble&&!areaLista(r,c))return {error:'Primero debe aprobar el área responsable.'};
    if(c.codigo==='C'){const f=faltantesParaCarpeta(r);if(f.length)return {error:'La carpeta se aprueba al final. Faltan: '+f.map(y=>y.nombre).join(', ')+'.'}}
  }
  x[rol]=nuevo;if(rol==='area'&&(x.secretaria==='Rechazado'||x.secretaria==='Aprobado'&&antes!==nuevo))x.secretaria='Pendiente';
  if(c.codigo!=='C'&&q.C.secretaria==='Aprobado'&&x.secretaria!=='Aprobado')q.C={secretaria:'Pendiente'};
  return {antes,r:{...r,requisitos:q}};
}
// Guarda el mismo cambio para uno o muchos con un solo historial: una escritura por estudiante más una por grupo.
export async function cambiarLote(cuenta,filas,codigo,rol,nuevo,texto='',avance=()=>{}){
  const c=requisito(codigo);texto=texto.trim();if(nuevo==='Rechazado'&&!texto)throw Error('Escribe el motivo.');
  const hechos=[],tam=texto?200:400;
  const escribir=async lote=>{
    const xs=lote.map(r=>siguiente(r,c,rol,nuevo));if(xs.length===1&&xs[0].error)throw Error(xs[0].error);
    const ok=xs.filter(x=>!x.error);if(!ok.length)return [];
    const b=writeBatch(db),h=doc(collection(db,'requisitos_historial')),t=serverTimestamp();
    for(const {r} of ok){
      b.update(doc(db,'requisitos_expedientes',r.id),{['requisitos.'+codigo]:r.requisitos[codigo],'requisitos.C':r.requisitos.C,ultimo:{codigo,rol,hist:h.id},['tocado.'+c.area]:t,'tocado.secretaria':t,actualizado:t});
      if(texto)b.set(doc(db,'requisitos_notas',r.id+'_'+codigo+'_'+rol),{texto,usuario:cuenta.usuario,fecha:t});
    }
    b.set(h,{expedientes:ok.map(x=>x.r.id),antes:Object.fromEntries(ok.map(x=>[x.r.id,x.antes])),codigo,rol,nuevo,observacion:texto,usuario:cuenta.usuario,nombre:cuenta.nombre,fecha:t});
    await b.commit();return ok.map(x=>({...x.r,antes:x.antes}));
  };
  for(let i=0;i<filas.length;i+=tam){
    let lote=filas.slice(i,i+tam);
    try{hechos.push(...await escribir(lote))}
    catch(e){
      if(e.code!=='permission-denied')throw Object.assign(e,{hechos});
      // Alguien pudo cambiar un expediente mientras tanto: se releen y se intenta una vez más.
      const yo=await getDocFromServer(doc(db,'requisitos_cuentas',cuenta.id));if(!yo.data()?.activo)throw Object.assign(e,{hechos});
      lote=(await Promise.all(lote.map(r=>expediente(r.id)))).filter(Boolean);try{hechos.push(...await escribir(lote))}catch(x){throw Object.assign(x,{hechos})}
    }
    avance(hechos.length);
  }
  return hechos;
}
// Planes de titulación. Las áreas ven juntos todos los que están en revisión.
export async function planes(){
  const s=await getDocFromServer(doc(db,'requisitos_config','planes'));if(s.exists())return s.data().lista;
  const v=await getDocFromServer(doc(db,'requisitos_config','proceso')).catch(()=>null);return v?.exists()?v.data().periodos.map(nombre=>({nombre,activo:nombre===v.data().activo})):[];
}
// Cambia el nombre de carreras en toda la base. mapa: {nombreActual: nombreOficial}. Se puede repetir si se interrumpe.
export async function renombrarCarreras(mapa,filas,listasActuales,avance=()=>{}){
  const cambia=filas.filter(r=>mapa[r.carrera]),nuevo=v=>mapa[v]||v;
  for(let i=0;i<cambia.length;i+=400){const b=writeBatch(db),t=serverTimestamp();cambia.slice(i,i+400).forEach(r=>b.update(doc(db,'requisitos_expedientes',r.id),{carrera:mapa[r.carrera],'tocado.lista':t,actualizado:t}));await b.commit();avance(Math.min(i+400,cambia.length),cambia.length)}
  for(const d of (await getDocsFromServer(query(collection(db,'requisitos_cuentas'),where('rol','==','coordinador')))).docs)if(d.data().carreras.some(c=>mapa[c]))await updateDoc(doc(db,'requisitos_cuentas',d.id),{carreras:[...new Set(d.data().carreras.map(nuevo))]});
  for(const col of ['requisitos_registros','requisitos_cursos'])for(const c of Object.keys(mapa))for(const d of (await getDocsFromServer(query(collection(db,col),where('carrera','==',c)))).docs)await updateDoc(doc(db,col,d.id),{carrera:mapa[c]});
  const l={...listasActuales,carreras:[...new Set(listasActuales.carreras.map(nuevo))].sort((a,b)=>norm(a)<norm(b)?-1:1)};await guardarListas(l);return {cambiados:cambia.length,listas:l};
}
export const guardarPlanes=lista=>setDoc(doc(db,'requisitos_config','planes'),{lista:lista.map(({nombre,activo})=>({nombre,activo}))});
export async function marcarPlan(ids,plan,avance=()=>{}){
  for(let i=0;i<ids.length;i+=400){const b=writeBatch(db),t=serverTimestamp();ids.slice(i,i+400).forEach(id=>b.update(doc(db,'requisitos_expedientes',id),{proceso:plan||deleteField(),'tocado.lista':t,actualizado:t}));await b.commit();avance(Math.min(i+400,ids.length))}
}
// Índice público: con la cédula exacta se llega al expediente. No se puede listar.
export const indexar=(b,cedula,id)=>b.set(doc(db,'requisitos_cedulas',cedula),{ids:arrayUnion(id)},{merge:true});
export async function porCedula(cedula){
  const s=await getDocFromServer(doc(db,'requisitos_cedulas',cedula));let ids=s.exists()?s.data().ids:[];
  // Sin índice todavía: se deduce el expediente desde la lista de EstuTit, de donde se importó.
  if(!ids.length){const p=await getDocFromServer(doc(db,'estutit_encuesta_perfiles',cedula));if(p.exists()&&limpio(p.data().carrera))ids=[await idExpediente(cedula,p.data().carrera,limpio(p.data().periodo)||'Sin período')]}
  return (await Promise.all(ids.map(expediente))).filter(Boolean);
}
