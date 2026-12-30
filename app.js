import {auth,db,doc,collection,query,where,orderBy,limit,startAfter,getDocsFromServer,getDocFromServer,writeBatch,updateDoc,deleteField,serverTimestamp} from './core/firebase.js';
import {acceso} from './core/cuentas.js';
import {requisitos,requisito,situacion,situaciones,estados,estadoDe,completo,porRevisar,areaLista,estadosArea,textoSecretaria,areas,modalidades,requisitosIniciales} from './core/catalogo.js';
import {expedientes,expediente,listas,guardarListas,cambiarLote,nota,indexar,planes,guardarPlanes,renombrarCarreras,marcarPlan} from './core/datos.js';
import {sha256,norm,limpio,leerFilas,leerLista,idExpediente,nuevoCodigo,derivar,usuarioLimpio} from './core/texto.js';
import {h,boton,campo,selector,tabla,etiqueta,fecha,decir,mostrarCodigo} from './core/ui.js';
import {leerArchivo} from './core/excel.js';
import {copia} from './core/copia.js';
import {sincronizar} from './sincronia.js';
import {menu} from './core/menu.js';
import {cotejar,carreraDe,claveCarrera,opcionesCarrera} from './core/carreras.js';
import {validar} from './departamentos/validar.js';
import {vistaCursos} from './coordinacion/modulo.js';
import {vistaFicha,ordenarHistorial} from './core/ficha.js';
const nav=document.getElementById('nav'),vista=document.getElementById('vista');let cuenta,l,pl=[];
const activos=()=>pl.filter(p=>p.activo).map(p=>p.nombre);
const filas=s=>s.docs.map(d=>({id:d.id,...d.data()})),exps=()=>collection(db,'requisitos_expedientes');
const PORTALES={estudiantes:'Estudiantes',coordinacion:'Coordinación',...areas};
function portales(){vista.replaceChildren(h('h2',{},'Portales'),h('p',{},'Comparte con cada área su enlace. Tú puedes entrar a los departamentales con tu mismo código.'),tabla(['Portal','Enlace'],Object.entries(PORTALES).map(([p,n])=>{const u=new URL('./'+p+'/',import.meta.url).href;return [n,h('a',{href:u},u)]})))}

let sincronizado=false;
// Cada vista pide solo lo que cambió (normalmente 1 lectura) y trabaja sobre la copia local.
async function alDia(){
  await copia.actualizar();if(sincronizado)return;sincronizado=true;await traer(false);
}
async function traer(forzar){
  try{const x=await sincronizar(cuenta,l,{forzar,avance:t=>decir(t)});l=x.listas;if(x.creados)await copia.actualizar();
    if(x.creados||forzar)decir((x.creados?x.creados+' estudiantes traídos de Firebase.':'No hay estudiantes nuevos en Firebase.')+(x.omitidos.length?' '+x.omitidos.length+' no se trajeron porque les falta nombre o carrera: '+x.omitidos.slice(0,10).join(', '):''),x.omitidos.length?'info':'ok');else decir();
  }catch(e){if(e.code!=='permission-denied')throw e;decir('Publica las reglas nuevas en Firebase para completar la actualización.','error')}
}
// El texto busca por cédula o por cualquier parte del nombre, en cualquier orden.
function filtrar({texto='',carrera='',periodo='',lista='',cumple}){
  const p=norm(texto).split(' ').filter(Boolean);
  return copia.lista.filter(r=>(!carrera||r.carrera===carrera)&&(!periodo||r.periodo===periodo)&&(!lista||(lista==='*'?activos().includes(r.proceso):r.proceso===lista))&&p.every(x=>r.busca.includes(x)||r.cedula.startsWith(x))&&(!cumple||cumple(r)));
}
function paginado(nodo,filas,pintar,tam=50){
  let n=0;const mas=boton('Ver más',()=>sigue());const sigue=()=>{n+=tam;nodo.replaceChildren(pintar(filas.slice(0,n)));mas.hidden=n>=filas.length;nodo.append(mas)};sigue();
}
const alEscribir=(t,fn)=>{let k;t.oninput=()=>{clearTimeout(k);k=setTimeout(fn,150)}};
// Filtro de lista: '' toda la base, '*' todos los planes en revisión, o un plan.
const selLista=(v=activos().length?'*':'')=>selector([...(activos().length?[['*','Planes en revisión']]:[]),...pl.map(p=>p.nombre)],v,'Toda la base');
// Registrar o corregir la modalidad queda en el historial.
function modalidadDe(r,listo){
  const s=selector(modalidades,r.modalidadTitulacion||'','Sin elegir');s.ariaLabel='Modalidad de titulación de '+r.nombre;
  return h('div',{className:'linea'},s,boton('Guardar modalidad',async()=>{
    const antes=r.modalidadTitulacion||'';if(s.value===antes)throw Error('No hay cambios que guardar.');if(antes&&!confirm('¿Cambiar «'+antes+'» por «'+(s.value||'Sin elegir')+'»?'))return;
    const b=writeBatch(db),hi=doc(collection(db,'requisitos_historial')),t=serverTimestamp();
    b.update(doc(db,'requisitos_expedientes',r.id),{modalidadTitulacion:s.value||deleteField(),inscripcion:s.value?{estado:'Confirmada',fecha:t,por:cuenta.usuario}:deleteField(),ultimo:{codigo:'MODALIDAD',rol:'admin',hist:hi.id},actualizado:t});
    b.set(hi,{expediente:r.id,codigo:'MODALIDAD',rol:'admin',anterior:antes||'Sin elegir',nuevo:s.value||'Sin elegir',observacion:'',usuario:cuenta.usuario,nombre:cuenta.nombre,fecha:t});
    await b.commit();await copia.actualizar();await listo();decir('Modalidad guardada.','ok');
  }));
}
async function ficha(id,volver=()=>estudiantes()){
  const r=await expediente(id);if(!r)throw Error('El expediente ya no existe.');const k=await getDocFromServer(doc(db,'requisitos_contactos',id)),c=k.exists()?k.data():{};
  const cambios=requisitos.flatMap(q=>(q.doble?['area','secretaria']:['secretaria']).map(rol=>{
    const act=estadoDe(r,q.codigo,rol),s=selector(rol==='area'?estadosArea:estados,act),n=h('input',{placeholder:'Motivo u observación',maxLength:500});s.ariaLabel=q.nombre+' '+rol;if(act==='Rechazado')nota(id,q.codigo,rol).then(t=>{if(!n.value)n.value=t}).catch(()=>{});
    return [q.orden+'. '+q.nombre,rol==='area'?areas[q.area]:'Secretaría',etiqueta(rol==='secretaria'?textoSecretaria(r,q):act),h('div',{className:'linea'},s,n,boton('Guardar',async()=>{if(s.value===act&&!n.value.trim())throw Error('No hay cambios que guardar.');await cambiarLote(cuenta,[r],q.codigo,rol,s.value,n.value);await ficha(id,volver);decir('Guardado.','ok')}))]}));
  vista.replaceChildren(boton('← Volver',volver),h('h2',{},r.nombre),h('p',{},[r.cedula,r.carrera,r.periodo,r.sede,r.modalidad].join(' · ')),h('p',{className:'tenue'},(c.correo||'Sin correo')+' · '+(c.celular||'sin celular')),
    h('div',{className:'linea'},(()=>{const x=selector(pl.map(p=>p.nombre),r.proceso||'','Ningún plan');x.onchange=async()=>{try{await marcarPlan([id],x.value);await copia.actualizar();decir(x.value?'Agregado a '+x.value+'.':'Quitado del plan. Sus requisitos se conservan.','ok')}catch(e){decir(e.message,'error');await ficha(id,volver)}};return campo('Plan de titulación',x)})()),
    h('h3',{},'Modalidad de titulación'),modalidadDe(r,()=>ficha(id,volver)),
    h('h3',{},'Requisitos'),tabla(['Requisito','Valida','Estado','Cambiar'],cambios));
}


