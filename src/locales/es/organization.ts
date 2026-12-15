import type { OrganizationCopy } from "../en/organization";

export const organizationCopyEs: OrganizationCopy = {
  title: "Organización",
  experimental: "Experimental",
  intro:
    "Ajustes que distribuye el administrador de tu organización. Gratis mientras la función sea experimental.",
  notSetUp:
    "Sin configurar. Pega el código de configuración que te envió tu administrador o establécelo mediante la política del navegador.",
  setupCodeLabel: "Código de configuración",
  setupCodeContinue: "Continuar",
  fromSetup: (accountId: string, startUrl: string) =>
    `Desde la cuenta ${accountId}, leída a través de ${startUrl}`,
  fromPolicy: "Desde la política del navegador",
  status: {
    "waiting-for-sign-in":
      "Inicia sesión en el Provider para leer los ajustes de tu organización.",
    "not-assigned":
      "La cuenta de ajustes no está asignada a ti, así que sus ajustes no se leen.",
    unreadable: "No se pudieron leer los ajustes de tu organización.",
    "no-certificate":
      "Tu organización no tiene certificado, así que sus ajustes no se aplican. El Provider se mantiene.",
    "certificate-invalid":
      "El certificado de tu organización no es válido, así que sus ajustes no se aplican.",
    "certificate-expired":
      "El certificado de tu organización ha caducado, así que sus ajustes ya no se aplican.",
    "no-document": "Tu organización no ha publicado ajustes.",
    "document-invalid":
      "No se pudieron interpretar los ajustes de tu organización. No se aplicó nada.",
    "document-newer":
      "Los ajustes de tu organización necesitan una versión más reciente de esta extensión.",
    "awaiting-review":
      "Los ajustes de tu organización están esperando tu revisión.",
    applied: "Aplicado.",
  },
  validUntil: (date: string) => `Certificado válido hasta ${date}`,
  expiredOn: (date: string) => `Certificado caducado el ${date}`,
  checkedAt: (time: string) => `Última comprobación ${time}`,
  refresh: "Volver a comprobar",
  forget: "Dejar de usar",
  forgetHelp:
    "El Provider se mantiene. Los valores ya aplicados se quedan como tuyos.",
  reviewIntro:
    "Aplicar establece estos valores. Los valores fijos no se pueden cambiar mientras se apliquen. Los valores recomendados son un punto de partida que puedes cambiar.",
  apply: "Aplicar",
  fixed: "Fijo",
  recommended: "Recomendado",
  settingsHeading: "Ajustes",
  tagRulesHeading: "Reglas de etiquetas",
  providersHeading: "Providers",
  scriptHeading: "Script",
  scriptOffered:
    "Tu organización ofrece este script. Solo se ejecuta después de que lo adoptes en el editor de scripts.",
  scriptAdopted: "Tu script es el que ofrece tu organización.",
  openScript: "Abrir en el editor de scripts",
  skipped: (count: number) => `No añadidos por falta de espacio: ${count}.`,
  administered: "Establecido por tu administrador",
  fromOrganization: "De tu organización",
  popupReview: "Los ajustes de la organización están esperando tu revisión",
  setup: {
    title: "Configura tu organización",
    intro:
      "Este enlace añade un Provider de IAM Identity Center y, tras iniciar sesión, lee los ajustes de tu organización. No cambia nada hasta que lo apruebes.",
    openedFrom: "Abierto desde",
    unknown: "Desconocido",
    startUrl: "URL de inicio",
    region: "Región",
    account: "Cuenta de ajustes",
    role: "Leer como",
    bucket: "Bucket",
    existing: "Ya existe un Provider para esta URL de inicio y se usará.",
    approve: "Aprobar e iniciar sesión",
    cancel: "Cancelar",
    invalid: "Este enlace de configuración no es válido.",
    newer:
      "Este enlace de configuración necesita una versión más reciente de esta extensión.",
    permissionDenied: "Se rechazó el permiso. No se añadió nada.",
    full: "La lista de Providers está llena. Quita un Provider y vuelve a abrir el enlace.",
    disabled:
      "El Provider de esta URL de inicio está desactivado. Actívalo en los ajustes y vuelve a abrir el enlace.",
    failed: "No se pudo añadir el Provider.",
    signingIn: "Inicia sesión en la ventana que se ha abierto.",
    signInAgain: "Volver a iniciar sesión",
    reading: "Leyendo los ajustes de tu organización…",
    applied:
      "Los ajustes de tu organización se han aplicado. Puedes cerrar esta pestaña.",
    openSettings: "Abrir los ajustes",
  },
};
