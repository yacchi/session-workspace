const MAX_TAG_LENGTH = 32;

export const providerNameTag = (name: string): string | null => {
  const tag = name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[^a-z0-9]+/, "")
    .replace(/-+$/, "")
    .slice(0, MAX_TAG_LENGTH)
    .replace(/-+$/, "");
  return tag === "" ? null : tag;
};

export const defaultProviderTags = (name: string): string[] => {
  const tag = providerNameTag(name);
  return tag === null ? [] : [tag];
};
