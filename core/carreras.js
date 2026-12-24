// Nombres del menú «Oferta Académica» de https://itsjapon.edu.ec/ (consultado el 24-12-2026).
import {norm,canon,parecida} from './texto.js';
export const OFICIALES=['Administración','Administración de Empresas e Inteligencia de Negocios','Administración del Talento Humano','Administración Financiera','Asistencia en Educación Inclusiva','Automatización e Instrumentación','Contabilidad','Contabilidad y Tributación','Desarrollo de Software','Desarrollo e Innovación Empresarial','Educación Básica','Educación e Innovación','Educación Inicial','Electricidad','Enfermería','Enfermería Veterinaria','Entrenamiento Deportivo','Estética Integral','Gastronomía','Gestión del Talento Humano','Inteligencia Artificial','Marketing','Mecánica Automotriz','Odontología','Rehabilitación Física','Seguridad Integral','Sistemas de Información y Ciberseguridad','Transporte y Movilidad Sostenible'];
// Nombres de mallas anteriores que siguen en los títulos: se conservan, solo se unifica su escritura.
export const ANTERIORES=['Administración de Empresas','Parvularia','Turismo'];
const TODAS=[...OFICIALES,...ANTERIORES];
const POSIBLES={'educacion inclusiva':'Asistencia en Educación Inclusiva','talento humano':'Gestión del Talento Humano','contabilidad y asesoria tributaria':'Contabilidad y Tributación'};
const simple=v=>norm(v).replace(/^(tecnologia|tecnologo\/a|tecnologo|tecnologa|tecnicatura|tecnico)( superior)?( universitaria| universitario\/a| universitario)?( en| de)? /,'').replace(/ con nivel equivalente.*$/,'').replace(/[.\s]+$/,'');
// seguro: es el mismo nombre con otro prefijo, tildes o mayúsculas. Lo demás es una sugerencia que confirma una persona.
export function cotejar(nombre){
  const s=simple(nombre).replace(/^sistema de informacion/,'sistemas de informacion'),o=TODAS.find(x=>norm(x)===s);if(o)return {oficial:o,seguro:true,anterior:ANTERIORES.includes(o)};
  return {oficial:POSIBLES[s]||TODAS.find(x=>norm(x)===s.replace(/\W*(modalidad )?(en linea|online|presencial|hibrida)\W*$/,''))||parecida(s,TODAS),seguro:false};
}
// Opciones para elegir carrera: las oficiales, las de mallas anteriores y las de la base que no se reconocen.
export const opcionesCarrera=lista=>[...new Set([...TODAS,...lista.filter(x=>!cotejar(x).seguro)])].sort((a,b)=>norm(a)<norm(b)?-1:1);
export const carreraDe=(lista,v)=>{const c=cotejar(v);return c.seguro?c.oficial:canon(lista,v)};
export const claveCarrera=v=>{const c=cotejar(v);return norm(c.seguro?c.oficial:v)};