function fichaEstudiante(){
  const leer=async (col,id)=>{const d=await getDocFromServer(doc(db,col,id));return d.exists()?d.data():null};
  const consultar=async (col,cond)=>filas(await getDocsFromServer(query(collection(db,col),cond)));
  // Contactos son documentos privados: las reglas actuales solo permiten get al administrador.
  // Se consultan por lotes una única vez al necesitar una búsqueda completa por teléfono;
  // se conservan temporalmente en memoria de la vista, jamás en el almacenamiento del navegador.
  let celulares=null,leyendoCelulares=null,marcaCelulares=0;
  async function leerCelulares(lista){
    if(leyendoCelulares)return leyendoCelulares;
    if(celulares&&Date.now()-marcaCelulares<300000&&lista.every(r=>celulares.has(r.id)))return celulares;
    leyendoCelulares=(async()=>{
      const xs=new Map();
      for(let i=0;i<lista.length;i+=20){
        const lote=lista.slice(i,i+20);
        const docs=await Promise.all(lote.map(async r=>[r.id,(await leer('requisitos_contactos',r.id))?.celular||'']));
        for(const [id,cel] of docs)xs.set(id,cel);
      }
      celulares=xs;marcaCelulares=Date.now();return xs;
    })();
    try{return await leyendoCelulares}finally{leyendoCelulares=null}
  }
  vistaFicha(vista,{
    async autorizar(){
      const correo=auth.currentUser?.email;
      if(!correo||await sha256(correo)!==cuenta.id)throw Error('Vuelve a iniciar sesión como administrador.');
      const actual=await leer('requisitos_cuentas',cuenta.id);
      if(actual?.activo!==true||actual.rol!=='admin')throw Error('Tu cuenta ya no tiene acceso de administración.');
    },
    actualizar:()=>copia.actualizar(),lista:()=>copia.lista,
    leerExpediente:expediente,
    async buscarCelular(lista,texto,{permitirExplorar}){
      if(celulares&&Date.now()-marcaCelulares<300000&&lista.every(r=>celulares.has(r.id)))return {contactos:celulares};
      if(leyendoCelulares)return {contactos:await leyendoCelulares};
      if(!permitirExplorar)return {contactos:new Map(),pendiente:true};
      return {contactos:await leerCelulares(lista)};
    },
    leerContacto:id=>leer('requisitos_contactos',id),
    leerNota:(id,codigo,rol)=>leer('requisitos_notas',id+'_'+codigo+'_'+rol),
    async leerHistorial(id){
      const xs=await Promise.all([consultar('requisitos_historial',where('expediente','==',id)),consultar('requisitos_historial',where('expedientes','array-contains',id))]);
      return ordenarHistorial(xs,id);
    },
    leerRegistros:ced=>consultar('requisitos_registros',where('cedula','==',ced))
  });
}

// Panel de control: cada estudiante con sus requisitos como indicadores pequeños.
const VER={todos:['Todos'],si:['Ya lo tienen',completo],no:['No lo tienen',(r,c)=>!completo(r,c)],
  area:['Falta que apruebe el área',(r,c)=>!areaLista(r,c)],sec:['Pendientes de revisión por Secretaría',porRevisar],mal:['Rechazados',(r,c)=>situacion(r,c)==='rechazado']};
