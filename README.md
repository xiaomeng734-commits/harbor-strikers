# Harbor Strikers

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/xiaomeng734-commits/harbor-strikers/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/xiaomeng734-commits/harbor-strikers/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Harbor Strikers** — an original 5-a-side turbo soccer game for desktop browsers, played with keyboard and mouse. A striped pitch, two goals, two full teams, a scoreboard and a 2-minute clock, and every match can end.

**What is in the game**

- **3 modes** — Quick Match, Tournament Cup, and Penalty Shootout
- **8 clubs** — you are Harbor Cyan; 7 rival clubs (Crimson Wolves, Royal Gold, Forest Rovers, Violet Storm, Orange Blaze, Navy Sharks, Pink Comets), each with its own colours
- **5 players a side** — goalkeeper, 2 defenders, midfielder, forward; 10 players on the pitch
- **Quick Match** — one 2-minute 5v5 match against a random rival: dribble, sprint, pass, tackle, shoot, keeper saves and parries, kick-offs after every goal, full-time result screen
- **Tournament Cup** — win 3 rounds in a row (Quarter-Final, Semi-Final, Final) against 3 different rivals to lift the Turbo Cup; lose and you are knocked out
- **Penalty Shootout** — best of 5 kicks each: aim with the mouse along the dotted line, SPACE or click to shoot, the keeper dives; then the rivals take theirs against your keeper
- **Controls** — WASD / arrow keys move (the yellow ring marks your active player, who switches automatically), SHIFT sprint, SPACE shoot or tackle, X pass, P pause, R restart, M menu, 1/2/3 choose a mode
- **Presentation** — striped pitch with a roaring dotted crowd, goal nets, player shadows and numbers, GOAL banners, a live scoreboard and clock, synthesised kick / goal / whistle sounds

Every screenshot is a live moment from the game's own `?shot=` scenes: a shot flying at goal in a Quick Match (cover), a tied Cup Semi-Final, a shootout kick with Harbor Cyan 2–1 up, and the full-time Cup Champions screen.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. `node main.ts` hands the entry in (copies `game/` and `screenshots/`, writes `dossier.json`).

All code, art (drawn on canvas at run time) and sound (synthesised) are original. No libraries, no network requests.

---

Entered on [make.fun](https://make.fun/?ref=pe9ch9n6&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards
