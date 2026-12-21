# The match you play, one against another over the network (investigated 2026-12-20; built 2026-12-21, not yet tried on two phones)

**The owner's word (2026-12-20, late): build it, and two clubs meet at their real strength.**

Built:

1. **The second hand** (`cfg.human2`, `step(dt,input,input2)`; `tests/play-sim.test.js`).
2. **`assets/play/net.js`** and the two roles of `game.js` (`cfg.net = {role, link}`; `tests/play-net.test.js`): the host packs
   (`createPacker`), the guest turns the packet half a turn (`turn`) and keeps a copy of the match (`createGhost`), and its
   thumbs cross as counts of presses that the host reads (`createHandOut` / `createHandIn`). A packet is JSON, **about a
   thousand characters** ten times a second — the 220 bytes below were a binary packing that was measured and not written,
   since what Supabase counts is messages and not bytes. In the suite, over a link of 90 ± 30 ms with one packet in fifty
   lost: the guest's men 2.6 cm from where the match had them, every kick and tackle drawn, no planted foot sliding more
   than 3 cm, every goal told once; the same on a link of 180 ± 70 ms with one in twelve lost. `assets/play/index.html?net=host`
   and `?net=guest` in two tabs of one browser (a BroadcastChannel that can be made late and lossy: `&lag=90&jit=30&loss=.02`)
   is the lab, and both views drew a match there. Nobody can pause a match two people are in (the button there is the
   way out, pressed twice: `cb.onQuit`); the second half begins by itself; a guest who goes quiet leaves his team to play
   on; the host waits `net.wait` ms for the guest's picture and then kicks off without it.
