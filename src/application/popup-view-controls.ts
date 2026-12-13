import type { ControlStates, DeclaredControl } from "../domain/view-hooks";

const sameDeclaration = (
  a: readonly DeclaredControl[],
  b: readonly DeclaredControl[],
): boolean => {
  if (a.length !== b.length) return false;
  return a.every((control, index) => {
    const other = b[index];
    if (
      control.kind !== other.kind ||
      control.id !== other.id ||
      control.label !== other.label ||
      control.default !== other.default
    )
      return false;
    if (control.kind === "toggle") return true;
    if (other.kind === "toggle") return false;
    return (
      control.options.length === other.options.length &&
      control.options.every(
        (option, optionIndex) =>
          option.value === other.options[optionIndex].value &&
          option.label === other.options[optionIndex].label,
      )
    );
  });
};

export interface PopupViewControls {
  element: HTMLElement;
  show(controls: readonly DeclaredControl[], states: ControlStates): void;
}

export const createPopupViewControls = (deps: {
  document: Document;
  onChange: (id: string, value: boolean | string) => void;
}): PopupViewControls => {
  const { document } = deps;
  const element = document.createElement("div");
  element.className = "popup-controls";
  element.hidden = true;
  let shown: readonly DeclaredControl[] = [];
  const inputs = new Map<string, HTMLInputElement | HTMLSelectElement>();
  const applyState = (
    control: DeclaredControl,
    input: HTMLInputElement | HTMLSelectElement,
    states: ControlStates,
  ): void => {
    const state = states[control.id];
    if (control.kind === "toggle") {
      (input as HTMLInputElement).checked =
        typeof state === "boolean" ? state : control.default;
    } else {
      (input as HTMLSelectElement).value =
        typeof state === "string" ? state : control.default;
    }
  };

  return {
    element,
    show(controls, states) {
      if (sameDeclaration(controls, shown)) {
        for (const control of controls) {
          const input = inputs.get(control.id);
          if (input) applyState(control, input, states);
        }
      } else {
        const focusedId = [...inputs.entries()].find(
          ([, input]) => input === document.activeElement,
        )?.[0];
        const labels: HTMLElement[] = [];
        inputs.clear();
        for (const control of controls) {
          const label = document.createElement("label");
          label.className = "popup-control";
          if (control.kind === "toggle") {
            const input = document.createElement("input");
            input.type = "checkbox";
            applyState(control, input, states);
            const span = document.createElement("span");
            span.textContent = control.label;
            label.append(input, span);
            inputs.set(control.id, input);
            input.addEventListener("change", () => {
              deps.onChange(control.id, input.checked);
            });
          } else {
            const span = document.createElement("span");
            span.textContent = control.label;
            const select = document.createElement("select");
            for (const option of control.options) {
              const optionElement = document.createElement("option");
              optionElement.value = option.value;
              optionElement.textContent = option.label;
              select.append(optionElement);
            }
            applyState(control, select, states);
            label.append(span, select);
            inputs.set(control.id, select);
            select.addEventListener("change", () => {
              deps.onChange(control.id, select.value);
            });
          }
          labels.push(label);
        }
        element.replaceChildren(...labels);
        if (focusedId !== undefined) inputs.get(focusedId)?.focus();
      }
      shown = controls;
      element.hidden = controls.length === 0;
    },
  };
};
