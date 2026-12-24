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
export const modalidades=['Proyecto Experimental','Artículo Científico','Examen Complexivo'];
export function completo(r,c){const x=r.requisitos?.[c.codigo]||{};return x.secretaria==='Aprobado'&&(!c.doble||x.area==='Aprobado')}
