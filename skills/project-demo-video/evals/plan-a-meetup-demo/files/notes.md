# sieve talk, brain dump

- feature flags!! everybody adds them nobody removes them. we had one from 2019. nobody knew if it was on
- what bugs me: you're reading code and there's an if, and you don't know which side is even alive. you're
  basically reading two programs
- the story i always tell: Sam spent a day debugging a branch that hadn't run in three years
- so i wrote sieve. it goes through the repo, asks the flag service what each flag has been doing for 90 days,
  and if it's been the same answer the whole time it takes the flag out and opens a PR
- gets every stale flag. first tool that does it end to end i think??
- on our main repo: 212 flags, ~60 stale, all gone in about 15 min
- one PR per flag so you can review them, small
- want people to go home and try it, it's on github (apache 2)
- the boring part in the middle where it just opens PRs is actually kind of mesmerizing
- things people always ask: does it touch prod (no), what about flags that are off for everybody but one customer
- i talk fast when nervous. last time i clicked the wrong tab and lost like a minute
- closing line?? something like: go read your ifs