const filtroControl={texto:'',carrera:'',lista:null,req:'PPP',ver:'todos'};
function indicador(r,c){const k=situacion(r,c),[s,t]=situaciones[k];return h('span',{className:'ind '+k,title:c.nombre+': '+t,role:'img',ariaLabel:c.nombre+': '+t},h('b',{},c.sigla),h('i',{},s))}
async function estudiantes(){
  await alDia();
  const f=filtroControl;f.lista??=activos().length?'*':'';const t=h('input',{type:'search',value:f.texto,placeholder:'Cédula, nombre o apellido'}),ca=selector(l.carreras,f.carrera,'Todas'),li=selLista(f.lista),re=selector(requisitos.map(c=>[c.codigo,c.sigla+' · '+c.nombre]),f.req),ve=h('select'),resumen=h('div',{className:'resumen'}),lista=h('div'),n=h('p',{className:'tenue'});
  const fila=r=>h('div',{className:'fila'},h('div',{},h('button',{type:'button',className:'enlace',onclick:()=>ficha(r.id).catch(e=>decir(e.message,'error'))},r.nombre),h('small',{},[r.cedula,r.carrera,r.periodo].join(' · '))),h('div',{className:'inds'},requisitos.map(c=>{const i=indicador(r,c);if(c.codigo===f.req)i.classList.add('elegido');return i})),h('span',{className:'avance'},requisitos.filter(c=>completo(r,c)).length+'/'+requisitos.length));
  function ver(){
    const c=requisito(re.value),v=ve.value||f.ver;ve.replaceChildren(...Object.entries(VER).filter(([k])=>c.doble||!['area','sec'].includes(k)).map(([k,[x]])=>h('option',{value:k},x)));ve.value=[...ve.options].some(o=>o.value===v)?v:'todos';
    Object.assign(f,{texto:t.value,carrera:ca.value,lista:li.value,req:re.value,ver:ve.value});
    const base=filtrar(f),prueba=VER[f.ver][1],r=prueba?base.filter(x=>prueba(x,c)):base;
    resumen.replaceChildren(...requisitos.map(q=>{const p=base.filter(x=>porRevisar(x,q)).length,b=boton('',()=>{re.value=q.codigo;ver()});b.title=q.nombre;b.setAttribute('aria-pressed',q.codigo===f.req);if(p)b.classList.add('hay');b.append(h('b',{},q.sigla),h('span',{},base.filter(x=>completo(x,q)).length+' de '+base.length),h('small',{},p?p+' por revisar':q.doble?'':'Sin área'));return b}));
    n.textContent=c.nombre+' · '+VER[f.ver][0]+': '+r.length+' estudiantes';
    r.length?paginado(lista,r,x=>h('div',{},x.map(fila))):lista.replaceChildren(h('p',{className:'tenue'},'Ningún estudiante cumple ese filtro.'));
  }
  alEscribir(t,ver);ca.onchange=li.onchange=re.onchange=ve.onchange=ver;
  vista.replaceChildren(h('h2',{},'Estudiantes'),avisoCarreras(estudiantes),h('div',{className:'linea'},campo('Buscar',t),campo('Lista',li),campo('Carrera',ca),campo('Requisito',re),campo('Mostrar',ve)),resumen,h('div',{className:'leyenda'},Object.entries(situaciones).map(([k,[x,y]])=>h('span',{},h('span',{className:'ind '+k,'aria-hidden':'true'},h('i',{},x)),y))),n,lista,h('details',{},h('summary',{},'Opciones de datos'),boton('Traer nuevos de Firebase',async()=>{await traer(true);await estudiantes()}),boton('Volver a descargar todo',async()=>{if(!confirm('Gasta una lectura por estudiante. Úsalo solo si algo no coincide. ¿Continuar?'))return;const k=await copia.recargar();await estudiantes();decir(k+' expedientes descargados.','ok')})));ver();
}
// Planes: primero se elige el plan y después se carga su lista. Es lo único que ven las áreas.
let plan='';
async function vistaPlanes(){
  await alDia();if(!pl.some(p=>p.nombre===plan))plan='';
  const cuantos=n=>copia.lista.filter(r=>r.proceso===n).length,sal=h('div'),f=h('input',{type:'file',accept:'.xlsx,.xls,.csv'});
  const tipo=h('input',{list:'tipos',maxLength:50,placeholder:'Ej.: Plan de contingencia'}),per=h('input',{maxLength:25,placeholder:'Ej.: 2026-2 o 2.º llamado'});
  const tarjeta=p=>h('div',{className:'plan'+(p.nombre===plan?' elegido':'')},h('button',{type:'button',className:'enlace','aria-pressed':p.nombre===plan,onclick:()=>{plan=p.nombre;vistaPlanes()}},p.nombre),h('small',{},cuantos(p.nombre)+' estudiantes'),
    h('label',{className:'marca'},h('input',{type:'checkbox',checked:p.activo,onchange:async e=>{const v=e.target.checked;try{const n=pl.map(x=>x.nombre===p.nombre?{...x,activo:v}:x);await guardarPlanes(n);pl=n;decir(v?'Las áreas ya ven «'+p.nombre+'».':'Las áreas dejaron de ver «'+p.nombre+'». Nada se borra.','ok')}catch(x){e.target.checked=!v;decir(x.message,'error')}}}),'Lo ven las áreas'),cuantos(p.nombre)?'':boton('Eliminar plan',async()=>{if(!confirm('¿Eliminar «'+p.nombre+'»? No tiene estudiantes.'))return;const n=pl.filter(x=>x.nombre!==p.nombre);await guardarPlanes(n);pl=n;await vistaPlanes()},'enlace'));
  const crear=h('details',{open:!pl.length},h('summary',{},'Crear un plan'),h('datalist',{id:'tipos'},['Plan de contingencia','Titulación regular'].map(x=>h('option',{value:x}))),h('div',{className:'linea'},campo('Plan',tipo),campo('Período o llamado',per),boton('Crear plan',async()=>{
    const nombre=limpio(tipo.value+' '+per.value);if(!limpio(tipo.value))throw Error('Escribe el nombre del plan.');if(pl.some(p=>norm(p.nombre)===norm(nombre)))throw Error('Ese plan ya existe.');
    const n=[...pl,{nombre,activo:true}];await guardarPlanes(n);pl=n;plan=nombre;await vistaPlanes();decir('Plan creado. Ahora carga su lista.','ok')},'principal')));
  vista.replaceChildren(h('h2',{},'Planes de titulación'),boton('Importar matriz de cursos',matrizTitulacion,'principal'),avisoCarreras(vistaPlanes),h('h3',{},'1. Elige el plan'),h('div',{className:'planes'},pl.map(tarjeta)),crear,
    ...(plan?[h('h3',{},'2. Carga la lista de «'+plan+'»'),h('p',{className:'tenue'},'Excel con la cédula. Si trae más columnas no importa: solo se toma la lista, no los estados ni los pagos.'),h('div',{className:'linea'},campo('Archivo',f),boton('Revisar',async()=>revisar(await leerArchivo(f.files[0]),sal),'principal'),cuantos(plan)?boton('Ver la lista',()=>{Object.assign(filtroControl,{lista:plan,texto:'',carrera:'',ver:'todos'});return ir('Estudiantes')}):''),sal,agregarDeBase()]:pl.length?[h('p',{className:'tenue'},'Toca un plan para cargar o ver su lista.')]:[]));
}
function agregarDeBase(){const ca=selector(l.carreras,'','Todas las carreras');return h('details',{},h('summary',{},'O agregar estudiantes que ya están en la base'),h('div',{className:'linea'},campo('Carrera',ca),boton('Agregar',async()=>{const r=filtrar({carrera:ca.value}).filter(x=>x.proceso!==plan);if(!r.length)throw Error('Todos ya están en este plan.');if(!confirm('¿Agregar '+r.length+' estudiantes a «'+plan+'»?'))return;await alPlan(r.map(x=>x.id))})))}
async function alPlan(ids){await marcarPlan(ids,plan,k=>decir('Agregando '+k+' de '+ids.length+'…'));await vistaPlanes();decir(ids.length+' estudiantes agregados a «'+plan+'».','ok')}
function revisar(matriz,sal){
  const opciones=opcionesCarrera(l.carreras),x=leerLista(matriz,{carreras:opciones,sedes:l.sedes}),base=new Map();for(const r of copia.lista){const o=base.get(r.cedula);if(!o||r.periodo>o.periodo)base.set(r.cedula,r)} // con varios expedientes, el más reciente
  const si=x.filas.filter(q=>base.has(q.cedula)),nuevos=x.filas.filter(q=>!base.has(q.cedula)&&q.nombre),sinDatos=x.filas.filter(q=>!base.has(q.cedula)&&!q.nombre);
  const pone=si.filter(q=>base.get(q.cedula).proceso!==plan),otro=pone.filter(q=>base.get(q.cedula).proceso);
  // Una cédula válida puede ser de otra persona: se avisa si los nombres no se parecen.
  const distintos=si.filter(q=>q.nombre&&norm(q.nombre).split(' ').filter(w=>w.length>2&&base.get(q.cedula).busca.split(' ').includes(w)).length<2);
  const campos=nuevos.map(q=>{const j=cotejar(q.textoCarrera),c=selector(opciones,j.oficial||q.carrera,'Elige la carrera'),s=selector([...new Set([...l.sedes,'Sin sede'])],q.sede||'Sin sede');c.ariaLabel='Carrera de '+q.nombre;s.ariaLabel='Sede de '+q.nombre;return {q,c,s,duda:!j.seguro}});
  const total=pone.length+nuevos.length,avisos=(t,xs)=>xs.length?h('div',{className:'aviso-lista'},h('strong',{},t),h('p',{},xs.join('; '))):'';
  sal.replaceChildren(h('p',{className:'total'},h('strong',{},x.filas.length),' estudiantes en el archivo: ',pone.length+' ya están en la base, '+nuevos.length+' son nuevos'+(si.length-pone.length?' y '+(si.length-pone.length)+' ya estaban en este plan':'')+'.'),
    avisos('Repetidos en el archivo (se cuentan una vez)',x.repetidas.map(q=>'fila '+q.fila+', '+q.cedula)),avisos('Cédulas que no son válidas (no se cargan)',x.invalidas.map(q=>'fila '+q.fila+', '+q.cedula)),avisos('Sin nombre y fuera de la base (no se cargan)',sinDatos.map(q=>q.cedula)),
    avisos('El nombre no coincide con la base; revisa la cédula',distintos.map(q=>q.cedula+': '+q.nombre+' / en la base: '+base.get(q.cedula).nombre)),avisos('Pasarán a este plan desde otro',otro.map(q=>base.get(q.cedula).nombre+' ('+base.get(q.cedula).proceso+')')),
    campos.length?h('div',{},h('h3',{},'Completa los nuevos'),h('p',{className:'tenue'},'Usan los nombres oficiales del ITS Japón. Mira sobre todo los que dicen «Revisa».'),tabla(['Cédula','Nombre','En el archivo','Carrera','Sede'],campos.map(({q,c,s,duda})=>[q.cedula,q.nombre,h('div',{},q.textoCarrera||'—',duda?h('div',{},etiqueta('Revisa')):''),c,s]))):'',
    total?boton('Cargar '+total+' en «'+plan+'»',async()=>{
      const falta=campos.find(k=>!k.c.value);if(falta){falta.c.focus();throw Error('Elige la carrera de '+falta.q.nombre+'.')}
      const ids=pone.map(q=>base.get(q.cedula).id);
      if(campos.length){const per=l.periodos.at(-1)||'Sin período',ls=structuredClone(l);for(const k of campos)if(!ls.carreras.includes(k.c.value))ls.carreras.push(k.c.value);if(!ls.sedes.includes('Sin sede')&&campos.some(k=>k.s.value==='Sin sede'))ls.sedes.push('Sin sede');if(!ls.periodos.includes(per))ls.periodos.push(per);if(!ls.modalidades.includes('Sin definir'))ls.modalidades.push('Sin definir');
        const xs=campos.map(({q,c,s})=>({cedula:q.cedula,nombre:q.nombre,carrera:c.value,periodo:per,sede:s.value,modalidad:'Sin definir',correo:q.correo,celular:q.celular}));await importar(xs,ls);for(const y of xs)ids.push(await idExpediente(y.cedula,y.carrera,y.periodo))}
      await alPlan(ids);
    },'principal'):h('p',{},'No hay nadie nuevo que agregar.'));
}
// Aprobar en nombre de un área, con la misma pantalla que usa ella.
let areaElegida='practicas';
async function validarPorArea(){
  await alDia();const a=selector(Object.entries(areas),areaElegida),cuerpo=h('div'),ver=()=>{areaElegida=a.value;validar(cuerpo,{cuenta,area:a.value,planes:activos(),excel:true})};a.onchange=ver;
  vista.replaceChildren(h('div',{className:'linea'},campo('Validar como',a)),cuerpo);
  if(!activos().length){cuerpo.replaceChildren(h('p',{},'Primero crea un plan y carga su lista en «Planes».'));return}ver();
}


