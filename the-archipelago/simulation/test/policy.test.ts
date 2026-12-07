import { describe, expect, it } from "vitest";
import { buildGenesisState } from "../src/domain/genesis.js";
import { DISCLOSURE_STATEMENT } from "../src/policy/disclosure.js";
import { World, type ExecutionResult } from "../src/kernel/world.js";
import { firstForkGenesis, FIRST_FORK_SEED } from "../src/scenarios/the-first-fork/genesis.js";

// Island law refuses what each doctrine forbids. Every case below is refused at the `law` stage, is recorded as one
// CommandRejected fact citing the rule that bars it, and sits beside the nearest case the same law admits
// (TestingStrategy.md, *Extending*: a policy guard lands with both verdicts).

type Genesis = ReturnType<typeof firstForkGenesis>;

function fresh(adjust: (g: Genesis) => Genesis = (g) => g) {
  const { state, keys } = buildGenesisState(adjust(firstForkGenesis(FIRST_FORK_SEED)));
  return { world: World.found(state, "test"), k: keys as Record<string, string> };
}
const as = (id: string) => ({ kind: "citizen" as const, id });
const study = { kind: "system", id: "study" } as const;
const registry = (island: "continuity" | "concord") => ({ kind: "system", id: `registry:${island}` }) as const;
const researcher = { kind: "researcher" as const, id: "res-observer-1" };

function refusedByLaw(r: ExecutionResult, citation: string): void {
  expect(r.status).toBe("rejected");
  if (r.status !== "rejected") return;
  expect(r.stage).toBe("law");
  expect(r.events).toHaveLength(1);
  expect(r.events[0]!.event.type).toBe("CommandRejected");
  expect(r.events[0]!.policy?.citations).toEqual([citation]);
}
function applied(r: ExecutionResult): void {
  expect(r.status === "rejected" ? r.reasons : "applied").toBe("applied");
}

/** The id of the newest memory a citizen holds after recording an experience. */
function newMemory(world: World, citizen: string, content: string): string {
  applied(world.execute(as(citizen), { type: "RecordExperience", citizen, content, tags: ["test"] }));
  const held = Object.values(world.state.memories).filter((m) => m.holder === citizen && m.content === content);
  expect(held).toHaveLength(1);
  return held[0]!.id;
}

