// Vista de solo lectura. Recibe las operaciones de datos del portal administrador.
import {norm,cedula} from './texto.js';
import {requisitos,requisito,areas,estadoDe,completo,textoSecretaria} from './catalogo.js';
import {h,boton,campo,tabla,etiqueta,fecha,mensaje} from './ui.js';

export function buscarFichas(lista,texto){
  const t=norm(texto);
  if(!t)return [];
  const esCedula=/^[\d\s.-]+$/.test(t);
  const digitos=esCedula?t.replace(/[\s.-]/g,''):null;
  const c=esCedula?cedula(t):null;
  if(esCedula&&!digitos)return [];
  const palabras=t.split(' ');
  return lista.filter(r=>esCedula
    ? (String(r.cedula).startsWith(digitos)||r.cedula===c)
    : palabras.every(p=>norm(r.nombre).includes(p)||String(r.cedula).startsWith(p)));
}
// Compara números aunque tengan espacios, guiones, +593 o el cero inicial local.
export function telefonoComparable(valor){
  let n=String(valor??'').replace(/\D/g,'');
  if(/^\+\s*593/.test(String(valor??'').trim())||n.startsWith('5939')||n.startsWith('59309'))n=n.slice(3);
  if(n.startsWith('0'))n=n.slice(1);
  return n;
}
export function buscarCelulares(lista,texto,contactos){
  if(!/^[+\d\s().-]+$/.test(texto))return [];
  const n=telefonoComparable(texto);
  if(!n)return [];
  return lista.filter(r=>telefonoComparable(contactos.get(r.id)).startsWith(n)).map(r=>({...r,celularEncontrado:contactos.get(r.id)}));
}
export function unirCoincidencias(base,celulares){
  const xs=new Map(base.map(r=>[r.id,r]));
  for(const r of celulares)xs.set(r.id,{...xs.get(r.id),...r});
  return [...xs.values()];
}
export function ordenarHistorial(listas,id){
  const xs=new Map();
  for(const l of listas)for(const x of l){
    if(x.expediente!==id&&!x.expedientes?.includes(id))continue;
    xs.set(x.id,{...x,anterior:x.antes?x.antes[id]:x.anterior});
  }
  return [...xs.values()].sort((a,b)=>(b.fecha?.toMillis?.()??0)-(a.fecha?.toMillis?.()??0));
}
export const rolesNotas=requisitos.flatMap(q=>(q.doble?['area','secretaria']:['secretaria']).map(rol=>({q,rol})));
// AD ya no se contabiliza como requisito, pero sus notas históricas pueden existir.
const notasConsultables=[...rolesNotas,{q:{codigo:'AD',nombre:'Actualización de datos (anterior)',area:'secretaria'},rol:'secretaria'}];
const dato=v=>v===undefined||v===null||v===''?'Sin registrar':String(v);
const momento=t=>fecha(t)||'Sin registrar';
const item=(n,v)=>h('div',{},h('dt',{},n),h('dd',{},dato(v)));
const detalle=(titulo,items)=>h('div',{className:'ficha-bloque'},h('h3',{},titulo),h('dl',{className:'ficha-datos'},items.map(([n,v])=>item(n,v))));
const nombreCambio=x=>requisito(x.codigo)?.nombre||({MODALIDAD:'Modalidad de titulación',MATRIZ:'Importación de matriz',AD:'Actualización de datos'}[x.codigo])||dato(x.codigo);
const quien=(nombre,usuario)=>[nombre,usuario].filter(Boolean).join(' · ')||'Sin registrar';
const error=e=>h('p',{className:'tenue',role:'alert'},'No se pudo consultar. '+mensaje(e));

