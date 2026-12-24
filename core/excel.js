import {h} from './ui.js';
let xlsx;export const cargarXLSX=()=>xlsx??=new Promise((ok,no)=>{const s=h('script',{src:new URL('../vendor/xlsx.full.min.js',import.meta.url).href,onload:()=>ok(globalThis.XLSX),onerror:()=>{xlsx=null;no(Error('No se pudo cargar el lector de Excel.'))}});document.head.append(s)});
// Primera hoja como matriz de textos. Acepta CSV en UTF-8 o ANSI.
export async function leerArchivo(archivo){
  if(!archivo)throw Error('Elige un archivo.');const X=await cargarXLSX(),b=await archivo.arrayBuffer();let w;
  if(/\.csv$/i.test(archivo.name)){let t;try{t=new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{t=new TextDecoder('windows-1252').decode(b)}w=X.read(t,{type:'string',raw:true})}else w=X.read(b);
  return X.utils.sheet_to_json(w.Sheets[w.SheetNames[0]],{header:1,raw:false,defval:''});
}
