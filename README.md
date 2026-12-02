# DayZero

**Live link:** _to be added_ · **Demo video:** _to be added_

`roadtoycmu` · RTY Buildathon #2 · **Track 01: A popular game** · Team **zeroday** (Venu Gopal Saini)

**In one line:** a harness that watches you play a fighting game, writes rival bots to beat your habits, tests them against a simulated copy of you, and predicts your next move in the rematch.

## The problem

Players of 1v1 games lose to their own habits, and those are hard to see from the inside. Fixed-difficulty bots don't adapt to one person, and a good human sparring partner is hard to find. The bot has to be written for one specific player, tested, and repaired when it fails. That is a loop, so it needs an agent and not a single prompt.

## How it plays

1. Fight a weak starter bot for 30 seconds.
2. See your measured habits, with sample counts.
3. Watch rivals get written, tested and repaired.
4. Fight the best one while it predicts each move before you make it.
5. Get a play-style card, your top leaks with drills, and a profile you can save and reload.

Keys: `A` `D` move, `W` jump, `S` block, `J` punch, `K` kick, `L` throw. Needs a keyboard.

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
- Every bot sees you 200 ms late, so it has to read habits and can't win on reflexes.
- Predictions are locked before your key is read, and are shown next to a simple baseline (always guessing your most common move).
- The final win rate comes from 300 new fights that weren't used to choose the bot.
- The model writes sentences and never numbers. Answers containing digits are rejected.
- The server rebuilds each profile from known keys and whole numbers, limits request rates, and keeps the API key away from the browser.
- If the model is unreachable, the game offers a recorded rival and labels it as recorded.

## Results so far

Measured on a **simulated** player with built-in habits, not on people:
- Three full training runs took the rival from a 7% win rate to 80%, 82% and 85% on new fights, in about 19 seconds each.
- The Predictor got 69% of moves right against 55% for the baseline. On a player pressing random keys it got 16% against 15%, as it should.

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