3. **The room** (`src/beginner/duel.js`, `.bduel` in `src/beginner/engage.css`; `tests/beginner-duel.test.js`): the entry
   page's משחק רשת → **משחק חי** (`#spLive`), or an invitation link. One screen, three numbered steps for the host —
   *מזמינים חבר* (a WhatsApp button `https://wa.me/?text=…`, the phone's own share sheet, copy the link, and the room's
   code to read out), *ליגה וקבוצה* (the whole catalogue, `BcatBase()`), *משחקים* (4 / 6 / 10 minutes and the whistle) —
   and two for the guest, who chooses a club and waits for the whistle. The link is `https://goal-m.com/?live=CODE`
   (`beginnerFirst` sends it on to `beginner.html?live=CODE`; the code is used once and taken out of the address); a friend
   who opened a room of his own instead can type the code (`[data-duel-join]`).
   - The channel is `play:<CODE>` on a Supabase client of the duel's own (`BduelChannel`; the game's shared client asks for
     five events a second in its connection parameters, and a match sends ten each way; `window.__duelNet` injects a
     transport for a test). Messages: `hi` (guest, every 1.5 s while in the room), `room` (the host's side), `full` (a third
     phone), `start{n,teams,half,pace,seed,kickoff}` (repeated until the match answers, sent again to a guest who came back
     in the middle), the match's own `rdy`/`s`/`i` handed straight through and only from the one peer, `quit`, `bye`.
   - **Real strength**: the host builds both elevens (`BduelSides`, `BduelTeam`) and sends them, so the two phones need the
     same protocol and not the same build. Each man has the six numbers the game shows for him, moved only by a place that
     is not his (the game's own four points); both hands get the same help (`assist` = `assist2` = .7). The eleven is the
     duel's own (`BduelXI`: 4-3-3, the best man of each line, a second keeper never while an outfield man is free), so that
     every man has a place. Writing it found an engine fault: `bestXI` held every club to the Israeli league's limit on
     foreigners — at a club abroad everybody but an Israeli is "foreign", so its weakest man made way for him, and at
     Crystal Palace that was the goalkeeper (the suite's walk through the whole catalogue found it without one). Mended in
     `06-lineup.js` the day after (`xiLimited`, `tests/lineup-abroad.test.js`).
     The same club on both sides is allowed: the same men under other numbers (`BDUEL_TWIN`) in a second kit.
   - **Nothing from the channel is drawn as it came**: the guest rebuilds the two elevens field by field (`BduelClean`: a
     colour is a colour, a name a short text, eleven men with one keeper and six numbers each) and refuses anything else.
   - Like the penalty cup it runs on a throw-away state (`SANDBOX`, the career waits in `BDUEL.keep`); only a record of
     wins, draws and defeats is kept (`goalasso.duel.v1`), and a match that was left is no result. The room outlives a
     match: the result, then עוד משחק (the host) or another club.

Still to do: **two real phones** (nothing of the network was measured from here: the shell cannot reach Supabase), and
then what that shows — the phone-to-phone fast path and prediction for the guest's own man, below. The full game has no
way in.

The rest is the investigation, in the order it was to be built in.

The owner asked how the played match (`assets/play/`) can be played by two people, each on his own phone, in the
simplest way there is: **an invitation on WhatsApp → a league and a club → the match.**

This document is what was found, what was measured, and the order to build it in. Nothing of it is in the game yet
except the measuring script, `scripts/play-net-ghost.js`.

## What there is to stand on

- **The room and the invitation exist.** The penalty duel (`36j-penalty-cup.js`) already does all of it for a
  smaller game: a room code, a link that carries it, `navigator.share` (which on a phone offers WhatsApp), a
  Supabase Realtime broadcast channel `pcup:<CODE>` through `mpClient()` with no database table behind it, an
  anonymous session, `hi` → `start`, messages repeated until answered, 30 s of silence ends it, a second duel in the
  same room, and `window.__pcupNet` to put a fake transport under a test.
- **The match is three layers and only the last knows a career** (`sim.js`, `game.js`, `play.js`). The simulation is
  numbers and nothing else, so it runs in Node and under a test.
- **Choosing a league and a club exists** (`Bcat()`, the opening's chooser, `pcupTeams`), and so does turning a club
  into an eleven the simulation takes (`BselfTeam`, `BselfLevel`).
- **A throw-away state exists** (`SANDBOX`, as the penalty cup and the daily challenge use it): a network match
  touches no career.

## The rule everything else follows from: one phone runs the match

The host's phone runs the simulation. The guest's phone sends what his thumbs do and draws what it is told.

The two other ways were looked at and are not the simple one:

- **Both phones simulate and only the thumbs travel** (lockstep). The shared league does this for a watched match,
  whose engine is dice and sums. This simulation is geometry: `Math.atan2`, `sin`, `cos`, `hypot` in every frame, and
  those are not promised to give the same last bit on an iPhone (JavaScriptCore) and an Android phone (V8). One bit
  of difference in a ball's direction is a different match ten seconds later.
- **A server runs it.** There is no server in this game and none is wanted.

The price of the simple way is that the host plays with no delay and the guest with some (below).

## What the simulation needs: a second hand

`sim.js` knows one human, and he is team 0: `human` (17 places), `S.ctrl` (38), the help for the hands `A` (46),
`S.idle`, `S.sw`, `S.help`, `hp`, `p.manual`, `p.press`, and a dozen `team===0` / `team===1` inside `humanAct`,
`pickCtrl`, `penStep` and `hint`. This is the largest single piece of the work.

The shape of the change: what belongs to "the human" becomes a small record per hand (`{team, ctrl, ctrlLock, ctrlT,
idle, sw, help, assist}`), `human===0 && X.idx===S.ctrl` becomes "is this a hand's man", and `step(dt, input)` takes a
second input. The guest attacks −x in the simulation and to the right on his own screen, so his stick is turned half
a turn before it reaches the simulation. Penalties, free kicks and throw-ins taken by a hand follow the same record.

`tests/play-sim.test.js` is the safety net: with one hand or none, every number and every event-for-event comparison
it holds must stay exactly as it is. New: a scripted hand on team 1 does as well as the same hand on team 0.

## What crosses the wire

**Guest → host**: the stick (quantised: sixteen directions, three strengths), the buttons, a counter. Sent when it
changes, twelve times a second at most, and a heartbeat.

**Host → guest**: a snapshot of what the picture reads and nothing else. `drive()` in `motion.js` and the two views
read, of each man: `x y vx vy face spd`, a kick (`wind`, `kid`, `kickT`), a tackle (`tk`, `tkOk`, `tkLunge`), `hit`,
`down`, a dive (`dive`, `diveY`, `diveZ`), `celeb`, `hold`, `stun`, `rs`, `wall`; of the match: the ball and who has
it, the clock, the score, the phase, the referee and his assistants, a restart, a penalty, who was sent off.
Packed, that is **about 220 bytes a snapshot** (measured).

**Once, at the start**: both elevens as the picture needs them (names, numbers, kit colours, skin tones, sizes), the
length of the match. So the two phones need the same protocol number and not the same build.

**Things that must arrive** (a goal, the break, the end, a card): sent until acknowledged, as the penalty duel does.

### The guest draws a little in the past

The guest keeps the last few snapshots and draws the moment that lies between two of them. Two things follow, and
both are why the picture holds:

- A man's place is interpolated, never guessed.
- **An act is known before it is drawn.** Every act carries its own time (a kick began at `kid`, which is the
  simulation's clock; a tackle's countdown says when it started), so a pass whose whole wind-up — 80 ms — fell
  between two snapshots is still drawn from its first frame: by the time the guest reaches that moment it has already
  been told.

The guest's copy of the match is stored **turned half a turn and with the teams exchanged**, so on his phone he is
team 0 and plays to the right. The views, the radar, the score and the names then need no change at all.

### Measured (`scripts/play-net-ghost.js`)

A whole match between two computers; the same motion model driven twice, once from the match and once from the
guest's reconstruction behind a simulated link; the feet measured as `tests/play-motion.test.js` measures them.

| snapshots a second | link (one way) | lost | drawn behind the host | bytes a second | men off by (rms) | acts seen (kicks / tackles / dives / falls) | worst slide of a planted foot |
|---|---|---|---|---|---|---|---|
| the match itself | – | – | – | – | – | 101 / 27 / 2 / 3 | 1.8 cm |
| 8 | 90 ± 30 ms | 2% | 400 ms | 1,740 | 1.9 cm | 100 / 27 / 2 / 3 | 2.1 cm |
| 10 | 150 ± 60 ms | 5% | 470 ms | 2,180 | 2.4 cm | 100 / 27 / 2 / 3 | 3.7 cm |
| 12 | 90 ± 30 ms | 2% | 317 ms | 2,610 | 1.2 cm | 101 / 27 / 2 / 3 | 3.8 cm |
| 20 | 70 ± 25 ms | 2% | 205 ms | 4,350 | 2.2 cm | 101 / 27 / 2 / 3 | 2.9 cm |
| 30 | 25 ± 10 ms | 1% | 105 ms | 6,530 | 2.1 cm | 101 / 27 / 2 / 3 | 1.9 cm |

No stance of some 9,800 slid five centimetres in any row. **The picture is not the problem: ten snapshots a second
draw the same match.** What the rate and the link decide is how late the guest sees it.

## How late the guest is, and what carries the packets

The guest's thumb is answered after: the way there + the wait for the next snapshot + the way back + the buffer he
draws behind. These are sums over the simulated links above, **not measurements between two phones**:

- **Through Supabase Realtime** (the penalty duel's rails; a WebSocket to the project and back, so it works on every
  network): about 300–400 ms at ten or twelve snapshots a second. A pass or a shot has a wind-up and bears it; a
  tackle and a dribble will feel late.
- **Phone to phone** (a WebRTC data channel, the handshake sent through the same room): about 100–130 ms at thirty a
  second. It needs no server of the game's own beyond a public STUN address, and it does not always connect:
  published figures put the failures at about one pair in five, mostly a phone on a cellular network behind the
  carrier's own NAT. Those pairs need a relay, and the room's channel is one.

So: **phone to phone first, the room's channel when that fails within a few seconds.** CLAUDE.md already says
"planned: STUN only".

Fairness: the host has no delay at all. The standard cure is to hold the host's own thumbs back by the guest's
measured delay, so both play equally late; at 120 ms nobody feels it, at 350 ms both would.

### What Supabase allows (read 2026-12-20)

From `supabase.com/docs/guides/realtime/limits` and `/guides/platform/manage-your-usage/realtime-messages`:

- Free plan: **100 messages a second for the whole project**, 200 connections; Pro 500 a second (2,500 without a
  spend cap). Over the limit, connections are dropped and `supabase-js` joins again.
- A broadcast to one listener counts as **two** (one sent, one delivered).
- A month: 2 million on Free, 5 million on Pro and then $2.50 a million.

A match carried entirely by the room's channel at 10 snapshots and up to 12 inputs a second is 44 a second: **two
such matches at once on the Free plan**, about 110 six-minute matches a month (17,600 messages each); on Pro about
280 and then four or five cents a match. Carried phone to phone, a match costs the room a few dozen messages. Which
plan the game's project is on was not looked up.

## The way in, as the owner put it

1. **משחק רשת → משחק חי** on the entry page (a third way beside פנדלים and ליגה משותפת). The room opens at once
   with **שלח הזמנה בוואטסאפ** (`navigator.share`, and a `wa.me` link beside it for a browser without it) and, under
   it, his own league and club.
2. The friend taps the link, `https://goal-m.com/?live=<CODE>` (`beginnerFirst` in `src/index.html` has to send
   `?live` on to `beginner.html`, as it does `?daily`). The page opens in the room: a league, a club.
3. Both chose → the match, each with his club's best eleven. The host chooses 4 / 6 / 10 minutes.
4. The end: the result, **עוד משחק** in the same room, another club if wanted. A record of wins against friends in
   `localStorage`; nothing in a career.

A link from WhatsApp opens in the browser and not in the home-screen app; nothing of a career is needed, so that is
no loss. Both hold the phone sideways (the game turns itself).

To decide with the owner: whether two clubs meet at their real strength, or half of the gap is taken out as in the
career (`BselfLevel`), or all of it.

## The order to build it in

1. **The second hand** in `sim.js`, under the existing suite and a new symmetric one.
2. **`assets/play/net.js`**, pure: pack and unpack, the guest's copy of the match, the buffer, acts by their times,
   the half turn. Under a test with a fake link (delay, jitter, loss), with the numbers of the table as its floor.
3. **`game.js`**: a host that takes two inputs and sends; a guest that has no simulation, sends its thumbs and draws
   its copy. Two browser pages joined by a fake transport in the lab.
4. **The room** (`src/beginner/duel.js`): the entry page's third way, the link, WhatsApp, league and club, ready,
   again. The channel as the penalty duel has it; `window.__duelNet` for tests.
5. **Two real phones.** Only then is anything known about the delay. If a tackle feels late: the data channel, and
   after it, moving the guest's own man at once on his phone and correcting him from the snapshots.

## What could not be checked from here

- The delay between two phones through Supabase (it depends on where the project is hosted) and phone to phone.
- Whether two given phones connect directly at all.
- What the network costs a phone that is also drawing the match.
- Substitutions, the break's panel and a paused match for two: not designed yet.
