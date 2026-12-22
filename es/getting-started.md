# Primeros pasos

## 1. Instalar

Añade la extensión desde la [Chrome Web Store](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf). Requiere Chrome 127 o posterior.

Si prefieres compilarla tú, consulta el [código fuente](https://github.com/yacchi/session-workspace): `pnpm install`, `pnpm build` y después carga `dist/` desde `chrome://extensions` con **Modo de desarrollador** activado.

## 2. Activar la multisesión {#multi-session}

La extensión solo funciona con la multisesión de la AWS Console. Inicia sesión en la AWS Console, abre el menú de la cuenta en la esquina superior derecha y activa la multisesión. Activarla no cierra la sesión de nadie. A partir de entonces la Console mantiene hasta cinco sesiones en un mismo navegador.

Si la multisesión está desactivada, el popup lo indica y no se cambia ningún rol.

## 3. Añadir tus primeros perfiles

Lo más rápido es pegar la configuración que ya tienes:

1. Abre la página de configuración: haz clic derecho en el icono de la extensión y elige **Opciones**, o pulsa el icono de engranaje del popup.
2. Abre **Archivo de configuración**, pégala y pulsa **Activar configuración**.

```ini
[profile base]
aws_account_id = 111122223333

[profile dev-admin]
role_arn = arn:aws:iam::444455556666:role/Administrator
source_profile = base
color = 1d8102
sws_tags = dev
```

Puedes pegar tal cual tu archivo de configuración compartido de AWS (`~/.aws/config`): se leen las secciones `[profile …]` con `role_arn` y `source_profile`, los perfiles de inicio de sesión único de la AWS CLI con `[sso-session …]`, `sso_account_id` y `sso_role_name`, y los perfiles escritos por `aws login`. Los perfiles de inicio de sesión único se abren en cuanto conectas un [provider de IAM Identity Center](https://yacchi.github.io/session-workspace/es/providers.html#iam-identity-center). Una configuración de AESR también funciona tal cual. La extensión no usa claves de acceso, así que no pegues el archivo `~/.aws/credentials`.

Para leer perfiles desde IAM Identity Center, S3 u otra fuente, añade un [provider](https://yacchi.github.io/session-workspace/es/providers.html).

## 4. Abrir un rol

Abre el popup desde la barra de herramientas y haz clic en un perfil. Se abre como una sesión de AWS Console en su propia pestaña. Puedes buscar por perfil, rol o cuenta; el orden puede ser por nombre, por la frecuencia con que usas un perfil o por `sws_priority`.

El popup

## La página de configuración

| Sección | Qué contiene |
| --- | --- |
| General | Tema, idioma, opciones de la Console y los hosts a los que la extensión tiene permiso de acceso |
| Providers | De dónde se obtienen los perfiles |
| Archivo de configuración | La configuración que pegas o escribes (`~/.aws/config` o formato AESR) |
| Etiquetas | Reglas para las etiquetas de tus perfiles |
| Script | El JavaScript que convierte cada fuente en perfiles y da forma al popup |
| Configuración efectiva | Todos los perfiles que realmente se usan, después de todas las fuentes y del script |
| Configurar con IA | Configurar con un agente de IA |
| Sincronización de la configuración | Si los ajustes se quedan en este dispositivo o van a la sincronización de Chrome |
| Organización | Ajustes que reparte tu organización (solo aparece si hay alguno) |
| Diagnóstico | Detalles para cuando falla una obtención o un inicio de sesión, y la lista de sesiones abiertas |

La configuración efectiva