function modalidadCurso(t){
  const n=norm(t);
  if(/\bexamen complexivo\b/.test(n))return 'Examen Complexivo';
  if(/\bproyecto experimental\b/.test(n))return 'Proyecto Experimental';
  if(/\barticulo cientifico\b/.test(n))return 'Artículo Científico';
  if(/\bensayo\b/.test(n))return 'Ensayo';
  if(/\b(proyecto|trabajo) de integracion curricular\b/.test(n))return 'Integración Curricular';
  return '';
}
async function matrizTitulacion(){
  await alDia();
  const f=h('input',{type:'file',accept:'.xlsx,.xls,.csv'}), destino=selector(pl.map(p=>p.nombre),'','Elige el plan'), per=h('input',{placeholder:'Período académico de nuevos expedientes'}), sal=h('div');
  vista.replaceChildren(boton('← Planes',vistaPlanes),h('h2',{},'Matriz de cursos de titulación'),h('p',{},'Crea primero el plan de titulación en Planes. Solo se procesan cursos de titulación de la columna B. El período académico de expedientes existentes no cambia.'),campo('Plan / período de titulación',destino),campo('Período académico (solo nuevos)',per),campo('Excel',f),boton('Analizar matriz',async()=>{
    if(!destino.value)throw Error('Selecciona el plan de titulación.');
    const planDestino=destino.value, periodoNuevo=limpio(per.value), m=await leerArchivo(f.files[0]);
    const ix=m.findIndex(r=>norm(r[1])==='curso'&&r.some(c=>norm(c)==='identificacion'));
    if(ix<0)throw Error('No se reconoce la matriz: CURSO debe estar en B e IDENTIFICACION en el encabezado.');
    const cols=m[ix].map(x=>norm(x).replace(/[:.]/g,''));
    const col=(...names)=>cols.findIndex(x=>names.includes(x));
    const c={id:col('identificacion'),nombre:col('apellidos y nombres'),carrera:col('carrera'),sede:col('sede'),estado:col('estado de matricula'),ret:col('retirado'),par:col('paralelo'),correo:col('email institucional','correo institucional'),tel:col('telf movil','telefono movil')};
    if(Object.values(c).some(i=>i<0))throw Error('Faltan encabezados de la matriz original.');
    const grupos=new Map(), avisos=[];let omitidos=0, contingencia=0, seleccionados=0;
    for(const [i,row] of m.slice(ix+1).entries()){
      if(!row.some(x=>limpio(x)))continue;
      const curso=limpio(row[1]), mod=modalidadCurso(curso);
      if(!mod){if(/plan de conti[n]?gencia/.test(norm(curso)))contingencia++;else omitidos++;continue}
      seleccionados++;
      const val=k=>limpio(row[c[k]]), id=val('id').replace(/[\s.-]/g,'').padStart(10,'0'), nombre=val('nombre'), carrera=carreraDe(l.carreras,val('carrera'));
      if(!/^\d{10}$/.test(id)||!nombre||!carrera||!val('sede')){avisos.push('Fila '+(ix+i+2)+': datos incompletos');continue}
      if(!['','no','false','0','n'].includes(norm(val('ret')))){avisos.push('Fila '+(ix+i+2)+': retirado o estado de retiro desconocido');continue}
      const k=id+'|'+claveCarrera(carrera), x={cedula:id,nombre,carrera,sede:val('sede'),correo:val('correo'),celular:val('tel'),curso,mod,estado:val('estado'),paralelo:val('par')};
      if(!grupos.has(k))grupos.set(k,[]);grupos.get(k).push(x);
    }
    const list=[];
    for(const xs of grupos.values()){
      const x=xs[0], firmas=new Set(xs.map(y=>JSON.stringify([y.curso,y.mod,y.estado,y.paralelo])));
      if(firmas.size>1){avisos.push(x.nombre+': múltiples cursos o estados; revisar');continue}
      const matches=copia.lista.filter(y=>y.cedula===x.cedula&&claveCarrera(y.carrera)===claveCarrera(x.carrera));
      const enPlan=matches.filter(y=>y.proceso===planDestino);
      const r=enPlan.length===1?enPlan[0]:matches.length===1?matches[0]:null;
      if(matches.length&&!r||r?.proceso&&r.proceso!==planDestino||r?.modalidadTitulacion&&r.modalidadTitulacion!==x.mod){avisos.push(x.nombre+': expediente o modalidad en conflicto');continue}
      if(!r&&!periodoNuevo){avisos.push(x.nombre+': falta período académico para expediente nuevo');continue}
      if(!modalidades.includes(x.mod)){avisos.push(x.nombre+': modalidad nueva requiere revisión de catálogo y reglas');continue}
      list.push({...x,r});
    }
    const detalle=h('div');
    paginado(detalle,list,ys=>tabla(['Cédula','Estudiante','Carrera','Curso','Estado','Acción'],ys.map(x=>[x.cedula,x.nombre,x.carrera,x.curso,x.estado,x.r?'Vincular':'Crear'])));
    sal.replaceChildren(h('p',{},seleccionados+' matrículas de titulación · '+omitidos+' omitidas · '+contingencia+' contingencia por revisar · '+list.length+' estudiantes listos'),h('details',{},h('summary',{},avisos.length+' incidencias'),h('p',{},avisos.join('; '))),detalle,list.length?boton('Guardar '+list.length+' en Firebase',async()=>{
      if(!confirm('¿Guardar '+list.length+' estudiantes en '+planDestino+'? No se aprueban requisitos.'))return;
      const ls=structuredClone(l), nuevos=list.filter(x=>!x.r).map(x=>({cedula:x.cedula,nombre:x.nombre,carrera:x.carrera,periodo:periodoNuevo,sede:x.sede,modalidad:'Sin definir',correo:/^[^ @]+@[^ @]+[.][^ @]+$/.test(x.correo)?x.correo:'',celular:/^[+]?[0-9]{9,15}$/.test(x.celular)?x.celular:''}));
      for(const x of nuevos)for(const [k,key] of [['carrera','carreras'],['periodo','periodos'],['sede','sedes'],['modalidad','modalidades']])if(!ls[key].includes(x[k]))ls[key].push(x[k]);
      if(nuevos.length)await importar(nuevos,ls);
      let hechos=0;
      for(const x of list){
        const id=x.r?.id||await idExpediente(x.cedula,x.carrera,periodoNuevo), b=writeBatch(db), t=serverTimestamp(), hi=doc(collection(db,'requisitos_historial'));
        b.update(doc(db,'requisitos_expedientes',id),{proceso:planDestino,modalidadTitulacion:x.mod,inscripcion:{estado:'Confirmada',fecha:t,por:cuenta.usuario},ultimo:{codigo:'MATRIZ',rol:'admin',hist:hi.id},'tocado.lista':t,actualizado:t});
        b.set(hi,{expediente:id,codigo:'MATRIZ',rol:'admin',anterior:x.r?.modalidadTitulacion||'Sin elegir',nuevo:x.mod,observacion:('Curso: '+x.curso+' | Estado: '+x.estado+' | Paralelo: '+x.paralelo+' | Plan: '+planDestino).slice(0,500),usuario:cuenta.usuario,nombre:cuenta.nombre,fecha:t});
        await b.commit();hechos++;decir('Guardados '+hechos+' de '+list.length+'…');
      }
      await copia.actualizar();sal.replaceChildren(h('p',{},hechos+' estudiantes guardados en Firebase.'),boton('Ver plan',()=>{plan=planDestino;return vistaPlanes()}));decir('Importación terminada.','ok');
    },'principal'):'');
  },'principal'),sal);
}

