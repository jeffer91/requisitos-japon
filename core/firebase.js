import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {initializeAuth,browserSessionPersistence} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getFirestore} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import {firebaseConfig} from './config.js';
// Nombre propio: comparte dominio con EstuTit Japón y no debe mezclar sesiones con ella.
const app=initializeApp(firebaseConfig,'requisitos-japon');
// La sesión termina al cerrar la pestaña: los portales se usan en equipos compartidos.
export const auth=initializeAuth(app,{persistence:browserSessionPersistence});
export const db=getFirestore(app);
export * from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
