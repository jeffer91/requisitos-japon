// Genera version.json. Con --revisar falla si quedó desactualizado.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';import {createHash} from 'node:crypto';import {join} from 'node:path';
const raiz=new URL('..',import.meta.url).pathname,salida=join(raiz,'version.json');
const archivos=readdirSync(raiz,{recursive:true}).map(String).filter(f=>/\.(js|css)$/.test(f)&&!/^(vendor|pruebas|node_modules|\.git)\//.test(f)).sort();
const h=createHash('sha256');for(const f of archivos)h.update(f).update(readFileSync(join(raiz,f)));
const texto=JSON.stringify({v:h.digest('hex').slice(0,12),archivos})+'\n';
if(process.argv.includes('--revisar')){if(readFileSync(salida,'utf8')!==texto){console.error('version.json desactualizado: ejecuta npm run version');process.exit(1)}}else writeFileSync(salida,texto);