function carga(){
  const f=h('input',{type:'file',accept:'.xlsx,.xls,.csv'}),sal=h('div');
  vista.replaceChildren(h('h2',{},'Cargar estudiantes a la base'),h('p',{},'Para decir quiénes se titulan, usa «Planes». Aquí solo se agregan o corrigen datos: Excel o CSV con las columnas cedula, nombre (o apellidos y nombres), carrera, periodo, sede y modalidad. Opcionales: correo y celular. El archivo no se guarda.'),campo('Archivo',f),boton('Revisar',async()=>{
    const m=await leerArchivo(f.files[0]);
    const copia=structuredClone(l),nuevas=[],x=leerFilas(m,copia,carreraDe);
    for(const k of ['carreras','periodos','sedes','modalidades'])for(const v of copia[k])if(!l[k].includes(v))nuevas.push(v);
    sal.replaceChildren(h('h3',{},x.filas.length+' filas listas, '+x.errores.length+' con errores'),x.errores.length?h('div',{},h('p',{},'Estas filas no se cargarán. Corrígelas y vuelve a subir el mismo archivo; no se duplicará nadie.'),tabla(['Fila','Cédula','Problema'],x.errores.slice(0,100).map(e=>[e.fila,e.cedula,e.motivo]))):'',nuevas.length?h('p',{},'Valores nuevos que se agregarán a las listas: '+nuevas.join(', ')+'. Si alguno está mal escrito, corrígelo antes.'):'',x.filas.length?boton('Cargar '+x.filas.length+' estudiantes',async()=>{if(!confirm('¿Cargar '+x.filas.length+' estudiantes?'))return;const n=await importar(x.filas,copia);sal.replaceChildren(h('p',{},n.creados+' creados y '+n.actualizados+' actualizados.'),boton('Ver estudiantes',()=>ir('Estudiantes')));decir('Carga terminada.','ok')},'principal'):'',tabla(['Cédula','Nombre','Carrera','Período'],x.filas.slice(0,25).map(y=>[y.cedula,y.nombre,y.carrera,y.periodo])));
  },'principal'),sal);
}
// Repetible: los existentes solo actualizan datos personales, nunca requisitos ni inscripción.
async function importar(lista,nuevas){
  await copia.actualizar();const llave=x=>x.cedula+'|'+claveCarrera(x.carrera)+'|'+norm(x.periodo),hay=new Map(copia.lista.map(r=>[llave(r),r.id]));await guardarListas(nuevas);l=nuevas;let creados=0,actualizados=0;
  for(let i=0;i<lista.length;i+=30){
    const lote=await Promise.all(lista.slice(i,i+30).map(async x=>({...x,id:hay.get(llave(x))||await idExpediente(x.cedula,x.carrera,x.periodo),existe:hay.has(llave(x))})));
    const b=writeBatch(db),ahora=serverTimestamp();
    for(const {id,existe,correo,celular,...x} of lote){indexar(b,x.cedula,id);
      const ref=doc(db,'requisitos_expedientes',id);
      if(existe){b.update(ref,{nombre:x.nombre,busca:norm(x.nombre),sede:x.sede,modalidad:x.modalidad,'tocado.lista':ahora,actualizado:ahora});actualizados++}
      else{b.set(ref,{...x,busca:norm(x.nombre),requisitos:requisitosIniciales(),habilitado:false,origen:'excel',tocado:{lista:ahora},creado:ahora,actualizado:ahora,por:cuenta.usuario});creados++}
      if(correo||celular)b.set(doc(db,'requisitos_contactos',id),{...(correo&&{correo}),...(celular&&{celular}),actualizado:ahora,por:cuenta.usuario},{merge:true});
    }
    await b.commit();decir('Cargando '+Math.min(i+30,lista.length)+' de '+lista.length+'…');
  }
  return {creados,actualizados};
}

