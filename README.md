# DayZero

**Live link:** https://zeroday-gamma.vercel.app · **Demo video (87 s):** [watch](https://github.com/carbonkid7/zeroday/blob/main/demo/DayZero-demo.mp4) or [direct file](https://github.com/carbonkid7/zeroday/raw/main/demo/DayZero-demo.mp4)

`roadtoycmu` · RTY Buildathon #2 · **Track 01: A popular game** · Team **zeroday** (Venu Gopal Saini)

**In one line:** a harness that watches you play a fighting game, writes rival bots to beat your habits, tests them against a simulated copy of you, and predicts your next move in the rematch.

## The problem

Players of 1v1 games lose to their own habits, and those are hard to see from the inside. Fixed-difficulty bots don't adapt to one person, and a good human sparring partner is hard to find. The bot has to be written for one specific player, tested, and repaired when it fails. That is a loop, so it needs an agent and not a single prompt.

## How it plays

1. Fight a weak starter bot for 30 seconds.
2. See your measured habits, with sample counts.
3. Watch rivals get written, tested and repaired.
4. Fight the best one while it predicts each move before you make it.
5. Get up to three fixes (stop this move, do that one), each tested in simulated fights, and a profile you can save and reload.

Keys: `A` `D` move, `W` jump, `S` block, `J` punch, `K` kick, `L` throw. Arrow keys with `Z` `X` `C` also work. Needs a keyboard.

## The harness

| | |
|---|---|
| **Tools** | Scout (habit statistics), Predictor, Clone (a simulated you), Gym (100 fights per bot, with a report of how it lost health) |
| **Memory** | Habit counts for one player. They carry on through rematches and can be saved to a file and reloaded |
| **Loop** | Creator writes 4 bots, the Gym tests them, then the two best go back with their losing moments for repair. 3 rounds, 90 second limit |
| **Guardrails** | See below |

Only the Creator and the text writers use an AI model. Prediction, testing and scoring are plain code. All game knowledge sits behind `public/adapters/fighter.js`, so another 1v1 game needs a new adapter.

**Guardrails**
- AI-written bots run only in Web Workers with all network access blocked. Hangs, errors and illegal moves count as losses.
- Every bot sees you 240 ms late, so it has to read habits and can't win on reflexes. Attacks have a cooldown, so no one can win by mashing.
- Predictions are locked before your key is read, and are shown next to a simple baseline (always guessing your most common move).
- The final win rate comes from 300 new fights that weren't used to choose the bot.
- The model writes sentences and never numbers. Answers containing digits are rejected, and so is a play-style card that mentions a move you never made.
- The server rebuilds each profile from known keys and whole numbers, limits request rates, and keeps the API key away from the browser.
- Coaching advice isn't written by the model. Code tries every other move in place of a habit, then re-measures the best one on new fights. Swaps that gain under 2 health are dropped.
- If the model is unreachable, the game offers a recorded rival and labels it as recorded.

## Does the harness matter, or is it just the model?

Same model, same simulated player, 300 new fights per bot, three full runs:

| | Win rate |
|---|---|
| Starter bot | 2.5% |
| AI alone: average of its four first-try bots | 27%, 27%, 32% |
| AI inside the harness: tested, repaired, best one picked | **95%, 91%, 96%** |

The report screen shows this same comparison for your own run. The player here was **simulated**, with built-in habits.

The Predictor is plain code. On simulated players with habits it got 62% of moves right against 50% for the baseline. On players pressing random keys it got 17% against 15%, as it should. With a real person it beat the baseline in both sessions so far: 20 of 33 moves (61%) against 12 of 33 (36%) on an earlier version of the game, and 8 of 23 (35%) against 4 of 23 (17%) on the current rules. That is one person and two short rounds, so treat it as a first sign and not proof.

The bots are tuned to a copy of you built from one short round, so a high simulated win rate does not guarantee that the rival beats you.

## Bias and ethics check

The harness never asks for or receives anything about who you are, only which moves you made. `test/ethics.test.js` checks that:
- adding a name, gender, religion, caste, age, region or disability to a profile changes nothing the AI sees;
- instructions hidden in a profile are dropped;
- lines that mention personal traits, insult the player or contain invented numbers are rejected.

The filter is a word list, so it can miss things. The stronger protection is that the model is never given personal information. The game does need a keyboard and quick key presses, which excludes some players.

Habit counts and losing moments are sent to the model provider. Profiles are saved only to your own computer, when you ask.

## Run it

Needs Node 22.9 or newer.

```
git clone https://github.com/carbonkid7/zeroday.git && cd zeroday && npm install
cp .env.example .env   # add your OPENAI_API_KEY
npm start              # http://127.0.0.1:4000
npm test
```

Without a key you can still play: training offers the recorded rival.

## Built with

Built today with Claude Code. Uses the OpenAI API (`gpt-5.4-mini`), the `openai` npm package and the browser's built-in speech. The game, characters and art are original.

The demo video shows the real app with a scripted player. Its narration is a computer voice, and its graphics were made with the ai-video-editor skill, ffmpeg and headless Chromium.
