import { sanitizeColor } from "./session-label-service";

export const PROFILE_COLOR_ATTRIBUTE = "data-arw-profile-color";
export const PROFILE_COLOR_CLASS = "colored";
export const PROFILE_COLOR_PROPERTY = "--arw-profile-color";

export interface ProfileRowElement {
  classList: { add(name: string): void; remove(name: string): void };
  style?: {
    setProperty(name: string, value: string): void;
    removeProperty(name: string): void;
  };
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}

export const applyProfileRowColor = (
  row: ProfileRowElement,
  color: string | null,
): string | null => {
  const safe = sanitizeColor(color);
  if (!safe) {
    row.classList.remove(PROFILE_COLOR_CLASS);
    row.removeAttribute(PROFILE_COLOR_ATTRIBUTE);
    row.style?.removeProperty(PROFILE_COLOR_PROPERTY);
    return null;
  }
  row.classList.add(PROFILE_COLOR_CLASS);
  row.setAttribute(PROFILE_COLOR_ATTRIBUTE, safe);
  row.style?.setProperty(PROFILE_COLOR_PROPERTY, safe);
  return safe;
};
