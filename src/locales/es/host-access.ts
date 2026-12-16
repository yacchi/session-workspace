import type { HostAccessCopy } from "../en/host-access";

export const hostAccessCopyEs: HostAccessCopy = {
  title: "Acceso concedido",
  intro:
    "Los hosts a los que Chrome permite acceder a esta extensión. Los hosts concedidos más tarde muestran los Providers que los usan. Puedes quitar un host que ningún Provider use.",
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
    s3Object: "Obtención del archivo de configuración desde S3",
    s3RegionProbe:
      "Usado por versiones anteriores para averiguar la región de un bucket (ya no se usa)",
    sts: "Asunción de roles en una cadena de roles (STS AssumeRole)",
    stsGlobal: "STS global, usado cuando no se puede acceder al STS regional",
    portal:
      "Obtención de credenciales de rol con la sesión del portal de acceso de AWS",
    oidc: "Inicio de sesión con el método OIDC",
    ssoPortal:
      "Listado de cuentas y roles, y obtención de credenciales, con el método OIDC",
    loopback:
      "Regreso del inicio de sesión OIDC y obtención de la configuración de un Provider de servicio local",
  },
};