async function inscripciones(){
  await alDia();const t=h('input',{type:'search',placeholder:'Cédula, nombre o apellido'}),ca=selector(l.carreras,'','Todas'),li=selLista(),mo=selector([['no','Sin elegir'],...modalidades],'','Todas'),sal=h('div'),n=h('p',{className:'tenue'});
  const ver=()=>{const r=filtrar({texto:t.value,carrera:ca.value,lista:li.value,cumple:x=>!mo.value||(mo.value==='no'?!x.modalidadTitulacion:x.modalidadTitulacion===mo.value)});n.textContent=r.length+' estudiantes';paginado(sal,r,x=>tabla(['Cédula','Nombre','Carrera','Modalidad de titulación'],x.map(r=>[r.cedula,r.nombre,r.carrera,modalidadDe(r,ver)])),25)};
  alEscribir(t,ver);ca.onchange=li.onchange=mo.onchange=ver;
  vista.replaceChildren(h('h2',{},'Inscripciones'),h('p',{className:'tenue'},'Registra aquí la modalidad que eligió cada estudiante. Él la verá al consultar con su cédula.'),h('div',{className:'linea'},campo('Buscar',t),campo('Lista',li),campo('Carrera',ca),campo('Modalidad',mo)),n,sal);ver();
}

async function usuarios(){
  const us=filas(await getDocsFromServer(query(collection(db,'requisitos_cuentas'),where('rol','in',['admin','area','coordinador'])))).sort((a,b)=>b.activo-a.activo||(a.nombre<b.nombre?-1:1));
  const n=h('input',{maxLength:120}),u=h('input',{maxLength:40,autocapitalize:'none',placeholder:'Ej.: mperez'}),rol=selector([['area','Departamento'],['coordinador','Coordinador de carrera'],['admin','Administrador']],'area'),ar=campo('Área',selector(Object.entries(areas),'practicas')),cs=h('select',{multiple:true,size:6},l.carreras.map(c=>h('option',{value:c},c))),cc=campo('Carreras (mantén Ctrl para elegir varias)',cs);
  const ajustar=()=>{ar.hidden=rol.value!=='area';cc.hidden=rol.value!=='coordinador'};rol.onchange=ajustar;ajustar();
  const datos=()=>rol.value==='area'?{area:ar.querySelector('select').value}:rol.value==='coordinador'?{carreras:[...cs.selectedOptions].map(o=>o.value)}:{};
  const emitir=async(d,vieja)=>{const codigo=nuevoCodigo(12),k=await derivar(d.usuario,codigo),b=writeBatch(db);b.set(doc(db,'requisitos_cuentas',k.id),{...d,activo:true,creado:serverTimestamp(),por:cuenta.usuario});if(vieja)b.update(doc(db,'requisitos_cuentas',vieja),{activo:false,actualizado:serverTimestamp()});await b.commit();await usuarios();mostrarCodigo(d.nombre,d.usuario,codigo)};
  vista.replaceChildren(h('h2',{},'Usuarios del personal'),h('details',{open:!us.some(x=>x.rol!=='admin')},h('summary',{},'Crear usuario'),campo('Nombre completo',n),campo('Usuario',u),campo('Tipo',rol),ar,cc,boton('Crear y mostrar código',async()=>{
    const d={usuario:usuarioLimpio(u.value),nombre:limpio(n.value),rol:rol.value,...datos()};if(!d.nombre||d.usuario.length<3)throw Error('Escribe el nombre y un usuario de al menos 3 letras.');if(/^\d+$/.test(d.usuario)||d.usuario==='administrador')throw Error('Ese usuario está reservado.');if(d.carreras&&!d.carreras.length)throw Error('Elige al menos una carrera.');if(us.some(x=>x.activo&&x.usuario===d.usuario))throw Error('Ese usuario ya existe.');await emitir(d);
  },'principal')),tabla(['Nombre','Usuario','Acceso','Estado',''],us.map(x=>[x.nombre,x.usuario,x.rol==='area'?areas[x.area]:x.rol==='coordinador'?x.carreras.join(', '):'Administrador',x.activo?'Activo':'Inactivo',x.id===cuenta.id||x.usuario==='administrador'||!x.activo?'':h('div',{},boton('Nuevo código',async()=>{if(!confirm('El código anterior de '+x.nombre+' dejará de funcionar. ¿Continuar?'))return;await emitir({usuario:x.usuario,nombre:x.nombre,rol:x.rol,...(x.area&&{area:x.area}),...(x.carreras&&{carreras:x.carreras})},x.id)}),boton('Desactivar',async()=>{if(!confirm('¿Quitar el acceso a '+x.nombre+'?'))return;await updateDoc(doc(db,'requisitos_cuentas',x.id),{activo:false,actualizado:serverTimestamp()});await usuarios()},'peligro'))])));
}

