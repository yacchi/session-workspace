# Configurar con un agente de IA

Desde la página de configuración puedes compartir tu configuración con una IA de dos maneras:

- **Copiar mensaje** copia un mensaje con los tipos, el script actual y la forma de tus datos de entrada. Pégalo en un chat como claude.ai y copia tú mismo la respuesta de vuelta.
- **Pedírselo a un agente de AI** copia una petición para un agente de programación como Claude Code. La petición ocupa pocas líneas: dónde están los pasos en este sitio, un valor para comprobar el programa puente y la conexión. El agente descarga el pequeño programa puente y lo ejecuta con Node.js en tu equipo. Con él, el agente puede leer tu configuración, comprobar y previsualizar un borrador, enviar un cambio y volver a obtener los providers.

Los cambios que envía la IA aparecen en la página de configuración y no surten efecto hasta que los adoptes.

## Qué se envía {#what-is-sent}

**Incluir los valores reales de la entrada** decide qué llega a la IA:

- **Desactivado**: los tipos y el número de fuentes, la forma de la configuración manual y de la efectiva, nombres de clave conocidos, el script actual tal como está escrito y tus ajustes, salvo las reglas de etiquetas, que solo se envían como recuento. No se envían nombres ni valores de perfiles.
- **Activado**: también se envían los valores reales, incluidos IDs de cuenta, nombres de rol, URL de inicio y nombres de perfil.

Todo lo que se envía se transmite al servicio de la IA.

## Dejar que la IA adopte {#let-the-ai-adopt}

Viene desactivado y solo vale para la conexión actual; nunca se guarda. Mientras está activado, la IA puede adoptar sus propios cambios en la configuración manual, los ajustes, el script y, de un provider existente, su nombre, su estado de habilitación y su identidad de obtención.

La IA nunca añade ni elimina un provider, ni cambia de dónde lee, ni toca el inicio de sesión, la sincronización o la multisesión. Eso lo cambias tú en la página de configuración.

## El puente local

- Escucha solo en 127.0.0.1 y rechaza cualquier otra cabecera Host.
- Los pasos indican al agente que compare el programa descargado con el SHA-256 de la petición y que no lo ejecute si es distinto. El texto de los pasos no se comprueba. Si no se puede abrir `github.io`, usa **Copiar mensaje**.
- La petición copiada y el `arw-connection.json` guardado contienen un secreto, y quien lo tenga puede actuar como el agente. Trátalos como una contraseña.
- La página de configuración envía ese secreto solo después de que el puente demuestre que tiene un segundo secreto de la misma petición.

## Un skill para escribir la configuración {#skill}

Para que un agente escriba archivos de configuración sin conectarlo a la página de configuración, por ejemplo una configuración de S3 para un equipo, usa el skill publicado en este sitio. Contiene los pasos y los puntos que hay que comprobar, y solo lee esta guía cuando hace falta.

```sh
# Usarlo una vez, sin instalarlo (Claude Code)
npx skills use https://yacchi.github.io/session-workspace/agent/v1/SKILL.md | claude

# Instalarlo
npx skills add https://yacchi.github.io/session-workspace/agent/v1/SKILL.md
```

- En Claude Code, una vez instalado, llámalo con `/session-workspace-config`. Claude no lo carga por su cuenta.
- `npx skills` es una herramienta de terceros que envía datos de uso anónimos. Para evitarlo, define `DISABLE_TELEMETRY=1`.
- Sin `npx`, guarda el [SKILL.md](https://yacchi.github.io/session-workspace/agent/v1/SKILL.md) como `~/.claude/skills/session-workspace-config/SKILL.md` (Claude Code) o dale la URL al agente.