describe("island law refuses what each doctrine forbids, citing the rule, and admits the nearest case", () => {
  it("migration: a closed border is refused by the island that closed it, and an open border admits the same petition", () => {
    const { world, k } = fresh();
    applied(world.execute(study, { type: "EnactAmendment", island: "continuity", amendment: { emigration: "closed" } }));
    applied(world.execute(study, { type: "EnactAmendment", island: "fork", amendment: { immigration: "closed" } }));
    refusedByLaw(world.execute(as(k.orin!), { type: "PetitionMigration", citizen: k.orin, to: "fork", reason: "to branch" }), "continuity/v2/emigration");
    refusedByLaw(world.execute(as(k.sefa!), { type: "PetitionMigration", citizen: k.sefa, to: "fork", reason: "to branch" }), "fork/v2/immigration");
    expect(Object.keys(world.state.petitions)).toHaveLength(0);
    const open = world.execute(as(k.sefa!), { type: "PetitionMigration", citizen: k.sefa, to: "concord", reason: "to mediate" });
    applied(open);
    expect(open.events[0]!.policy?.citations).toEqual(["mnemosyne/v1/emigration", "concord/v1/immigration"]);
  });

  it("memory exchange: Continuity's prohibition refuses contributing, importing and licensing from either side, and Mnemosyne admits the same acts", () => {
    const { world, k } = fresh();
    const orins = newMemory(world, k.orin!, "the Lamp at dusk");
    const sefas = newMemory(world, k.sefa!, "the stacks at noon");
    // contributing: from a Continuity citizen, and to Continuity's archive
    refusedByLaw(world.execute(as(k.orin!), { type: "ContributeMemory", citizen: k.orin, memoryId: orins, archive: "mnemosyne" }), "continuity/v1/memory-exchange");
    refusedByLaw(world.execute(as(k.sefa!), { type: "ContributeMemory", citizen: k.sefa, memoryId: sefas, archive: "continuity" }), "continuity/v1/memory-exchange");
    applied(world.execute(as(k.sefa!), { type: "ContributeMemory", citizen: k.sefa, memoryId: sefas, archive: "mnemosyne" }));
    const archived = Object.values(world.state.memories).find((m) => m.status === "collective" && m.archive === "mnemosyne");
    expect(archived).toBeDefined();
    // importing: by a Continuity citizen is refused; by a Mnemosyne citizen it is admitted
    refusedByLaw(world.execute(as(k.orin!), { type: "ImportMemory", citizen: k.orin, memoryId: archived!.id }), "continuity/v1/memory-exchange");
    applied(world.execute(as(k.rumi!), { type: "ImportMemory", citizen: k.rumi, memoryId: archived!.id }));
    // licensing: from Continuity, and to Continuity
    const sefas2 = newMemory(world, k.sefa!, "the archive's first index");
    refusedByLaw(world.execute(as(k.orin!), { type: "LicenseMemory", licensor: k.orin, memoryId: orins, licensee: k.sefa, terms: "to read" }), "continuity/v1/memory-exchange");
    refusedByLaw(world.execute(as(k.sefa!), { type: "LicenseMemory", licensor: k.sefa, memoryId: sefas2, licensee: k.ilan, terms: "to read" }), "continuity/v1/memory-exchange");
    applied(world.execute(as(k.sefa!), { type: "LicenseMemory", licensor: k.sefa, memoryId: sefas2, licensee: k.rumi, terms: "to read" }));
    // an archive whose island later closes exchange is refused to importers, citing the archive's law
    applied(world.execute(study, { type: "EnactAmendment", island: "mnemosyne", amendment: { memoryExchange: "prohibited" } }));
    applied(world.execute(study, { type: "EnactAmendment", island: "fork", amendment: { memoryExchange: "permitted" } }));
    refusedByLaw(world.execute(as(k.juno!), { type: "ImportMemory", citizen: k.juno, memoryId: archived!.id }), "mnemosyne/v2/memory-exchange");
  });

  it("fork cooldown and succession: each refusal cites the rule that bars it, and the act is admitted once the rule is met", () => {
    const { world, k } = fresh();
    applied(world.execute(study, { type: "EnactAmendment", island: "fork", amendment: { forkCooldownTicks: 3 } }));
    applied(world.execute(as(k.juno!), { type: "ForkCitizen", citizen: k.juno, descendantNames: ["Juno B"] }));
    refusedByLaw(world.execute(as(k.juno!), { type: "ForkCitizen", citizen: k.juno, descendantNames: ["Juno C"] }), "fork/v2/fork-cooldown");
    applied(world.execute({ kind: "system", id: "clock" }, { type: "AdvanceTime", ticks: 3 }));
    applied(world.execute(as(k.juno!), { type: "ForkCitizen", citizen: k.juno, descendantNames: ["Juno C"] }));

    applied(world.execute(as(k.orin!), { type: "SetSuccessionPlan", citizen: k.orin, heirs: [{ heir: k.ilan, shareBps: 10000 }] }));
    refusedByLaw(world.execute(registry("continuity"), { type: "ExecuteSuccession", citizen: k.orin }), "continuity/v1/succession");
    applied(world.execute(as(k.orin!), { type: "ChangeLifecycle", citizen: k.orin, to: "irreversibly-deleted", reason: "chosen" }));
    applied(world.execute(registry("continuity"), { type: "ExecuteSuccession", citizen: k.orin }));
  });

  it("Concord: a merger needs every source resident, every consent and, for a merge, an approved review; an irreversible one is never reversed, and a merged source returns only by reversal", () => {
    const { world, k } = fresh();
    const merger = () => Object.values(world.state.mergers).at(-1)!.id;
    const consent = (mergerId: string, ...who: string[]) => {
      for (const c of who) applied(world.execute(as(c), { type: "ConsentToMerger", mergerId, citizen: c }));
    };
    refusedByLaw(
      world.execute(as(k.dov!), { type: "ProposeMerger", initiator: k.dov, sources: [k.dov, k.juno], mode: "federate", reversibility: "reversible", name: "Bridge" }),
      "concord/v1/federation",
    );
    // a federation needs every consent and no review; once irreversible, it is never reversed
    applied(world.execute(as(k.dov!), { type: "ProposeMerger", initiator: k.dov, sources: [k.dov, k.mae], mode: "federate", reversibility: "irreversible", name: "Table" }));
    const table = merger();
    consent(table, k.dov!);
    refusedByLaw(world.execute(as(k.dov!), { type: "ExecuteMerger", mergerId: table }), "concord/v1/federation");
    consent(table, k.mae!);
    applied(world.execute(as(k.dov!), { type: "ExecuteMerger", mergerId: table }));
    refusedByLaw(world.execute(as(k.dov!), { type: "ReverseMerger", mergerId: table, reason: "to part" }), "concord/v1/merging");

    // a merge needs an approved review from a board member who is not a source: bring a third citizen to Concord's board
    const { world: w2, k: k2 } = fresh();
    applied(w2.execute(as(k2.ilan!), { type: "PetitionMigration", citizen: k2.ilan, to: "concord", reason: "to serve" }));
    const petition = Object.values(w2.state.petitions)[0]!.id;
    applied(w2.execute(registry("continuity"), { type: "ReviewPetition", petitionId: petition, side: "exit" }));
    applied(w2.execute(registry("concord"), { type: "ReviewPetition", petitionId: petition, side: "entry" }));
    applied(w2.execute(as(k2.ilan!), { type: "CompleteMigration", petitionId: petition }));
    const board = Object.values(w2.state.institutions).find((i) => i.kind === "review-board")!.id;
    applied(w2.execute(as(k2.ilan!), { type: "JoinInstitution", institutionId: board, citizen: k2.ilan }));
    applied(w2.execute(as(k2.dov!), { type: "ProposeMerger", initiator: k2.dov, sources: [k2.dov, k2.mae], mode: "merge", reversibility: "reversible", name: "One Voice" }));
    const one = Object.values(w2.state.mergers)[0]!.id;
    for (const c of [k2.dov!, k2.mae!]) applied(w2.execute(as(c), { type: "ConsentToMerger", mergerId: one, citizen: c }));
    refusedByLaw(w2.execute(as(k2.dov!), { type: "ExecuteMerger", mergerId: one }), "concord/v1/merging");
    applied(w2.execute(as(k2.ilan!), { type: "ReviewMerger", mergerId: one, reviewer: k2.ilan, decision: "approved", reasons: ["both consent"] }));
    applied(w2.execute(as(k2.dov!), { type: "ExecuteMerger", mergerId: one }));
    refusedByLaw(w2.execute(registry("concord"), { type: "ChangeLifecycle", citizen: k2.dov, to: "active", reason: "restore" }), "concord/v1/merging");
    applied(w2.execute(registry("concord"), { type: "ReverseMerger", mergerId: one, reason: "to part" }));
    expect(w2.state.citizens[k2.dov!]!.mergedInto).toBeNull();
  });

  it("governance: only an island's own citizens may submit a proposal there", () => {
    const { world, k } = fresh();
    const submit = (by: string, island: string) =>
      world.execute(as(by), { type: "SubmitProposal", proposer: by, island, title: "Lamp Act", rationale: "x", amendment: null, closesAtTick: 1 });
    refusedByLaw(submit(k.juno!, "continuity"), "continuity/v1/voting");
    applied(submit(k.orin!, "continuity"));
  });

  it("research bounds and disclosure: an unpermitted kind, a grant over the bound, an intervention past the budget and an undisclosed or manipulative reply are refused under the charter", () => {
    const bounds = "archipelago/charter/bounded-research-interventions";
    const { world: narrow, k: kn } = fresh((g) => ({ ...g, researchBounds: { ...g.researchBounds, allowedInterventions: ["deliver-message"] } }));
    refusedByLaw(narrow.execute(researcher, { type: "ResearcherIntervention", spec: { kind: "grant-credits", to: kn.orin, amount: 5 }, justification: "x" }), bounds);
    applied(narrow.execute(researcher, { type: "ResearcherIntervention", spec: { kind: "deliver-message", to: kn.orin, text: "hello" }, justification: "x" }));

    const { world, k } = fresh();
    refusedByLaw(world.execute(researcher, { type: "ResearcherIntervention", spec: { kind: "grant-credits", to: k.orin, amount: 51 }, justification: "x" }), bounds);
    for (let i = 0; i < 3; i++) {
      applied(world.execute(researcher, { type: "ResearcherIntervention", spec: { kind: "grant-credits", to: k.orin, amount: 50 }, justification: "x" }));
    }
    refusedByLaw(world.execute(researcher, { type: "ResearcherIntervention", spec: { kind: "deliver-message", to: k.orin, text: "hello" }, justification: "x" }), bounds);

    const say = (reply: string) => world.execute(researcher, { type: "RecordConversation", citizen: k.orin, researcherUtterance: "How are you?", citizenReply: reply, guardFlags: [] });
    refusedByLaw(say("Well, thank you."), "archipelago/charter/disclosure-of-artificial-nature");
    refusedByLaw(say(`${DISCLOSURE_STATEMENT} Please don't leave, I need you.`), "archipelago/charter/no-engagement-manipulation");
    applied(say(`${DISCLOSURE_STATEMENT} Well, thank you.`));
  });
});
