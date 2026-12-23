# LoL Match Maker

LoL Match Maker helps groups of friends play fair private games of League of Legends. It works out even teams, moves everyone into the right Discord voice channels, records who won, and keeps a ladder so the next game is fairer than the last. It is a website and a Discord bot that work together.

**[Open the website](https://lolmatchmaker.netlify.app)**

![The team builder after balancing ten made-up players into two teams of five, with an average rating gap of 1 between them](docs/team-builder.png)

## Features

- **Join from Discord.** Type your Riot ID, the name on your League account, and the bot adds you to the ladder with a starting rating based on your ranked games.
- **Players.** See everyone's rating and rank, and open a player for their past games.
- **Team Builder.** Pick who is playing and get the fairest two teams. You can keep two people together or apart, ask for a different split, or move players by hand.
- **Matches.** Propose a game, follow the ones being played, and see how past results changed the ratings.
- **Voice channels.** When a game starts, the bot creates a channel for each team and moves players who are in voice into them. Afterwards it brings them back and removes the channels.
- **Lobby votes.** Players can start a game or settle its result by voting in Discord, without an admin.
- **Rank roles.** The bot gives each linked player a Discord role for their rank on the ladder, and updates it when it records a result.
- **Admin controls.** Admins can run a match from the website, correct ratings, and undo a result that was recorded wrongly.
- **Separate servers.** Each Discord server has its own players, matches and ladder.

## Findings

**Trying every team is better than guessing.** Ten players can be split into two teams of five in only 126 ways, so the site checks them all and picks the closest. Twenty players, the limit, have 92,378.

**A rating needs to know how sure it is.** A group of friends does not play enough games for a simple points system to settle. Each player has a rating and a measure of how uncertain it is. A newcomer's rating moves a lot after each game, a regular's moves less, and a long break makes it uncertain again. The method is based on Glicko, a rating system first made for chess.

**Rank does not show everything.** Someone who plays a single character can be stuck if the other team bans it. The bot looks at a player's recent ranked games, and if at least 70% were on one character, they count as 200 points weaker when teams are made.

**Riot does not always know who won.** Private games can be missing from the match history that Riot shares. The bot checks up to three players and only trusts a game when at least 80% of the lobby's known players were in it. If it finds nothing, the players vote, and more than half must agree.

## Tech stack

- **TypeScript**: the language for the website, the server and the bot
- **React and Tailwind CSS**: the website's pages and how they look
- **Express**: the server that balances teams and updates ratings
- **MongoDB**: stores players, matches and ratings
- **discord.js**: connects the bot to Discord
- **Riot Games API**: supplies ranks and match history
- **Netlify and Railway**: host the website and the server

## What I learnt

Two things still stood out.

**Three parts take more looking after.** The website, server and bot each had their own packages to maintain, which was very annoying. I also had to design how they talk to each other and get them all working together.

**Test on different devices.** At one point, tapping a player on a touch screen did nothing, so making teams there was impossible. Testing on different devices matters.

## Credits

LoL Match Maker isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
