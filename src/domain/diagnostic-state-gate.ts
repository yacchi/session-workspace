export interface DiagnosticStateGate {
  changed(subject: string, state: string): boolean;
}

export const createDiagnosticStateGate = (): DiagnosticStateGate => {
  const seen = new Map<string, string>();
  return {
    changed(subject: string, state: string): boolean {
      if (seen.has(subject) && seen.get(subject) === state) {
        return false;
      }
      seen.set(subject, state);
      return true;
    },
  };
};
