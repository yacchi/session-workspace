# Migrar desde AWS Extend Switch Roles

Session Workspace lee tal cual tu configuración de AWS Extend Switch Roles (AESR). Usa el mismo formato INI que el archivo de configuración compartido de AWS (`~/.aws/config`), que Session Workspace también lee.

1. En las opciones de AESR, copia toda tu configuración.
2. [Instala Session Workspace](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf) y abre su página de configuración.
3. Abre **Archivo de configuración**, pega la configuración y pulsa **Activar configuración**.
4. Abre **Configuración efectiva** para comprobar que están todos los perfiles y que se pueden abrir.

Las claves estándar de AESR conservan su significado: `aws_account_id`, `role_name`, `role_arn`, `source_profile`, `target_role_name`, `color`, `region`, `image` y `role_name_display`.

## Qué cambia

- Cada perfil se abre como su propia sesión de la Console mediante la multisesión de AWS, así que varias cuentas siguen abiertas a la vez. Con **Agrupar las pestañas de la Consola por cuenta** activado, las pestañas de cada cuenta van en su propio grupo de pestañas. Producción y desarrollo abiertos a la vez, diferenciados por el grupo de pestañas y el color del encabezado
- Otro rol de la misma cuenta se abre junto al que estás usando o en su lugar; el popup te pregunta cuál prefieres. Abrir otro rol de la misma cuenta junto al actual
- Cuando una sesión caduca, la página muestra el botón **Reanudar este rol**, que devuelve la misma página. Reanudar una página caducada con su botón
- Además del INI pegado, los perfiles pueden venir de [IAM Identity Center, S3, un servicio local o proyectos de AWS](https://yacchi.github.io/session-workspace/es/providers.html).
- Las etiquetas y un script dan forma al popup. Consulta [Dar forma a la lista](https://yacchi.github.io/session-workspace/es/customize.html).
- La sincronización es opcional: los ajustes se quedan en este dispositivo salvo que actives la sincronización de Chrome en **Sincronización de la configuración**.

Puedes tener instaladas las dos extensiones a la vez mientras la pruebas.
