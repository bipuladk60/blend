# Blend

**Swipe to slide paint. Mix colors. Fill every ring. A new puzzle every day.**

Blend is a daily paint-mixing puzzle for Reddit, built on Devvit Web. Every day a new board appears as a post in the subreddit. Everyone plays the same puzzle, compares moves and times, and shares their result in the comments.

## How to play

1. **Swipe** (or use the arrow keys) to slide paint. **All** paint blobs slide at once, in the swiped direction, until they hit a wall or a stone.
2. **Fill every ring with its color.** Each ring shows the color it needs. A blob that stops on a ring of its color fills it.
3. **Mix by colliding.** Two primary colors that meet make a secondary:
   - red + yellow = **orange**
   - yellow + blue = **green**
   - red + blue = **purple**
4. **Avoid mud.** A mixed color plus any other color turns into mud, and mud fills nothing. Mix only what a ring needs.
5. **Stones are your brakes.** Use them to stop paint exactly where you want it.
6. **Solve in as few moves as you can.** There is no move limit. Every board has a **par**, the true minimum number of moves found by our solver, so you always know how close to perfect you got.

New players get a short five-lesson tutorial (slide, mix, stones, mud, a mini daily) before their first daily. The first two lessons are guided; after the second, players can skip ahead.

## Features

- **A fresh puzzle every day.** Each daily board is generated from the date and proven solvable by a solver before it ships, so par is exact. A scheduler creates the day's post automatically.
- **Hints, with a cost.** Stuck players can ask for a hint, taken from the stored solution. Hints are marked on the leaderboard, so a clean solve ranks higher.
- **Dead-end warning.** A background solver checks whether the current board can still be solved and tells you if you've painted yourself into a corner, so you can undo or restart instead of wandering.
- **Race mode.** After solving, replay the same board against the clock. Times are measured on the server, and the **Fastest** board ranks the quickest solves of the day.
- **Leaderboards and streaks.** Fewest moves and fastest times for the day, plus your daily streak, stored in Redis.
- **This week.** A row of the last seven days shows which dailies you solved and lets you go back to ones you missed.
- **Reddit-native.**
  - "Comment my result" posts your result (moves, par, time) under the day's results thread, only when you tap it.
  - "Join" subscribes you to the subreddit so tomorrow's puzzle shows up in your feed.
  - The feed card previews the board before you open it.
- **Feel.** Raymarched three.js liquid paint, Blender-made props, sound with a mute toggle, and reduced-motion support.

## Built with

Devvit Web, three.js, TypeScript, Hono, Redis, Vite, Blender, Vitest.

## For developers

```bash
npm install
npm run login     # log the CLI into Reddit
npm run dev       # playtest on your test subreddit
npm run check     # type-check, lint and tests
npm run build     # build client and server
```

To try the game locally without Reddit, run `npm run build` and then `npm run harness`, and open the printed address. The harness is a small stand-in server with in-memory data.

Moderators can also create today's post from the subreddit's mod menu: **Post today's Blend**.

## License

See [LICENSE](LICENSE).
