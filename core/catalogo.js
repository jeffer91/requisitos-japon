// Catálogo único de requisitos. [código, nombre, etapa, área responsable, doble validación]
export const requisitos=[
['AD','Actualización de datos','Inicial','secretaria',false],
['COM','Carta de compromiso','Inicial','titulacion',true],
['MC','Malla curricular completa','Académica','academico',true],
['PPP','Prácticas preprofesionales','Académica','practicas',true],
['BC','Vinculación con la sociedad','Académica','vinculacion',true],
['ING','Inglés','Académica','ingles',true],
['EJ','Ejes transversales','Académica','ejes',true],
['TIT','Aprobación de titulación','Titulación','titulacion',true],
['AL','Acta de libro','Cierre','biblioteca',true],
['EM','Examen médico','Cierre','medico',true],
['CNA','Certificado de no adeudar','Cierre','financiero',true],
['C','Carpeta documental','Validación final','secretaria',false]
].map(([codigo,nombre,etapa,area,doble],i)=>({codigo,nombre,etapa,area,doble,orden:i+1}));
export const estados=['Sin verificar','Pendiente','Aprobado','Rechazado'];
export const modalidades=['Proyecto Experimental','Artículo Científico','Examen Complexivo'];
export const areas={practicas:'Prácticas',vinculacion:'Vinculación',ingles:'Inglés',academico:'Académico',ejes:'Ejes transversales',biblioteca:'Biblioteca',medico:'Área Médica',financiero:'Financiero',titulacion:'Titulación',secretaria:'Secretaría'};
export const requisito=codigo=>requisitos.find(c=>c.codigo===codigo);
// Todo expediente nace con los 12 requisitos "Sin verificar": permite filtrar y contar en el servidor.
export function requisitosIniciales(){return Object.fromEntries(requisitos.map(c=>[c.codigo,c.doble?{area:'Sin verificar',secretaria:'Sin verificar'}:{secretaria:'Sin verificar'}]))}
export function estadoDe(r,codigo,rol){return r.requisitos?.[codigo]?.[rol]||'Sin verificar'}
export function completo(r,c){return estadoDe(r,c.codigo,'secretaria')==='Aprobado'&&(!c.doble||estadoDe(r,c.codigo,'area')==='Aprobado')}
export function faltantesParaCarpeta(r){return requisitos.filter(c=>c.codigo!=='C'&&!completo(r,c))}
