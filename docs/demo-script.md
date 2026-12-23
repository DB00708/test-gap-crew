# Demo script (under 3 minutes)

The hackathon asks the video to show four things: Tirion building the project, the agents at work,
the pull-the-plug test, and the result. Each scene below covers one of them.

Zoom the browser to 125%. Record each scene as its own clip, then join them.

Before you record, start a short crash test and keep its log open. It takes about 15 minutes:

```bash
gh workflow run night.yml -f night_id="crash-demo" -f files="src/colorModels/hwbString.ts" -f max_queue="3" -f pull_plug_after="1"
```

## Scene 1. The problem (0:00 to 0:15)

**Screen:** the dashboard headline, https://db00708.github.io/test-gap-crew/

**Say:** "These tests are green. They are also missing 513 bugs. We planted small bugs in colord, a
popular color library, and its tests did not notice. I built a night crew of AI agents to fix that."

## Scene 2. One real bug (0:15 to 0:35)

**Screen:** the dashboard, "A real example from colord".

**Say:** "Here is one. Delete a single character, and junk text is accepted as a color. Every
original test still passes. This test, written by our agent, catches it."

## Scene 3. Tirion builds the project (0:35 to 1:05)

**Screen:** `prompts/15-live-view.md` on GitHub, then Tirion run 30 in the Actions tab, then the pull
request with Tirion's code.

**Say:** "I built the crew with Tirion, Sonar's coding agent. I give Tirion a task file. It runs
headless, writes the code and the tests, and pushes a branch for review. This run built the live view
you are about to see. The first version of every agent was built the same way."

## Scene 4. The agents at work (1:05 to 1:40)

**Screen:** the live log of the crash test: "Missed bug found", "TIRION starts", the test lines, then
"ACCEPTED".

**Say:** "The night shift has three jobs: find, fix, prove. Find: the Scout plants a bug that the tests
miss. Fix: the Writer hands it to Tirion, and Tirion writes this test for it. Prove: the Verifier runs
the test five times and checks that it really catches the bug. Accepted."

## Scene 5. Pull the plug (1:40 to 2:10)

**Screen:** the same log: "Pulled the plug (kill -9)", then "OMEGA RESUMED from its journal".

**Say:** "Now I pull the plug. Kill minus nine, in the middle of the next job. Omega saved every
finished step, so the crew restarts, skips the bug it already finished, and carries on with the next
one. Nothing finished is done twice."

## Scene 6. SonarQube decides, then the morning report (2:10 to 2:40)

**Screen:** the merged pull request with the green "SonarCloud Code Analysis" check, then the morning
report.

**Say:** "Nothing merges until the SonarQube quality gate passes. In the morning I get one report: what
was caught, what merged, and what needs me. The official run worked alone for seven hours and cost
six dollars and ninety-six cents."

## Scene 7. The result (2:40 to 2:55)

**Screen:** the north-star card, 2,035 → 2,159, then "What it missed".

**Say:** "colord's tests now catch 124 more planted bugs. 389 are still missed, and the page says so.
That is the next night's work. Built with Tirion. Run on Omega."
