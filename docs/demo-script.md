# Demo script (3 minutes or less)

Record the screen in real time. Keep the browser zoomed so text is easy to read. Each part says what is on screen and what you say.

## 0:00 to 0:20. The problem and the number

**Screen:** the dashboard (https://db00708.github.io/test-gap-crew/), top cards.

**Say:** "Tests can pass and still miss bugs. A surviving mutant is a small planted bug that every test still passes. Last week I left five agents running for seven hours on a real open-source library, colord, with no one touching them. In that run they killed 94 of the 95 hidden bugs they picked, for $6.96. Across all our nights, colord's mutation score went from 79.87% to 84.73%: 124 bugs its tests used to miss are now caught."

## 0:20 to 0:55. Tirion does the coding

**Screen:** the dashboard's "How it works" boxes, then on GitHub one test the crew wrote, `tests/crew/cmykString.60f1ea44d26a.test.ts`, then `docs/how-it-was-built.md`.

**Say:** "Scout reads SonarQube and Stryker to find the gaps. For each one, the Writer starts Tirion headless and Tirion writes one small test. Tirion also built the crew itself, in 26 build runs, each one listed here with its prompt and cost. Tirion even read SonarQube through the SonarQube MCP Server and fixed what it found."

## 0:55 to 1:25. Proof without a model

**Screen:** the dashboard timeline, then one `verdict` line in the official log (`runs: 5 of 5`, `strykerStatus: Killed`).

**Say:** "No model grades the model. The Verifier runs each new test five times on the real code, then Stryker plants the bug again and checks that the test now fails. Only then is a test accepted. This line is one of 94 kills from that night."

## 1:25 to 2:05. Pull the plug

**Screen:** the dashboard "Pull the plug" card, then the plug night's GitHub Actions step summary line "Pulled the plug (kill -9)".

**Say:** "To prove it survives a crash, we killed the process with kill -9 after six verdicts. Omega had saved every step in its journal. On restart it logged 'resumed', skipped the six finished keys and repeated none. The seven-hour official run also restarted once between its two parts and skipped 55 finished steps."

## 2:05 to 2:45. The morning report and the gate

**Screen:** the morning report (`morning-report/report.html` from the dashboard links), then one crew PR on GitHub with the green "SonarCloud Code Analysis" check and "Merged".

**Say:** "In the morning there is one report: what was killed, what merged, what needs you, and what it cost. Every PR holds test files only, one per source file, and merges only after CI and the SonarQube quality gate pass. The gate passes on main."

## 2:45 to 3:00. Honest misses and close

**Screen:** the dashboard "Proof set" and "Honest misses" sections.

**Say:** "It isn't perfect, and the report says so. One mutant needs a person, and of five real bugs from colord's history, the crew's tests catch 2. That's the next night's work. Five agents, seven hours, zero human inputs."
