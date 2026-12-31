import test from "node:test";
import assert from "node:assert/strict";
import { runAnalyseWithCaller } from "./analyse.ts";
import { AiValidationError } from "./pipeline.ts";

test("downgrades fabricated quote to Missing and returns a warning", async () => {
  const original = "I need user login and product browsing.";

  const mockedPayload = JSON.stringify({
    overview: "User login and product browsing.",
    requirements: [
      {
        kind: "feature",
        description: "User login",
        category: "confirmed",
        evidence_quote: "user login",
        clarification_note: null,
      },
      {
        kind: "feature",
        description: "Mobile push notifications",
        category: "confirmed",
        evidence_quote: "push notifications every hour",
        clarification_note: null,
      },
    ],
    vague_terms: [],
    unresolved_decisions: [],
  });

  const result = await runAnalyseWithCaller(original, async () => mockedPayload);

  assert.equal(result.requirements.length, 2);
  assert.equal(result.requirements[0].req_key, "R1");
  assert.equal(result.requirements[0].category, "confirmed");
  assert.equal(result.requirements[0].evidence_quote, "user login");

  assert.equal(result.requirements[1].req_key, "R2");
  assert.equal(result.requirements[1].category, "missing");
  assert.equal(result.requirements[1].evidence_quote, null);
  assert.ok(result.requirements[1].clarification_note);
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /moved to Missing/i);
});

test("retries once and throws AiValidationError when model fails twice (nothing written)", async () => {
  let calls = 0;
  let dbWritten = false;

  await assert.rejects(
    async () => {
      await runAnalyseWithCaller("Need a website.", async () => {
        calls += 1;
        return "not valid json at all";
      });
      dbWritten = true;
    },
    (err: unknown) => {
      assert.ok(err instanceof AiValidationError);
      assert.equal(err.attempts, 2);
      return true;
    }
  );

  assert.equal(calls, 2);
  assert.equal(dbWritten, false);
});

test("classifies modern/fast as vague, payment integration as unclear, email registration as confirmed, deadline as missing", async () => {
  const original =
    "Build a modern, fast website with payment integration. Customers should be able to register with email.";

  const mockedPayload = JSON.stringify({
    overview: "Website with email registration and payment integration.",
    requirements: [
      {
        kind: "constraint",
        description: "Modern website design",
        category: "vague",
        evidence_quote: "modern",
        clarification_note: "Share example sites or brand style references.",
      },
      {
        kind: "constraint",
        description: "Fast website performance",
        category: "vague",
        evidence_quote: "fast",
        clarification_note: "Define measurable load-time target.",
      },
      {
        kind: "feature",
        description: "Payment integration",
        category: "unclear",
        evidence_quote: "payment integration",
        clarification_note: "Which payment gateway should be integrated?",
      },
      {
        kind: "feature",
        description: "Customer email registration",
        category: "confirmed",
        evidence_quote: "Customers should be able to register with email",
        clarification_note: null,
      },
      {
        kind: "deadline",
        description: "Launch deadline",
        category: "missing",
        evidence_quote: null,
        clarification_note: "When does the website need to launch?",
      },
    ],
    vague_terms: ["modern", "fast"],
    unresolved_decisions: ["Choose payment gateway"],
  });

  const result = await runAnalyseWithCaller(original, async () => mockedPayload);
  const byDesc = new Map(result.requirements.map((r) => [r.description, r]));

  assert.equal(byDesc.get("Modern website design")?.category, "vague");
  assert.equal(byDesc.get("Modern website design")?.evidence_quote, "modern");
  assert.equal(byDesc.get("Fast website performance")?.category, "vague");
  assert.equal(byDesc.get("Fast website performance")?.evidence_quote, "fast");
  assert.equal(byDesc.get("Payment integration")?.category, "unclear");
  assert.equal(byDesc.get("Customer email registration")?.category, "confirmed");
  assert.equal(byDesc.get("Launch deadline")?.category, "missing");
  assert.equal(byDesc.get("Launch deadline")?.evidence_quote, null);
  assert.equal(result.warnings.length, 0);
});

test("downgrades vague item with fabricated quote to missing", async () => {
  const original = "Build a website.";
  const mockedPayload = JSON.stringify({
    overview: "Website build.",
    requirements: [
      {
        kind: "constraint",
        description: "Modern sleek UI",
        category: "vague",
        evidence_quote: "ultra-modern sleek UI",
        clarification_note: "Share visual examples.",
      },
    ],
    vague_terms: [],
    unresolved_decisions: [],
  });

  const result = await runAnalyseWithCaller(original, async () => mockedPayload);
  assert.equal(result.requirements[0].category, "missing");
  assert.equal(result.requirements[0].evidence_quote, null);
  assert.equal(result.warnings.length, 1);
});
