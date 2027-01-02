# Shaping the list

## Tags

Tags classify profiles, and a tag does nothing on its own until you configure rules under **Tags** on the settings page. Tags come from a role or account name only when a rule below has a condition.

### Writing tags

- In the INI, put them in `sws_tags`, comma-separated. A tag is 1 to 32 lowercase letters, digits, `.`, `_` and `-`, starting with a letter or digit. An invalid tag is dropped with a warning; at most 16 are kept.
- In the script, `arw.tag(tag, match)` applies `tag` to every profile that `match` selects. `match` can be a profile name, a RegExp tested against the name, or a function that receives the profile. Tags set by other lines are kept.

### Tag rules {#tag-rules}

The **Tags** section is one table. Tags with a rule come first, in rule order. Below them are the tags without a rule, each with an **Add rule** button. The **Profiles** column counts the profiles that have the tag in the [effective configuration](https://yacchi.github.io/session-workspace/customize.html#effective-configuration). There can be up to 32 rules. A rule has:

- **Attach when** (version 0.7.0 or later): attaches the tag automatically to roles that meet a condition. Empty means not automatically. See [Writing a condition](https://yacchi.github.io/session-workspace/customize.html#tag-conditions).
- **Listing**: **Always list** (the default) or **List only when searching**. A profile with a tag listed only when searching stays off the popup until you search or pick the tag.
- **Color**: for a profile with the tag that has no `color` of its own.
- **Sort weight**: used as `sws_priority` (−1000000 to 1000000) when the popup is ordered **By sws_priority**.

Rules are read from the top down; when several apply, the higher one wins. Reorder them by dragging the handle (⋮⋮) at the left of a row, with the **↑** and **↓** buttons, or with Alt+↑ and Alt+↓ while the handle has focus. This order is the order of the `[sws-tag]` sections in the configuration file, and it syncs with the file. A profile's own `color` and `sws_priority` win over every rule.

The tag rules table

In the popup, each tag with a rule gets a button. Clicking it lists only the profiles with that tag; clicking it again clears the filter.
Turn on **Prefer the tag color over the Profile color** (`prefer_tag_color`) and a Profile matched by a tag rule with a color takes the rule's color even if it has its own `color`. Use it when every Profile has a `color`. Sort weights do not change.

Filter by tag

### Writing a condition {#tag-conditions}

Write a condition in the field under the tag name, or as `match` in the `[sws-tag]` section of the configuration file.

```
Account(`*prod*`) && Role(`*Admin*`)
Account(`*prod*`, `111122223333`) && !Role(`*ReadOnly*`)
```

- `Account` is compared with the account name. Exactly 12 digits are compared with the account ID instead.
- `Role` is compared with the role name.
- Put each name in `` ` `` or `"`. Separate names with commas to match any of them. `*` is any text, and case is ignored.
- `&&` is and, `||` is or, `!` is not. Parentheses group conditions.

Conditions run after the script. They only add tags and never remove one set elsewhere. The default `admin`, `poweruser` and `readonly` rules use conditions too. If you have edited the script, the tagging in your copy keeps working as it is. For a choice a condition cannot express, use `arw.tag` in the script.

## The script {#script}

Every source passes through a single JavaScript script that turns it into profiles and decides their names, colors, tags and filtering. A default script is installed, and you never have to touch it. To change something, edit it under **Script** and click **Try without saving** to preview the result on your real configuration first.

The script and its trial run

The types are in [`examples/script.d.ts`](https://github.com/yacchi/session-workspace/blob/main/examples/script.d.ts), and shown beside the editor. Keep that file next to your script and your editor checks it for you.

### Shaping the popup

Besides `pipeline`, a script can declare two optional functions:

- `controls(context)` returns up to 6 toggles and selects shown in the popup's left pane. Their states are kept in this browser only.
- `visibleProfiles(profiles, context)` returns the profiles to list, in order. The context includes the controls' states, the active tab's account, the open sessions and the profile names that can be opened now.

Each call has a 500 ms limit. If a function throws an error, returns an invalid value or is too slow, the popup falls back to its default list for that opening.

```js
function controls(context) {
  return [
    { kind: "toggle", id: "showArchive", label: "Show archived profiles" },
  ];
}

function visibleProfiles(profiles, context) {
  return profiles
    .filter((p) => context.controls.showArchive || !p.tags.includes("archive"))
    .map((p) => p.name);
}

const pipeline = [
  arw.tag("archive", /^legacy-/),
];
```

Afterward, the popup still applies search, the tag buttons, tags listed only when searching, and the account scope of the active page.

## The effective configuration {#effective-configuration}

**Effective configuration** on the settings page shows every profile actually in use, after every source and the script: account, role, color, tags, where it came from, how often you used it, and whether it can be opened now. A profile that does not appear there is not used anywhere.

Search by name or account in the field above the table. The tag buttons narrow it as in the popup: only profiles carrying every pressed tag remain.

The effective configuration
