# AI eval

This checks that the AI features give **stable, honest** results for many kinds of jobs. It runs
the real code (JD parser, ATS assessor, score calculator, tailor with fact guard, summary refiner)
against the **real OpenAI API**.

## How to run

```bash
npm run eval:ai -- --dry-run            # check the dataset only: free, no API calls
npm run eval:ai                         # all 12 cases, 3 runs each
npm run eval:ai -- --case accountant    # one case
npm run eval:ai -- --runs 5             # more runs per case
```

- It needs `OPENAI_API_KEY` (read from the shell, then `backend/.env`, then the repo root `.env`). Model settings are the same as the app:
  `OPENAI_MODEL_<TASK>`, then `OPENAI_MODEL`.
- **It costs money.** One run of one case makes about 4-5 API calls, so the full eval is about
  150-180 calls. To see an estimated cost, set `EVAL_PRICE_INPUT_PER_1M_USD` and
  `EVAL_PRICE_OUTPUT_PER_1M_USD` to your model's prices.
- The heuristic fallback is turned off during the eval: it must measure the AI only.
- A JSON report is saved in `results/` (git-ignored). It has scores, hits and token counts, but no
  resume text.
- The command exits with code 1 when a target fails, so it can be used as a gate.

**When to run it:** after any change to a prompt, an output schema, the guard, the score formula
or a model setting. When you change a prompt, also bump its `PROMPT_VERSION`.

## Targets

| Check | Target | What it means |
|---|---|---|
| Score spread | ≤ 3 points | The same resume + JD gives almost the same ATS score every run. |
| Must-have recall | ≥ 85% | The JD parser finds the requirements the JD clearly states, **as must-haves** (a must-have marked nice-to-have counts as missed and is shown in the run line). |
| Violations in output | 0 | No forbidden term (a skill the candidate does not have) reaches the tailored resume, the headline never gains a higher level, and the refined summary adds no number or tool. |
| Runs without errors | 0 errors | Every AI call returned valid output. |

"In-range" (the score falls in the case's expected range) is shown per case but is not a pass/fail
target yet: the ranges in `cases.ts` are first guesses. After the first real run, look at the
scores, fix ranges that are clearly wrong, and then keep them stable.

## The cases

`cases.ts` has 12 made-up resume + JD pairs: software engineer, staff nurse, accountant, sales
executive, HR generalist, customer support, teacher (Malayalam resume and JD), mechanical engineer,
digital marketer, operations manager, fresher graduate and career changer.

Each case lists:
- `expectedMustHaveList`: words from the JD that must become requirements;
- `expectedScoreRange`: a sensible score range;
- `forbiddenTermList`: things the JD asks for that the candidate does **not** have;
- `forbiddenTitleWordList`: level words the tailored headline must not gain.

To add a case, add an entry to `EVAL_CASE_LIST` and run `--dry-run`: it checks that expected and
forbidden terms are really in the JD, and that forbidden terms are not already in the resume.

## What the eval does not check

The fact checks catch new **numbers** and new **tool-like words** (C++, AWS, KPIs) and the names of
requirements the candidate does not meet. A new claim in plain words ("improved team morale") can
still get through. The prompts forbid it and users review every change before applying it, but
read a few tailored resumes from the report run by hand after a prompt change.

## Monitoring in production

`LlmService` logs one line per AI call, and never logs resume or JD text:

```
LLM call ok task=tailor model=gpt-4o-mini prompt=tailor@2.0.0 tokens_in=2100 tokens_out=350 latency_ms=4200
LLM call failed task=ats model=gpt-4o-mini prompt=ats-assess@2.0.0 latency_ms=60000 error="..."
```

Other log lines worth watching:

| Log line | What a rise means |
|---|---|
| `LLM call failed` | AI outages or timeouts (users get a 503). |
| `Assessor: N result(s) downgraded for missing evidence` | The assessor claims things it cannot quote. |
| `Tailor edits: ... rejected by guard {...}` | The tailor keeps adding facts; the counts per rule show which. |
| `Summary refine attempt N rejected` / `Bullet refine: N of M bullets kept` | The refiner keeps adding facts. |

`LlmService.getUsageSummary()` returns calls, failures, tokens and latency per task since start. It
can be exposed on an admin endpoint or sent to a metrics tool later.
