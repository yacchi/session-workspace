// The script this extension installs for you.
//
// Every source goes through it — your manual INI, an INI published to S3, the
// account listing an Identity Center answers with, the projects of your AWS
// Builder ID — and what it returns is the whole configuration the extension
// then uses.
//
// You never have to touch it: as it stands it passes your profiles through,
// gives each one a display name, and tags the ones whose role says how much
// damage it can do. To change something, start at EDIT THESE below; "Restore
// the default" puts this file back.
//
// Leaving it alone keeps nothing: saving it unedited stores no script, so what
// runs is whatever this file says in the version you have. Edit it and your
// text is stored and runs instead — improvements to this one then stop
// reaching you, which is why the stages are called through `arw` rather than
// copied in.
//
// TYPES: beside this editor, and in examples/script.d.ts. What you save
// is run as it stands, so a type annotation in here would be a syntax error;
// the shapes live in that file instead, where an editor can read them too.

// ---------------------------------------------------------------------------
// EDIT THESE.
// ---------------------------------------------------------------------------

// The one line that names a profile: what the Console shows top-right after a
// switch, and what this extension's own list shows.
//
// The default is "account / profile name". A name you wrote yourself wins.
// Returning null leaves it unnamed — AWS then shows its own default.
//
// Other shapes, if you want them:
//
//   return declared || profile.name || null;              // just your name
//   return profile.values.role_name || profile.name;      // just the role

function displayName(profile) {
  // `display_name` is the other spelling somebody may have written; the
  // pipeline has already honoured `role_name_display` before asking.
  if (profile.values.display_name) {
    return profile.values.display_name;
  }
  const target = arw.roleOf(profile);
  const accountId = target ? target.accountRef : "";
  const name = profile.name || (target ? target.roleName : null);
  if (!accountId) {
    return name;
  }
  return name ? accountId + " / " + name : accountId;
}

// WHAT THE ACCOUNT IS CALLED is worked out by `arw.nameAccounts` below, and
// anything already written wins over it. To decide it yourself, add a line to
// the `arw.defaults` block: `aws_account_name: (profile) => …`.

// HOW MUCH A ROLE CAN DO is told by a tag: the pipeline below tags a profile
// `admin`, `poweruser` or `readonly` when its role's name says so, and leaves
// a role it does not recognise untagged. The colour comes from the rules in
// the Tags section of the settings: the extension adds a rule with a colour
// for each of these three tags once, when it is installed or updated, and
// after that they are yours to change or remove. A colour the profile itself
// says (`color`) wins over a tag's, unless the Tags section is set to let the
// tag's colour win.
//
// To colour without tags, add a `color` line to the `arw.defaults` block. A
// hash of the name gives every profile a colour, and adjacent accounts are
// then merely DIFFERENT rather than ranked. It is deterministic, which the
// extension requires (it runs a script twice and compares):
//
//   color: (profile) => {
//     const palette = ["3366ff", "731647", "8cd76a", "c71585", "ff4421"];
//     let hash = 0x811c9dc5;
//     for (let i = 0; i < profile.name.length; i += 1) {
//       hash ^= profile.name.charCodeAt(i);
//       hash = Math.imul(hash, 0x01000193) >>> 0;
//     }
//     return palette[hash % palette.length];
//   },

function roleMatches(pattern) {
  return (profile) => {
    const target = arw.roleOf(profile);
    return target ? pattern.test(target.roleName) : false;
  };
}

// Reading a payload the extension could not.
//
// Every payload is read as an INI first, because it usually is one — and when
// that works this is never called. It is called for the ones that reading
// could not read: an object your build publishes in its own shape.
//
// The source says which provider it came from and which object it is, so the
// branch is yours. Return nothing for anything that is not yours, which is
// what this does as it stands — so leaving it alone changes nothing.
//
//   if (source.identity.bucket !== "acme-roles") return null;
//   return JSON.parse(source.text).roles.map((role) => ({
//     name: role.name,
//     values: { role_arn: role.arn },
//   }));
//
// An Identity Center listing or a project list never arrives here: neither is
// read as an INI, and their entries become profiles with nothing to answer.

function parseSource(source) {
  // Left running, because nothing else says this happened: a source that
  // produces no profiles is not an error, so a payload in an unexpected shape
  // otherwise goes missing without a word. It only reaches here when the INI
  // reader could not read it, so for most configurations it never runs — and
  // when it does, it is already in the console by the time anybody wonders.
  //
  // Open DevTools on this page BEFORE pressing "Try": the script runs in a
  // frame this page makes for the run and removes afterwards.
  console.log("arw: not an INI — parseSource decides what this is", source);
  return null;
}

// ---------------------------------------------------------------------------
// THE PIPELINE. Stages run in order, each handed what the one before returned.
// ---------------------------------------------------------------------------
//
// Every stage has the same type, so changing one thing is one line: take a
// stage out, put one of your own in its place, reorder them. The alternative —
// one function you replace whole — makes you the owner of every decision in
// it, including the ones you never wanted to touch, and improvements to those
// then stop reaching you.
//
// `arw` is what the extension itself ships. Keep those entries and you keep
// receiving them as they improve. The types are in the reference beside this
// editor, so a stage of your own is checked against the same signature.

// The first stage is handed everything the sources carry, already read.

/** @type {Pipeline} */
const pipeline = [
  // What each account is called, where nothing has said yet. An Identity
  // Center listing already has, so this reaches the profiles from an INI.
  arw.nameAccounts,
  // One derivation per field, used only where nothing has said. Take a line
  // out and that field is left alone; add one for any key you like.
  arw.defaults({
    role_name_display: displayName,
  }),
  // How much each role can do, as a tag the Tags section colours. A tag the
  // profile already has is not added twice; take a line out and that tag is
  // no longer added.
  arw.tag("admin", roleMatches(/admin/i)),
  arw.tag("poweruser", roleMatches(/power ?user/i)),
  arw.tag("readonly", roleMatches(/read ?only/i)),
  // What an account is called is worked out above; to call one something else,
  // write it down. `assign` is `defaults` that overrules, and a derivation
  // that returns nothing leaves that profile alone — so a table answers for
  // the names it knows and declines the rest:
  //
  //   const RENAMED = { "Acme-Reporting": "reporting" };
  //   arw.assign({
  //     aws_account_name: (p) => RENAMED[p.values.aws_account_name],
  //   }),
  //
  // Nothing is dropped. To drop something, add a stage — a filter is a
  // function of the list, and needs nothing from the extension:
  //
  //   (profiles) => profiles.filter((p) => p.values.role_name !== "Break-Glass"),
];
