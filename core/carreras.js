// Nombres del menú «Oferta Académica» de https://itsjapon.edu.ec/ (consultado el 24-12-2026).
import {norm,canon,parecida} from './texto.js';
export const OFICIALES=['Administración','Administración de Empresas e Inteligencia de Negocios','Administración del Talento Humano','Administración Financiera','Asistencia en Educación Inclusiva','Automatización e Instrumentación','Contabilidad','Contabilidad y Tributación','Desarrollo de Software','Desarrollo e Innovación Empresarial','Educación Básica','Educación e Innovación','Educación Inicial','Electricidad','Enfermería','Enfermería Veterinaria','Entrenamiento Deportivo','Estética Integral','Gastronomía','Gestión del Talento Humano','Inteligencia Artificial','Marketing','Mecánica Automotriz','Odontología','Rehabilitación Física','Seguridad Integral','Sistemas de Información y Ciberseguridad','Transporte y Movilidad Sostenible'];
// Constan en documentos institucionales anteriores, pero no en la oferta actual. Pueden ser el nombre correcto de un título antiguo.
export const ANTERIORES=['Administración de Empresas','Educación Inclusiva','Parvularia','Turismo'];
const POSIBLES={'administracion de empresas':'Administración','educacion inclusiva':'Asistencia en Educación Inclusiva','parvularia':'Educación Inicial','talento humano':'Gestión del Talento Humano','contabilidad y asesoria tributaria':'Contabilidad y Tributación'};
const simple=v=>norm(v).replace(/^(tecnologia|tecnologo|tecnologa|tecnologo\/a|tecnicatura|tecnico)( superior)?( universitaria| universitario| universitario\/a)?( en| de)? /,'').replace(/[.\s]+$/,'');
// seguro: solo cambian el prefijo, las tildes o las mayúsculas. Lo demás es una sugerencia que debe confirmar una persona.
export function cotejar(nombre){
  const s=simple(nombre).replace(/^sistema de informacion/,'sistemas de informacion'),o=OFICIALES.find(x=>norm(x)===s);if(o)return {oficial:o,seguro:true};
  const p=POSIBLES[s]||OFICIALES.find(x=>norm(x)===s.replace(/\W*(modalidad )?(en linea|online|presencial|hibrida)\W*$/,''))||parecida(s,OFICIALES);
  return {oficial:p||'',seguro:false};
}
// Para estudiantes nuevos: propone una carrera de la base, o nada si el nombre puede ser de una malla anterior.
export function proponer(lista,texto,parecidaA=''){
  const igual=lista.find(x=>claveCarrera(x)===claveCarrera(texto));return igual||(POSIBLES[simple(texto)]?'':parecidaA);
}
export const carreraDe=(lista,v)=>{const c=cotejar(v);return c.seguro?c.oficial:canon(lista,v)};
export const claveCarrera=v=>{const c=cotejar(v);return norm(c.seguro?c.oficial:v)};
