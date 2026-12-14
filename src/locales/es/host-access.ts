import type { HostAccessCopy } from "../en/host-access";

export const hostAccessCopyEs: HostAccessCopy = {
  title: "Acceso concedido",
  intro:
    "Los hosts a los que Chrome deja acceder a esta extensión. Los hosts concedidos más tarde indican los Providers que los usan; puedes quitar un host que ningún Provider use.",
  installTime: "Concedido al instalar",
  optional: "Concedido más tarde",
  hostHeader: "Host",
  purposeHeader: "Finalidad",
  usedByHeader: "Usado por",
  unused: "Sin usar",
  remove: "Quitar",
  none: "Ninguno",
  unreadable: "No se pudo leer el acceso concedido.",
  purpose: {
    console:
      "Cambio de rol en la Consola, lectura de la lista de sesiones y funciones en las pestañas de la Consola",
    signin:
      "Inicio de sesión en la Consola (federation) y las páginas de inicio de sesión",
    sessionChooser: "El selector de sesiones de la multisesión",
    switchRole: "La página de cambio de rol",
    s3Object: "Obtención del archivo de configuración (S3)",
    s3RegionProbe:
      "Usado por versiones anteriores para averiguar la región de un bucket; ya no se usa",
    sts: "AssumeRole para cadenas de roles (STS)",
    stsGlobal:
      "Alternativa cuando el STS regional no es accesible (STS global)",
    portal:
      "Tomar prestadas credenciales de rol de la sesión del portal de acceso de AWS",
    oidc: "Inicio de sesión con el método OIDC",
    ssoPortal: "Cuentas, roles y credenciales con el método OIDC",
    loopback:
      "Captura de la redirección tras el inicio de sesión OIDC y el servicio local",
  },
};
