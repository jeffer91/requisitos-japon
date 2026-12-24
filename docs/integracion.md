# Integración pendiente de producción
Proyecto japon-49890. No desplegar reglas nuevas sin revisar las existentes de EstuTit Japón.
- Administrador: estutit_admins/{uid}, activo true, areas array con administrador.
- Departamentos: mismo esquema, areas contiene el código del portal.
- Estudiante: estutit_accesos_estudiantes/{uid}, activo true, expedienteId; expediente.estudianteUid debe coincidir con uid; habilitadoInscripcion true.
- El catálogo compartido es estático por ahora.
- Las reglas del servidor deben impedir lecturas ajenas, escalamiento de roles, modificaciones de otros requisitos, cambios de modalidad confirmada y escrituras sin auditoría. Las comprobaciones de interfaz no sustituyen reglas.
- Verificar compatibilidad del esquema de administradores existente antes de asignar permisos.
- No habilitar datos reales hasta probar usuarios sin permiso, estudiantes ajenos, concurrencia de inscripción, cambios de área y validación de Secretaría.
- Pendientes: configuración web automática, carga XLSX, filtros adicionales, edición del catálogo, depuración global y pruebas de Firebase.
