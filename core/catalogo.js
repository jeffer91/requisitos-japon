// Catálogo único de requisitos. [código, nombre, etapa, área responsable, doble validación]
export const requisitos=[
['COM','Carta de compromiso','Inicial','titulacion',true],
['MC','Malla curricular completa','Académica','academico',true],
['PPP','Prácticas preprofesionales','Académica','practicas',true],
['BC','Vinculación con la sociedad','Académica','vinculacion',true],
['ING','Inglés','Académica','ingles',true],
['EJ','Ejes transversales','Académica','ejes',true],
['DEP','Eje de deportes','Académica','deportes',true],
['TIT','Aprobación de titulación','Titulación','titulacion',true],
['AL','Acta de libro','Cierre','biblioteca',true],
['EM','Examen médico','Cierre','medico',true],
['CNA','Certificado de no adeudar','Cierre','financiero',true],
['C','Carpeta documental','Validación final','secretaria',false]
].map(([codigo,nombre,etapa,area,doble],i)=>({codigo,sigla:codigo==='BC'?'VC':codigo,nombre,etapa,area,doble,orden:i+1})); // BC se muestra como VC; el código interno no cambia
export const estados=['Sin verificar','Pendiente','Aprobado','Rechazado'];
export const estadosArea=[...estados,'No aplica'];
export const modalidades=['Proyecto Experimental','Artículo Científico','Examen Complexivo'];
export const areas={practicas:'Prácticas',vinculacion:'Vinculación',ingles:'Inglés',academico:'Académico',ejes:'Ejes transversales',deportes:'Deportes',biblioteca:'Biblioteca',medico:'Área Médica',financiero:'Financiero',titulacion:'Titulación',secretaria:'Secretaría'};
export const requisito=codigo=>requisitos.find(c=>c.codigo===codigo);
// AD (Actualización de datos) ya no se usa, pero sigue en los datos para no romper los expedientes existentes.
// Todo expediente nace con sus requisitos "Sin verificar": permite filtrar y contar en el servidor.
export function requisitosIniciales(){return Object.fromEntries([{codigo:'AD'},...requisitos].map(c=>[c.codigo,c.doble?{area:'Sin verificar',secretaria:'Sin verificar'}:{secretaria:'Sin verificar'}]))}
export function estadoDe(r,codigo,rol){return r.requisitos?.[codigo]?.[rol]||'Sin verificar'}
// «No aplica» cuenta como cumplido por el área; Secretaría lo confirma igual.
export const areaLista=(r,c)=>['Aprobado','No aplica'].includes(estadoDe(r,c.codigo,'area'));
export function completo(r,c){return estadoDe(r,c.codigo,'secretaria')==='Aprobado'&&(!c.doble||areaLista(r,c))}
// Situación de un requisito en una sola palabra, uniendo área y Secretaría.
export const situaciones={completo:['✓','Completo'],secretaria:['½','Pendiente de revisión por Secretaría'],pendiente:['…','Pendiente'],rechazado:['✕','Rechazado'],sin:['–','Sin verificar']};
export function situacion(r,c){
  const s=estadoDe(r,c.codigo,'secretaria'),a=c.doble?estadoDe(r,c.codigo,'area'):s;
  return completo(r,c)?'completo':s==='Rechazado'||a==='Rechazado'?'rechazado':c.doble&&areaLista(r,c)?'secretaria':a==='Pendiente'?'pendiente':'sin';
}
// Aprobado por el área y aún sin decisión de Secretaría.
export const porRevisar=(r,c)=>c.doble&&areaLista(r,c)&&['Sin verificar','Pendiente'].includes(estadoDe(r,c.codigo,'secretaria'));
export const textoSecretaria=(r,c)=>porRevisar(r,c)?'Pendiente de revisión':estadoDe(r,c.codigo,'secretaria');
export function faltantesParaCarpeta(r){return requisitos.filter(c=>c.codigo!=='C'&&!completo(r,c))}
