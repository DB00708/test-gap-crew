# Demo script (3 minutes or less)

Record the screen in real time. Zoom the browser to about 125% so text is easy to read. Each part says what is on screen and what you say. Keep the dashboard open in one tab and GitHub in another.

Dashboard: https://db00708.github.io/test-gap-crew/

## 0:00 to 0:15. The hook

**Screen:** the dashboard, top of the page (the black headline).

**Say:** "Your tests can pass and still miss bugs. colord, a popular open-source color library, has good tests, but they missed 513 bugs we planted in its code. My AI agents taught those tests to catch 124 more, with no person in the loop."

## 0:15 to 0:40. The north star and what each run added

**Screen:** scroll to the north-star card (2,035 → 2,159), then point at the graph.

**Say:** "This is the one number that matters: planted bugs that colord's tests catch. It went from 2,035 to 2,159. The graph shows what each run added. The big blue bar is the official run: seven hours alone, plus 69. The second blue bar is 17 more tests from that run that went in late, after I fixed a naming bug."

## 0:40 to 1:05. One real example

**Screen:** scroll to "A real example from colord".

**Say:** "Here is one of them. We delete one character, the caret, from colord's color parser. Now junk text is accepted as a color. colord's own tests still pass, so they missed it. The test our agent wrote fails on the bug, so it is caught."

## 1:05 to 1:40. Tirion writes, Omega keeps it running

**Screen:** open "See what each of the five agents did", then on GitHub one test the crew wrote, `tests/crew/hwbString.2463ab6fae7f.test.ts`, then `docs/how-it-was-built.md`.

**Say:** "Five agents do three jobs: find, fix, prove. The Scout plants bugs with Stryker and finds the misses. The Writer starts Tirion headless, and Tirion writes one small test per bug. This is that test. Tirion also built the crew itself; every build run is listed here with its prompt and cost. Omega runs every step as a durable step with a journal."

## 1:40 to 2:10. Pull the plug

**Screen:** the dark "We crashed it on purpose" card, then the crash-test run's GitHub Actions summary line "Pulled the plug (kill -9)".

**Say:** "To prove it, we killed the process with kill -9 halfway through. Omega had saved every finished step. Three seconds later it was back, skipped the six bugs already done, redid none, and finished all 24. The official run also restarted once and skipped 55 finished steps."

## 2:10 to 2:40. The morning report and the Sonar gate

**Screen:** "Morning report" in the footer links, then PR #37 on GitHub (https://github.com/DB00708/test-gap-crew/pull/37) with the green "SonarCloud Code Analysis" check and "Merged".

**Say:** "In the morning you get one report: what it caught, what merged, what needs you, and what it cost: $6.96 for the night. Every pull request holds test files only, and merges only after CI and the SonarQube quality gate pass."

## 2:40 to 3:00. Honest misses and close

**Screen:** "What it missed".

**Say:** "It is not perfect, and the page says so. 389 planted bugs are still missed, one needs a person, and of five real old bugs, our tests catch two. That is tomorrow night's work. Your tests can catch more bugs by morning."
