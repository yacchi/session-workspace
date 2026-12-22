# Session Workspace for AWS

Una extensión de Chrome para cambiar de rol de AWS en la AWS Console y mantener varias sesiones de la Console abiertas a la vez.

**Solo para la multisesión de la AWS Console.** La extensión abre cada rol como su propia sesión mediante la multisesión de AWS, así que la multisesión debe estar activada en la AWS Console. Si está desactivada, no se puede cambiar de rol y la extensión no tiene nada que ofrecer. Consulta [Primeros pasos](https://yacchi.github.io/session-workspace/es/getting-started.html#multi-session).

[Añadir a Chrome](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf) [Primeros pasos](https://yacchi.github.io/session-workspace/es/getting-started.html)

Popup de la extensión con los roles de AWS disponibles

## Resumen

- Carga perfiles desde IAM Identity Center, un objeto de S3, un servicio local en `127.0.0.1`, proyectos de AWS con Builder ID o una configuración pegada. Puedes pegar tal cual tu archivo de configuración compartido de AWS (`~/.aws/config`) o una configuración de AESR.
- Abre cada perfil como su propia sesión de la AWS Console mediante la multisesión de AWS, así que puedes tener producción y desarrollo abiertos al mismo tiempo. El encabezado de la Console toma el color del perfil y, con **Agrupar las pestañas de la Consola por cuenta** activado, las pestañas de cada cuenta van en su propio grupo de pestañas. Producción y desarrollo abiertos a la vez, diferenciados por el grupo de pestañas y el color del encabezado
- Abre otro rol de la misma cuenta junto al que estás usando o en su lugar. El popup te pregunta cuál prefieres. Abrir otro rol de la misma cuenta junto al actual
- Cuando una sesión caduca, la página muestra el botón **Reanudar este rol**. Al pulsarlo, vuelve la misma página con una sesión nueva. La extensión no hace nada hasta que lo pulsas. Reanudar una página caducada con su botón
- En el selector de sesiones de AWS, cada sesión muestra arriba el nombre de su perfil. AWS solo las lista por número de cuenta y rol, así que el nombre te dice cuál es cuál. Nombres de perfil en las tarjetas del selector de sesiones de AWS
- Sigue automáticamente las cadenas de roles de `source_profile`.
- Usa etiquetas, búsqueda y un script corto para controlar qué perfiles aparecen en el popup, con sus nombres y colores.
- Opcionalmente deja que un agente de IA redacte tu configuración y tu script; no cambia nada hasta que lo adoptas.

Filtrar por etiqueta y buscar

## Documentación

- [Primeros pasos](https://yacchi.github.io/session-workspace/es/getting-started.html): instalar la extensión y abrir tu primer rol
- [Providers](https://yacchi.github.io/session-workspace/es/providers.html): cargar perfiles desde IAM Identity Center, S3, un servicio local o proyectos de AWS
- [Personalizar la lista](https://yacchi.github.io/session-workspace/es/customize.html): etiquetas, el script y los controles del popup
- [Configurar con un agente de IA](https://yacchi.github.io/session-workspace/es/ai.html)
- [Solución de problemas y preguntas frecuentes](https://yacchi.github.io/session-workspace/es/help.html): qué hacer cuando algo deja de funcionar, y preguntas frecuentes
- [Migrar desde AESR](https://yacchi.github.io/session-workspace/es/aesr.html)
- [Privacidad](https://yacchi.github.io/session-workspace/es/privacy.html)

## Privacidad

La extensión no tiene servidor propio y no envía datos al autor ni a servicios de analítica o publicidad. Solo se conecta a AWS, al bucket de S3 o al servicio local que configures, y a 127.0.0.1. No se almacenan credenciales de rol ni secretos de larga duración. Los detalles están en la [política de privacidad](https://yacchi.github.io/session-workspace/es/privacy.html), y el código fuente está en [GitHub](https://github.com/yacchi/session-workspace).
