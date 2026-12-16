import type { OrganizationCopy } from "../en/organization";

export const organizationCopyEs: OrganizationCopy = {
  title: "Organización",
  experimental: "Versión preliminar",
  intro:
    "Ajustes que distribuye el administrador de tu organización. Gratis durante la versión preliminar.",
  notSetUp:
    "Sin configurar. Pega el código de configuración que te envió tu administrador o pídele que lo establezca mediante la política del navegador.",
  setupCodeLabel: "Código de configuración",
  setupCodeContinue: "Continuar",
  fromSetup: (accountId: string, startUrl: string) =>
    `Se lee de la cuenta ${accountId} después de iniciar sesión en ${startUrl}`,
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
      "Los ajustes de tu organización no tienen un formato válido. No se aplicó nada.",
    "document-newer":
      "Para usar los ajustes de tu organización, actualiza esta extensión a una versión más reciente.",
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
    "Aplicar establece los valores de abajo. No puedes cambiar los valores «Fijo» mientras estén aplicados. Los valores «Recomendado» puedes cambiarlos más adelante.",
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
  skipped: (count: number) =>
    `${count} elementos superaban el límite y no se añadieron.`,
  administered: "Establecido por tu administrador",
  fromOrganization: "De tu organización",
  popupReview: "Los ajustes de la organización están esperando tu revisión",
  setup: {
    title: "Configura tu organización",
    intro:
      "Este código de configuración añade un Provider de IAM Identity Center y, tras iniciar sesión, lee los ajustes de tu organización. No cambia nada hasta que lo apruebes.",
    startUrl: "URL de inicio",
    region: "Región",
    account: "Cuenta de ajustes",
    role: "Leer como",
    bucket: "Bucket",
    existing: "Ya existe un Provider para esta URL de inicio y se usará.",
    approve: "Aprobar e iniciar sesión",
    cancel: "Cancelar",
    invalid: "Este código de configuración no es válido.",
    newer:
      "Para usar este código de configuración, actualiza esta extensión a una versión más reciente.",
    permissionDenied: "Se rechazó el permiso. No se añadió nada.",
    full: "La lista de Providers está llena. Quita un Provider y pega de nuevo el código de configuración.",
    disabled:
      "El Provider de esta URL de inicio está desactivado. Actívalo en la página de configuración y pega de nuevo el código de configuración.",
    failed: "No se pudo añadir el Provider.",
    signingIn: "Inicia sesión en la ventana que se ha abierto.",
    signInAgain: "Volver a iniciar sesión",
    reading: "Leyendo los ajustes de tu organización…",
    applied:
      "Los ajustes de tu organización se han aplicado. Puedes cerrar esta pestaña.",
    openSettings: "Abrir los ajustes",
  },
};
