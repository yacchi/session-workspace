import type { ConfigCandidate } from "../src/domain/configuration-provider";
import type { ProviderSourceScriptGateway } from "../src/application/configuration-provider-coordinator";

// A script that hands back what it was given.
//
// Every payload goes through the script now, so a coordinator without one
// cannot activate anything at all — which is correct, and is why the tests
// below that are about something else entirely (atomicity, retention, status
// reporting) have to supply one. This is the smallest thing that satisfies the
// contract: it joins the texts it was handed, which is what the shipped default
// does to a set of INIs.
export const passThroughScript = (): ProviderSourceScriptGateway => ({
  compose: async (candidates: readonly ConfigCandidate[]) => ({
    ok: true as const,
    rawIni: candidates.map((candidate) => candidate.sourceText).join("\n"),
  }),
});
