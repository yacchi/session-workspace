import type { UpdateNoticeCopy } from "../en/update-notice";

export const updateNoticeCopyEs: UpdateNoticeCopy = {
  ready: (version: string) => `La versión ${version} está lista.`,
  update: "Actualizar",
  saveFirst: "Al actualizar, se cierra esta página. Guarda antes tus cambios.",
  check: "Buscar actualizaciones",
  upToDate: "Tienes la versión más reciente.",
  downloading: "Descargando una nueva versión.",
  throttled:
    "Se ha comprobado demasiado a menudo. Vuelve a intentarlo más tarde.",
  failed: "No se pudieron buscar actualizaciones.",
};
