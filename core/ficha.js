// Vista de solo lectura. Recibe las operaciones de datos del portal administrador.
import {norm,cedula} from './texto.js';
import {requisitos,requisito,areas,estadoDe,completo,textoSecretaria} from './catalogo.js';
import {h,boton,campo,tabla,etiqueta,fecha,mensaje} from './ui.js';

export function buscarFichas(lista,texto){
  const t=norm(texto);
  if(!t)return [];
  const esCedula=/^[\d\s.-]+$/.test(t);
  const c=esCedula?cedula(t):null;
  if(esCedula&&!c)return [];
  const palabras=t.split(' ');
  return lista.filter(r=>esCedula
    ? (c.length>=9?r.cedula===c:String(r.cedula).startsWith(c))
    : palabras.every(p=>norm(r.nombre).includes(p)||String(r.cedula).startsWith(p)));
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
  const raiz=h('div',{className:'ficha-estudiante'}),t=h('input',{type:'search',placeholder:'Cédula, nombre o apellido',autocomplete:'off',required:true}),b=h('button',{type:'submit',className:'principal'},'Buscar');
  const resultados=h('div',{role:'region',ariaLabel:'Resultados de búsqueda'}),contenido=h('div',{role:'region',ariaLabel:'Ficha del estudiante'});
  const f=h('form',{className:'linea ficha-busqueda'},campo('Buscar estudiante',t),b);
  let turno=0,busqueda=0;
  const vigente=n=>raiz.isConnected&&n===turno;
  const estado=texto=>h('p',{className:'tenue',role:'status'},texto);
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
    }catch(e){if(vigente(n)){resultados.replaceChildren();contenido.replaceChildren(error(e))}}
  }
  async function buscar(){
    const texto=t.value.trim(),n=++turno,actual=++busqueda;
    contenido.replaceChildren();resultados.replaceChildren();
    if(!texto){resultados.append(estado('Escribe una cédula, nombre o apellido.'));return}
    resultados.append(estado('Buscando…'));
    try{
      await api.autorizar();
      await api.actualizar();
      await api.autorizar();
      if(!vigente(n))return;
      const xs=buscarFichas(api.lista(),texto);
      let visibles=50;
      const pintar=()=>{
        if(!raiz.isConnected||actual!==busqueda)return;
        resultados.replaceChildren(estado(xs.length+' expediente'+(xs.length===1?' encontrado':'s encontrados')),
          tabla(['Nombre','Cédula','Carrera','Período','Sede',''],xs.slice(0,visibles).map(r=>[r.nombre,r.cedula,r.carrera,r.periodo,r.sede,boton('Ver ficha',()=>consultar(r.id),'principal')]),'No se encontraron coincidencias.'),
          xs.length>visibles?boton('Ver más resultados',()=>{visibles+=50;pintar()}):null);
      };
      pintar();
      if(xs.length===1)await consultar(xs[0].id);
    }catch(e){if(vigente(n))resultados.replaceChildren(error(e))}
  }
  f.onsubmit=async e=>{e.preventDefault();b.disabled=true;try{await buscar()}finally{b.disabled=false}};
  t.oninput=()=>{turno++;busqueda++;resultados.replaceChildren();contenido.replaceChildren()};
  raiz.append(h('h2',{},'Ficha del estudiante'),f,resultados,contenido);
  nodo.replaceChildren(raiz);t.focus();
}
