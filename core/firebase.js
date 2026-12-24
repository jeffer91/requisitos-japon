import {initializeApp,getApps} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getFirestore} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
export function conectar(config){if(config.projectId!=='japon-49890')throw Error('Proyecto incorrecto');const app=getApps()[0]||initializeApp(config);return {auth:getAuth(app),db:getFirestore(app)}}