async function estadisticas(){
  await alDia();const ca=selector(l.carreras,'','Todas'),li=selLista(),sal=h('div');
  const ver=()=>{const r=filtrar({carrera:ca.value,lista:li.value}),N=r.length,pc=x=>N?x+' ('+Math.round(100*x/N)+' %)':'0',cu=fn=>r.filter(fn).length;
    sal.replaceChildren(h('h3',{},N+' estudiantes'),tabla(['Modalidad de titulación','Estudiantes'],[...modalidades.map(m=>[m,pc(cu(x=>x.modalidadTitulacion===m))]),['Sin elegir',pc(cu(x=>!x.modalidadTitulacion))]]),h('h3',{},'Requisitos'),tabla(['Requisito','Completos','Por revisar en Secretaría','Faltan'],requisitos.map(q=>{const k=cu(x=>completo(x,q)),p=cu(x=>porRevisar(x,q));return [q.nombre,pc(k),q.doble?p:'—',N-k-p]})))};
  ca.onchange=li.onchange=ver;vista.replaceChildren(h('h2',{},'Estadísticas'),h('div',{className:'linea'},campo('Lista',li),campo('Carrera',ca)),sal);ver();
}
const nombreDe=id=>copia.lista.find(r=>r.id===id)?.nombre||id.split('-')[0];
const aQuien=x=>{const ids=x.solo?[x.solo]:x.expedientes||[x.expediente];return ids.length===1?nombreDe(ids[0]):h('details',{},h('summary',{},ids.length+' estudiantes'),h('small',{},ids.map(nombreDe).join(', ')))};
function historial(){
  const t=h('input',{inputMode:'numeric',placeholder:'Cédula (vacío: últimos cambios)'}),sal=h('div');let cur=null;const mas=boton('Ver más',()=>ver(true));let todo=[];
  async function ver(sigue){
    const ced=t.value.trim();if(ced){const e=await expedientes({texto:ced});if(!e.filas.length||!/^\d+$/.test(ced))throw Error('No hay un estudiante con esa cédula.');todo=[];for(const x of e.filas)for(const c of [where('expediente','==',x.id),where('expedientes','array-contains',x.id)])todo.push(...filas(await getDocsFromServer(query(collection(db,'requisitos_historial'),c))).map(q=>({...q,solo:x.id})));todo.sort((a,b)=>b.fecha.toMillis()-a.fecha.toMillis());cur=null}
    else{const s=await getDocsFromServer(query(collection(db,'requisitos_historial'),orderBy('fecha','desc'),...(sigue&&cur?[startAfter(cur)]:[]),limit(50)));todo=sigue?todo.concat(filas(s)):filas(s);cur=s.docs.length===50?s.docs.at(-1):null}
    mas.hidden=!cur;sal.replaceChildren(tabla(['Fecha','Estudiante','Requisito','Cambio','Quién','Observación'],todo.map(x=>[fecha(x.fecha),aQuien(x),(requisito(x.codigo)?.sigla||x.codigo)+(x.rol==='area'?' · Área':x.rol==='secretaria'?' · Secretaría':''),(x.antes?x.solo?x.antes[x.solo]:[...new Set(Object.values(x.antes))].join(' / '):x.anterior)+' → '+x.nuevo,x.nombre+' ('+x.usuario+')',x.observacion])));
  }
  mas.hidden=true;vista.replaceChildren(h('h2',{},'Historial'),h('div',{className:'linea'},campo('Buscar por cédula',t),boton('Consultar',()=>ver(false),'principal')),sal,mas);return ver(false);
}
// Compara las carreras de la base con la oferta publicada por el instituto.
const porNormalizar=()=>copia.lista.filter(r=>{const c=cotejar(r.carrera);return c.seguro&&c.oficial!==r.carrera});
async function renombrar(mapa){const x=await renombrarCarreras(mapa,copia.lista,l,(i,t)=>decir('Actualizando '+i+' de '+t+'…'));l=x.listas;filtroControl.carrera='';await copia.actualizar();return x.cambiados}
// Aviso de un clic: solo cambia la escritura de nombres que se reconocen sin duda.
function avisoCarreras(volver){
  const r=porNormalizar();if(!r.length)return '';
  return h('div',{className:'aviso-lista'},h('strong',{},r.length+' estudiantes tienen la carrera escrita de otra forma'),h('p',{},'Por ejemplo, «'+r[0].carrera+'» pasará a «'+cotejar(r[0].carrera).oficial+'».'),boton('Normalizar carreras',async()=>{
    const m={};for(const n of new Set([...l.carreras,...copia.lista.map(x=>x.carrera)])){const c=cotejar(n);if(c.seguro&&c.oficial!==n)m[n]=c.oficial}
    const k=await renombrar(m);await volver();decir(k+' estudiantes con el nombre oficial.','ok')},'principal'),boton('Ver detalle',cotejo));
}
async function cotejo(){
  await alDia();const n=new Map();for(const r of copia.lista)n.set(r.carrera,(n.get(r.carrera)||0)+1);for(const c of l.carreras)if(!n.has(c))n.set(c,0);
  const xs=[...n].map(([nombre,cuantos])=>({nombre,cuantos,...cotejar(nombre)})).sort((a,b)=>a.seguro-b.seguro||b.cuantos-a.cuantos);
  for(const x of xs){x.s=selector(opcionesCarrera([]),x.seguro?x.oficial:'','Dejar como está');x.s.ariaLabel='Nombre oficial de '+x.nombre;x.s.onchange=()=>contar()}
  const mapa=()=>Object.fromEntries(xs.filter(x=>x.s.value&&x.s.value!==x.nombre).map(x=>[x.nombre,x.s.value])),b=boton('',async()=>{
    const m=mapa(),k=xs.filter(x=>m[x.nombre]).reduce((a,x)=>a+x.cuantos,0);if(!confirm('Se cambiará el nombre de '+Object.keys(m).length+' carreras en '+k+' estudiantes. ¿Continuar?'))return;
    const n=await renombrar(m);await cotejo();decir('Listo: '+n+' estudiantes con el nombre oficial.','ok')},'principal');
  const contar=()=>{const m=mapa(),k=xs.filter(x=>m[x.nombre]).reduce((a,x)=>a+x.cuantos,0),c=Object.keys(m).length;b.textContent='Aplicar nombres oficiales ('+c+(c===1?' carrera, ':' carreras, ')+k+' estudiantes)';b.hidden=!c};
  const estado=x=>x.seguro?(x.nombre===x.oficial?etiqueta(x.anterior?'Malla anterior':'Correcto'):etiqueta('Mismo nombre, otra escritura')):h('div',{},etiqueta('Por confirmar'),h('small',{},x.oficial?'¿Es '+x.oficial+'?':'No está en la oferta actual'));
  vista.replaceChildren(boton('← Volver',configuracion),h('h2',{},'Carreras y nombres oficiales'),h('p',{className:'tenue'},'Comparadas con la oferta académica de itsjapon.edu.ec. Las que dicen «Por confirmar» no se cambian hasta que elijas un nombre: podrían ser títulos de mallas anteriores.'),tabla(['En la base','Estudiantes','Resultado','Nombre oficial'],xs.map(x=>[x.nombre,x.cuantos,estado(x),x.s])),b);contar();
}
function configuracion(){
  const c={};for(const [k,n] of [['carreras','Carreras'],['periodos','Períodos'],['sedes','Sedes'],['modalidades','Modalidades de estudios']])c[k]=[n,h('textarea',{rows:5,value:l[k].join('\n')})];
  vista.replaceChildren(h('h2',{},'Configuración'),boton('Cotejar carreras con el ITS Japón',cotejo),h('p',{className:'tenue'},'Un valor por línea. El Excel las completa solo. Cambiar un nombre aquí no modifica a los estudiantes ya cargados.'),...Object.values(c).map(([n,t])=>campo(n,t)),h('p',{},h('a',{href:'https://console.firebase.google.com/project/japon-49890/firestore/databases/-default-/usage',target:'_blank',rel:'noopener'},'Ver el consumo de Firebase')),boton('Guardar listas',async()=>{const x={};for(const k in c){const v=c[k][1].value.split('\n').map(limpio).filter(Boolean);x[k]=v.filter((a,i)=>v.findIndex(b=>norm(a)===norm(b))===i)}await guardarListas(x);l=x;configuracion();decir('Listas guardadas.','ok')},'principal'),h('h3',{},'Requisitos'),tabla(['N.º','Requisito','Etapa','Valida'],requisitos.map(q=>[q.orden,q.nombre,q.etapa,q.doble?areas[q.area]+' y Secretaría':'Secretaría'])));
}
let ir;
acceso({nodo:document.getElementById('login'),titulo:'Acceso de administración',aceptar:c=>c.rol==='admin',async alEntrar(c,salir){
  cuenta=c;vista.hidden=false;vista.replaceChildren(h('p',{className:'tenue'},'Abriendo tus datos… La primera vez en este equipo puede tardar un poco.'));[l,pl]=await Promise.all([listas(),planes().catch(()=>[])]);await copia.abrir(c.id);
  ir=menu({nav,cuenta,salir,cargando:()=>vista.replaceChildren(h('p',{className:'tenue'},'Cargando…')),grupos:[
    ['Estudiantes',[['Estudiantes','estudiantes',estudiantes],['Ficha del estudiante','ficha',fichaEstudiante],['Planes','control',vistaPlanes],['Cargar Excel','excel',carga],['Registro por QR','qr',()=>vistaCursos(vista,cuenta)],['Inscripciones','modalidad',inscripciones]]],
    ['Seguimiento',[['Validar','inscripciones',validarPorArea],['Estadísticas','estadisticas',estadisticas],['Historial','historial',historial]]],
    ['Administración',[['Usuarios','usuarios',usuarios],['Portales','portales',portales],['Configuración','configuracion',configuracion]]]
  ]});
  await ir('Estudiantes');
}});
