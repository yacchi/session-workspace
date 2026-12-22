# Política de privacidad

Session Workspace for AWS no se conecta a ningún servidor del autor, no recopila datos para el autor y no envía datos a servicios de analítica ni de publicidad. No ejecuta código remoto: todo script que ejecuta viene incluido con la extensión, lo has escrito tú en la página de configuración, o lo ha propuesto un agente de IA que ejecutas tú y lo has adoptado ahí. Los scripts se ejecutan en una página aislada (sandbox) que no puede conectarse a ningún sitio.

## Qué datos trata

Todo esto se usa únicamente para ofrecer las funciones de la extensión.

- Para cambiar de rol, listar sesiones e iniciar sesión, la extensión usa las sesiones del navegador en la AWS Console y en el portal de acceso. No lee cookies. Con el método OIDC conserva un token de acceso que dura aproximadamente una hora, solo en la memoria de la sesión. No conserva credenciales de rol ni ningún secreto de larga duración.
- Sus content scripts leen la cuenta, el rol y la lista de sesiones que se muestran en las páginas de la AWS Console y de inicio de sesión. El permiso `tabs` se usa para encontrar las pestañas de la AWS Console y abrir sesiones en ellas.
- Los perfiles, providers, el script, las etiquetas y los ajustes los almacena Chrome en este dispositivo. Si activas la sincronización, solo el archivo de configuración y el script se guardan en Chrome Sync, que pertenece a tu cuenta de Google. El estado de inicio de sesión, las sesiones y los diagnósticos nunca se sincronizan.
- Los datos se envían solo a AWS, al bucket de S3 o al servicio local que configures y a 127.0.0.1 en tu equipo. Los hosts exactos figuran en el [README](https://github.com/yacchi/session-workspace#network-access-and-permissions).
- Los datos llegan a un servicio de IA solo cuando usas **Copiar mensaje** y lo pegas tú mismo, o ejecutas **Pedírselo a un agente de AI** con un agente que elijas. Consulta [qué se envía](https://yacchi.github.io/session-workspace/es/ai.html#what-is-sent).

El uso y la transferencia de la información recibida de las API de Chrome cumplen la [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/), incluidos los requisitos de uso limitado (Limited Use). No se venden datos, no se usan para publicidad ni para evaluar la solvencia crediticia, y no los lee ninguna persona.

## Informes de problemas {#problem-reports}

La extensión nunca envía informes por sí sola. Cuando usted envía uno desde [Informar de un problema](https://yacchi.github.io/session-workspace/es/report.html), se guardan en AWS, en la región de Tokio, lo que escribió, el informe de estado si lo pegó, su correo electrónico si lo indicó y la hora de recepción. Los informes con nombres reales se rechazan. Solo lo recibe el autor, que lo usa únicamente para investigar el problema y responderle. En la investigación puede usarse un servicio de IA, al que no se le facilita su correo electrónico. Se elimina automáticamente a los 90 días; la eliminación puede tardar unos días más en completarse. El correo de aviso al autor contiene solo el número de recepción, un resumen sin nombres (versión, códigos de error y si desea respuesta) y un enlace que deja de funcionar a los 90 días; ese correo puede conservarse más tiempo. Si quiere que se elimine antes, indíquenos el número de recepción.

## Eliminar tus datos

Desinstala la extensión. Los datos que hayas decidido sincronizar también se pueden eliminar borrando los datos de Chrome sync en tu cuenta de Google.

## Contacto

Para preguntas, usa [GitHub Issues](https://github.com/yacchi/session-workspace/issues). Informa de los problemas de seguridad mediante la [notificación privada de vulnerabilidades](https://github.com/yacchi/session-workspace/security/advisories/new).
