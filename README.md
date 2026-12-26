# Kick Off

Arcade 3D football for Android phones: 7v7 career and cups, 5v5 friendlies. Called Cage Five until version 1.2; the address keeps the old name so that installed games and saves carry on. Play it at https://alecfleurs.github.io/cage-five/ and use Install to add it to the home screen.

Walled court, one thumb stick, three buttons, three difficulty levels. All teams are invented. No ads, no tracking, works offline.

- `src/sim.js` match logic, no graphics; `src/game.js` 3D view, input, sound, menus
- `npm run dev`, `npm test`, `npm run build`
- `npm run bench` plays 40 matches per level with a scripted casual player and prints goals and shot conversion
- Release: change `src/version.js` and `package.json`, then push to `main`

Idea by Aleksandar Cvetković. Built together by him and Claude (Anthropic).

Version 0.3.0: teammates open up for passes, three styles of play, fouls, penalties and shootouts, goal replays, camera zoom.
`node tools/open.mjs` measures how often a teammate is free.

Version 0.4.0: knockout cup for eight teams (`src/cup.js`), seven invented rivals and a team editor (`src/teams.js`).

Version 0.5.0: one-two pass and skill move. `node tools/moves.mjs` measures how much each helps.

Version 0.6.0: new graphics. `src/body.js` builds the players (one skinned mesh each, painted kit), `src/pose.js` moves them, `src/arena.js` is the stadium with reflections. Everything is made in code, no downloaded models. `tools/closeup.mjs` takes close-ups of each movement.

Version 0.8.0: career with three divisions and player training (`src/career.js`), headers, volleys, curled shots, keeper rush, corners, free kicks with a wall, practice, records, weather, crowd chants, walk-outs, gamepad and goal videos (`src/extras.js`). `tools/situations.mjs`, `tools/play.mjs` and `tools/tour.mjs` measure and show them.

Version 0.9.0: backup file for all progress (`src/save.js` checks every field on load), movable, resizable and mirrored buttons, curl and double-tap sensitivity. `tools/controls.mjs` tests them by touch.

Version 1.0.0: transfers, reserves, youth players, ageing and growth (`src/market.js`). `tools/careers.mjs` simulates whole careers, `tools/transfers.mjs` walks through the screens.

Version 1.1.0: substitutions and tiredness, progress for every player from minutes and goals, season objectives (`src/objectives.js`), trophy room and ceremony (`src/trophies.js`). `tools/glory.mjs` and `tools/paths.mjs` walk through them.

Version 1.2.0: formations and instructions (`src/tactics.js`), teammates that mark, run back and break forward, a page for every player with name, place, training focus and progress. `tools/shape.mjs` measures positioning, `tools/plans.mjs` compares formations, `tools/squad.mjs` walks through the screens.

Version 2.0.0: seven a side for career and cups on a 56 x 34 m pitch, five a side for friendlies, practice and shootouts (option `size` of `Match`), squads of seven plus five reserves, new name. Shots from far out no longer go in: see `FAR` in `src/sim.js` and `tools/range.mjs`. `tools/seven.mjs` walks through it.

Version 2.1.0: one Line-up screen for squad, substitutions and tactics (`lineup` in `src/game.js`), strength per position and best team (`rate`, `pickTeam` in `src/market.js`), transfers with the rival clubs and sale of any player (`buyFrom`, `sellMan`), closer camera for seven a side. `tools/lineup.mjs` walks through it.

Version 2.2.0: two halves with a break (`interval` in `src/sim.js`), 2 minutes each by default.

Version 2.3.0: teams change ends at half-time (`turnOf` in `src/game.js` turns the picture and the controls), better pay, cheaper signings and higher resale values.

Version 2.4.0: logo and icons (`tools/icons.mjs`), opening (`src/splash.js`), new first screen, settings in four groups, match overview in the pause. `tools/front.mjs` walks through them.