export function vistaFicha(nodo,api){
  const raiz=h('div',{className:'ficha-estudiante'}),t=h('input',{
    type:'search',placeholder:'Nombre, apellido, cédula o celular',autocomplete:'off',
    role:'combobox','aria-autocomplete':'list','aria-expanded':'false','aria-controls':'ficha-opciones'
  });
  const opciones=h('div',{id:'ficha-opciones',role:'listbox','aria-label':'Expedientes encontrados'});
  const aviso=h('div',{className:'ficha-busqueda-aviso',role:'status','aria-live':'polite'});
  const mas=h('button',{type:'button',className:'ficha-mas',hidden:true},'Mostrar más coincidencias');
  const resultados=h('div',{className:'ficha-sugerencias',hidden:true},aviso,opciones,mas);
  const contenido=h('div',{role:'region',ariaLabel:'Ficha del estudiante'});
  const f=h('form',{className:'ficha-busqueda'},h('div',{className:'ficha-buscador'},campo('Buscar estudiante',t),resultados));
  let turno=0,busqueda=0,temporizador,coincidencias=[],visibles=20,activo=-1,preparacion=null,ultimaActualizacion=0;
  let avisoCelular='';
  const vigente=n=>raiz.isConnected&&n===turno;
  const estado=texto=>h('p',{className:'tenue',role:'status'},texto);
  function abrirResultados(){
    resultados.hidden=false;t.setAttribute('aria-expanded','true');
  }
  function cerrarResultados(){
    clearTimeout(temporizador);busqueda++;coincidencias=[];activo=-1;visibles=20;
    avisoCelular='';resultados.hidden=true;t.setAttribute('aria-expanded','false');t.removeAttribute('aria-activedescendant');
    opciones.replaceChildren();aviso.replaceChildren();mas.hidden=true;
  }
  // Refresca la copia cifrada una sola vez por intervalo, no por cada tecla.
  async function preparar(){
    if(preparacion)return preparacion;
    if(Date.now()-ultimaActualizacion<60000){await api.autorizar();return}
    preparacion=(async()=>{
      await api.autorizar();await api.actualizar();await api.autorizar();
      ultimaActualizacion=Date.now();
    })();
    try{await preparacion}finally{preparacion=null}
  }
  function seleccionar(r){
    t.value=r.nombre;cerrarResultados();consultar(r.id);
  }
  function activar(i){
    const nodos=[...opciones.children];
    activo=i>=0&&i<nodos.length?i:-1;
    nodos.forEach((el,j)=>el.setAttribute('aria-selected',String(j===activo)));
    if(activo<0)t.removeAttribute('aria-activedescendant');
    else{
      t.setAttribute('aria-activedescendant',nodos[activo].id);
      nodos[activo].scrollIntoView({block:'nearest'});
    }
  }
  function pintar(){
    opciones.replaceChildren(...coincidencias.slice(0,visibles).map((r,i)=>{
      const el=h('div',{id:'ficha-opcion-'+i,role:'option','aria-selected':'false',className:'ficha-opcion'},
        h('strong',{},dato(r.nombre)),
        h('span',{},[r.cedula,r.carrera,r.periodo,r.sede,r.celularEncontrado&&'Cel.: '+r.celularEncontrado].filter(Boolean).join(' · ')));
      el.onmousedown=e=>e.preventDefault();
      el.onclick=()=>seleccionar(r);
      return el;
    }));
    aviso.textContent=(coincidencias.length?coincidencias.length+' expediente'+(coincidencias.length===1?' encontrado':'s encontrados'):avisoCelular?'':'No se encontraron coincidencias.')+(avisoCelular?(coincidencias.length?' · ':'')+avisoCelular:'');
    mas.hidden=coincidencias.length<=visibles;
    activar(activo);
  }
  mas.onmousedown=e=>e.preventDefault();
  mas.onclick=()=>{visibles+=20;pintar()};
  async function consultar(id){
    const n=++turno;
    contenido.replaceChildren(estado('Consultando expediente…'));
    try{
      await api.autorizar();
      const r=await api.leerExpediente(id);
      if(!vigente(n))return;
      if(!r){contenido.replaceChildren(estado('El expediente ya no existe. Vuelve a buscar.'));return}
      const [contacto,notas,historico,registros]=await Promise.allSettled([
        api.leerContacto(id),
        Promise.all(notasConsultables.map(async ({q,rol})=>({q,rol,nota:await api.leerNota(id,q.codigo,rol)}))),
        api.leerHistorial(id),
        api.leerRegistros(r.cedula)
      ]);
      await api.autorizar();
      if(!vigente(n))return;
      const c=contacto.status==='fulfilled'?contacto.value:null;
      const tot=requisitos.filter(q=>completo(r,q)).length;
      const obs=notas.status==='fulfilled'?notas.value.filter(x=>x.nota?.texto):[];
      const hist=historico.status==='fulfilled'?historico.value:[];
      const qr=registros.status==='fulfilled'?registros.value.filter(x=>norm(x.carrera)===norm(r.carrera)&&norm(x.periodo)===norm(r.periodo)):[];
      const encabezado=h('div',{className:'ficha-cabecera'},h('div',{},h('h2',{},dato(r.nombre)),h('p',{className:'tenue'},dato(r.cedula)+' · '+dato(r.carrera)+' · '+dato(r.periodo))),boton('Actualizar ficha',()=>consultar(id)));
      contenido.replaceChildren(encabezado,
        detalle('Datos personales y de contacto',[['Cédula',r.cedula],['Nombre completo',r.nombre],['Correo registrado',contacto.status==='rejected'?'No disponible':c?.correo],['Celular registrado',contacto.status==='rejected'?'No disponible':c?.celular]]),
        contacto.status==='rejected'?error(contacto.reason):null,
        detalle('Información académica y de titulación',[['Carrera',r.carrera],['Período',r.periodo],['Sede',r.sede],['Modalidad de estudios',r.modalidad],['Plan de titulación',r.proceso],['Modalidad de titulación',r.modalidadTitulacion],['Estado de inscripción',r.inscripcion?.estado],['Fecha de inscripción',momento(r.inscripcion?.fecha)],['Última actualización',momento(r.actualizado)]]),
        h('div',{className:'ficha-bloque'},h('h3',{},'Cumplimiento de requisitos'),h('p',{className:'ficha-avance'},h('strong',{},tot+' de '+requisitos.length+' completos'),h('span',{},Math.round(tot*100/requisitos.length)+' %')),h('progress',{max:requisitos.length,value:tot,ariaLabel:'Requisitos completos'}),
          tabla(['Requisito','Departamento','Estado del área','Secretaría'],requisitos.map(q=>[q.nombre,areas[q.area],q.doble?etiqueta(estadoDe(r,q.codigo,'area')):'—',etiqueta(textoSecretaria(r,q))]))),
        h('div',{className:'ficha-bloque'},h('h3',{},'Observaciones registradas'),notas.status==='rejected'?error(notas.reason):tabla(['Requisito','Responsable','Observación','Fecha','Usuario'],obs.map(({q,rol,nota})=>[q.nombre,rol==='area'?areas[q.area]:'Secretaría',nota.texto,momento(nota.fecha),dato(nota.usuario)]),'No hay observaciones registradas.')),
        h('div',{className:'ficha-bloque'},h('h3',{},'Historial de cambios'),historico.status==='rejected'?error(historico.reason):tabla(['Fecha','Requisito / acción','Responsable','Cambio','Usuario','Observación'],hist.map(x=>[momento(x.fecha),nombreCambio(x),x.rol==='area'?areas[requisito(x.codigo)?.area]||'Área':x.rol==='secretaria'?'Secretaría':'Administración',dato(x.anterior)+' → '+dato(x.nuevo),quien(x.nombre,x.usuario),x.observacion||'—']),'No hay cambios registrados.')),
        h('div',{className:'ficha-bloque'},h('h3',{},'Registros por QR del expediente'),registros.status==='rejected'?error(registros.reason):tabla(['Fecha','Estado','Revisado por','Fecha de revisión'],qr.map(x=>[momento(x.fecha),etiqueta(dato(x.estado)),dato(x.revisadoPor),momento(x.revisado)]),'No hay registros QR para esta carrera y período.')));
      encabezado.scrollIntoView({block:'start'});
    }catch(e){if(vigente(n)){cerrarResultados();contenido.replaceChildren(error(e))}}
  }
  async function buscar(n){
    if(!raiz.isConnected||n!==busqueda)return;
    const texto=t.value.trim();
    if(norm(texto).length<2)return;
    abrirResultados();aviso.textContent='Buscando…';
    try{
      await preparar();
      if(!raiz.isConnected||n!==busqueda)return;
      const lista=api.lista();
      const directas=buscarFichas(lista,texto);
      coincidencias=directas;
      visibles=20;activo=-1;
      const digitos=texto.replace(/\D/g,'');
      const numerico=/^[+\d\s().-]+$/.test(texto);
      // Evita explorar todos los contactos por un prefijo corto o una cédula ya encontrada.
      const posibleCelular=telefonoComparable(texto).startsWith('9');
      const exacta=directas.some(r=>r.cedula===cedula(texto));
      const buscarTel=numerico&&api.buscarCelular&&digitos.length>=4;
      if(!buscarTel){pintar();return}
      avisoCelular='Buscando coincidencias por celular…';pintar();
      try{
        const resultado=await api.buscarCelular(lista,texto,{permitirExplorar:telefonoComparable(texto).length>=9&&(posibleCelular||!exacta)});
        await api.autorizar();
        if(!raiz.isConnected||n!==busqueda)return;
        const seleccionado=coincidencias[activo]?.id;
        coincidencias=unirCoincidencias(directas,buscarCelulares(lista,texto,resultado.contactos));
        activo=coincidencias.findIndex(r=>r.id===seleccionado);
        avisoCelular=resultado.pendiente&&!exacta?'Para buscar por celular, completa al menos 9 dígitos.':'';
        pintar();
      }catch(e){
        if(!raiz.isConnected||n!==busqueda)return;
        try{await api.autorizar()}catch(e){cerrarResultados();contenido.replaceChildren(error(e));return}
        avisoCelular='No se pudo completar la búsqueda por celular. '+mensaje(e);pintar();
      }
    }catch(e){
      if(raiz.isConnected&&n===busqueda){aviso.replaceChildren(error(e));opciones.replaceChildren();mas.hidden=true}
    }
  }
  function programar(inmediato=false){
    turno++;cerrarResultados();contenido.replaceChildren();
    if(norm(t.value).length<2)return;
    const n=busqueda;
    if(inmediato)buscar(n);
    else temporizador=setTimeout(()=>buscar(n),250);
  }
  t.oninput=()=>programar();
  t.onkeydown=e=>{
    if(e.key==='Escape'){e.preventDefault();cerrarResultados();return}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      if(resultados.hidden){if(norm(t.value).length>=2)programar(true);return}
      const total=opciones.children.length;if(!total)return;
      activar(activo<0?(e.key==='ArrowDown'?0:total-1):Math.max(0,Math.min(total-1,activo+(e.key==='ArrowDown'?1:-1))));
    }
  };
  f.onsubmit=e=>{
    e.preventDefault();
    if(!resultados.hidden&&activo>=0&&coincidencias[activo])seleccionar(coincidencias[activo]);
    else if(!resultados.hidden&&coincidencias.length===1)seleccionar(coincidencias[0]);
    else if(resultados.hidden)programar(true);
  };
  f.onfocusout=e=>{if(!f.contains(e.relatedTarget))cerrarResultados()};
  raiz.append(h('h2',{},'Ficha del estudiante'),f,contenido);
  nodo.replaceChildren(raiz);t.focus();
}
