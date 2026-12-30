# Portafolio de Alexis Rivera · Nexo · Hito 7

## Windows 10 y PowerShell

Usa Node.js 24 LTS (24.12 o posterior). Abre PowerShell donde está package.json.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Abre http://127.0.0.1:4563/es/ o http://127.0.0.1:4563/. En una carpeta nueva sin .env y sin DEEPSEEK_API_KEY en el entorno, Nexo responde localmente. Mantén la clave sin configurar durante las pruebas. Sin configuración de Azure, Voz permanece desactivada y Chat funciona.

La estimación usa 0.30 USD por millón de tokens de entrada y 1.20 USD por millón de salida, con un presupuesto diario de 0.20 USD. Verifica las [tarifas de DeepSeek](https://api-docs.deepseek.com/quick_start/pricing) antes de activar el proveedor.

## Configurar Voz en Windows

Desde la carpeta extraída, crea el archivo privado solo si no existe. Detén Node con Ctrl+C antes de reiniciar.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad.exe .env
```

Completa localmente `AZURE_SPEECH_KEY` con una clave del recurso **nexo-portfolio-speech**, grupo **nexo-portfolio-rg**, F0. Conserva `AZURE_SPEECH_REGION=eastus` y `AZURE_SPEECH_VOICE=es-MX-JorgeMultilingualNeural`. Si quieres comprobar también las respuestas generativas, configura en privado `DEEPSEEK_API_KEY`. Con solo Azure, Nexo puede leer las respuestas locales. Guarda el archivo y ejecuta `npm.cmd start`. Las claves nunca llevan el prefijo PUBLIC_. No compartas .env ni el directorio .nexo.

Usa Edge o Chrome en http://127.0.0.1:4563/es/ o http://127.0.0.1:4563/. En otra máquina se requiere HTTPS. Pulsa **Voz → Hablar**, acepta el permiso y espera a que aparezca «Te escucho». Habla en español o inglés y deja una pausa. El micrófono se desconecta antes de la transcripción. Nexo vuelve a escuchar tras terminar de hablar. Usa **Interrumpir** para pausar, **Reactivar** para continuar y **Finalizar** para detener la sesión. Chat conserva la transcripción, las respuestas y las acciones. No incluyas datos sensibles.

El reconocimiento es por turnos, con un idioma detectado por pregunta. Se esperan hasta 8 segundos para empezar, 0.9 segundos de silencio al terminar y un máximo de 20 segundos de captura. Las respuestas de más de 2,000 caracteres se abrevian solo en voz. El cambio de idioma dentro de una misma frase depende del reconocimiento de Azure.

### Flujo y privacidad

- GET /api/nexo/voice indica disponibilidad de configuración sin validar credenciales. POST /api/nexo/recognize recibe PCM mono de 16 bits a 16 kHz y usa el SDK de Microsoft con es-MX y en-US.
- POST /api/nexo/chat valida la transcripción del turno y conserva la lógica y los límites de DeepSeek. POST /api/nexo/speak admite una sola reproducción de la respuesta creada por el servidor. El idioma de la respuesta determina el SSML y se usa la voz aprobada sin estilo adicional. Los identificadores aleatorios de turno caducan a los 60 segundos en cada fase y están asociados a la cookie de sesión.
- El servidor intermedia ambos servicios de Azure. Un token reutilizable en el navegador permitiría saltarse los contadores del servidor. La aplicación no guarda audio ni conversaciones en disco. El navegador mantiene el historial de la página y Node conserva en memoria la transcripción o la respuesta hasta su uso o expiración. Azure recibe el audio y el texto de síntesis. DeepSeek puede recibir transcripción y contexto si hay una consulta generativa.
- Se serializa el acceso a Speech. Por IP o sesión se permiten 6 solicitudes por minuto y 30 por 24 horas por modalidad, además del control HTTP común. Los límites locales por mes UTC son 16,200 segundos de reconocimiento y 450,000 unidades de síntesis, por debajo de las cuotas F0 indicadas. Se reserva la duración redondeada hacia arriba más un segundo y el tamaño en bytes UTF-8 del SSML completo para sobreestimar caracteres. Se conserva la reserva en errores y cancelaciones.
- Para ver el acumulado local ejecuta `node --env-file-if-exists=.env server/speech-usage.ts`. Los contadores de voz se depuran tras 32 días al reservar. Compara con Azure, especialmente si también usas Speech Studio, migras de equipo o el ciclo de cuota es distinto. Si ya hay uso, reduce NEXO_STT_SECONDS y NEXO_TTS_CHARACTERS antes de comenzar. El registro local no incluye consumos externos. Mantén una única base SQLite persistente y conserva su copia privada al migrar.

## Dependencias

Usa `npm.cmd ci` para reproducir el árbol de package-lock.json. SVGO 4.1.0 todavía pide versiones vulnerables de css-select y css-what. Los overrides se limitan a SVGO. Revisa si pueden retirarse cuando se actualice y comprueba el procesamiento de SVG con `npm.cmd test`. Para revisar los avisos de seguridad ejecuta `npm.cmd audit` y `npm.cmd audit --omit=dev`.

## Operación

Node sirve los recursos permitidos de dist y las rutas privadas de procesamiento descritas abajo. La compilación estática aislada carece de conexión al proveedor. Mantén privados .env, server y .nexo. El ZIP de código contiene la base privada y debe conservarse fuera del directorio público.

Los accesos rápidos navegan directamente. Servicios y Habilidades técnicas llevan a la sección Stack. Las consultas de texto y las transcripciones pasan por el mismo chat. El contexto conserva hasta ocho intercambios recientes en la página y se borra al confirmar una conversación nueva o recargar.

El límite general de solicitudes al chat usa NEXO_HTTP_PER_MINUTE (60 por defecto). Las respuestas locales no consumen la cuota de IA. NEXO_PER_MINUTE, NEXO_PER_DAY y NEXO_GLOBAL_DAY se aplican al proveedor. Los límites diarios usan UTC. SQLite registra contadores, identificadores seudónimos y consumo durante unas 48 horas, con limpieza al recibir consultas. Se reserva el coste máximo estimado antes de pedir una respuesta. Sin datos de uso se conserva la reserva. Los precios de ejemplo están pendientes de contraste y el tope local no garantiza un límite de facturación del proveedor.

Para un VPS, usa un único servicio Node con volumen persistente en NEXO_DATA_DIR, HTTPS y NEXO_ORIGIN configurado al origen externo. No se confía en cabeceras de IP del cliente. Tras un proxy los usuarios pueden compartir el límite por IP. Configura límites por visitante también en el proxy. Varias máquinas con discos independientes requieren contadores transaccionales compartidos antes de habilitar tráfico público.

## Verificación sin saldo

Después de compilar, ejecuta `npm.cmd test`. Para pruebas en navegador configura CHROMIUM_PATH con la ruta al ejecutable de Chrome. Ejecuta `node tests/voice-browser.mjs` con entrada de audio sintética y servicios simulados, `node tests/nexo-stream.mjs` y `node tests/nexo-navigation.mjs` con proveedor simulado. Para `node tests/nexo.mjs` inicia antes el sitio sin clave en el puerto 4563.

## Editar proyectos

El carrusel, el catálogo y los diálogos usan `src/data/projects.json`. `order` define la secuencia. Los proyectos de la categoría `web` aparecen en el carrusel y el catálogo, y el total se calcula desde la colección. Define `url` como `null` cuando el destino de «Visitar sitio» esté pendiente de confirmar.

La ruta `/` muestra el portafolio en inglés y `/es/` lo muestra en español. Las fichas en inglés usan el texto de `src/data/projects.en.json` y comparten los nombres, las tecnologías, los enlaces y las capturas de la colección original. Ambas rutas se generan en `dist/` y se sirven desde la misma raíz.
