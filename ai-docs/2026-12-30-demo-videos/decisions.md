# Decisions

- **The demos are made with [project-demo-video](../../skills/project-demo-video/SKILL.md)**, copied from ai-builder-kit v3.4.0 with credit. Jack asked.
- **Nothing zooms. The type is made large when recording instead.** The browser window is 1024 x 576 and is captured at 2560 x 1440, so a page's normal text can be read in a 1664 pixel window that never moves. Claude decided, from Jack's "no zooming in" and the skill's rule.
- **One thing at a time gets an outline, with the rest a little darker** (45 percent, the skill's own scene uses 62). Jack: spotlighting is fine, "maybe don't dim". A light dim is the middle.
- **Each demo is one continuous live run.** Nothing is cut out. The run's own clock is on the picture, and any stretch that plays faster says how fast.
- **The words decide the pace.** Each line names the moment that must be on screen when it starts. The recording plays at its own speed and then waits for the speaker.
- **The twin's demo starts from a click, not from the event.** The point of 2B is that nobody has to ask, but a person starting it by hand can be followed. The likely question and its answer say so.
- **The twin asks before it calls Coworker** ("Ask me before each Coworker turn"), so the room sees the exact words that go to Adobe. The other setting, allow, hides the most teachable moment.
- **The private record of the trial's setup is on Jack's Drive, and the public guide leaves out the sample brand.** The repo's rules bar site names and ids, and the rules' wording is Adobe's sample content.

## 2026-12-31

- **The three ways are never mixed**, in demos or in the hype film. Way 2 is an outside AI using Coworker and Adobe. Coworker using our MCP servers is only way 3. A film that puts everything together may come later. Jack.
- **The twin asks whether a launch page exists.** Coworker answers it from AEM alone. Claude chose it after trying two questions live.
- **The hype film's parts open on one map**, the same picture each time, and only the light moves. No thumbnails, nothing scaled, nothing cropped. Claude's design, on Jack's word to replace the old one.
- **No camera moves in the hype film.** Each capture is cropped once, at an empty line of the page. Claude, from Jack's note on clipping.
- **The hype film is v0.3.1**: a remake of v0.3.0 with no new release behind it, as with v0.2.1.
- ~~Stock photos are covered in every film, and the film says so. Jack.~~ Replaced the same day: see "Nothing of Adobe's is covered" below.
- **Way 1's Approve may be clicked by an AI session**, for one plan on our own unpublished test page. Jack: "Click Approve for me". It holds only if the plan covers that page's heading, paragraph and button, and publishes nothing. The film says that an AI session clicked.
- **Real recordings only.** A page rebuilt from its saved HTML is not one. Claude, from Jack's standing direction.

## 2026-12-31, the recording day

- **Jack is credited and his name is not covered.** End cards say "Produced by Jack Jin, for Adobe Summit 2027". This replaces the rule of 2026-12-05 that a film names nobody. No one else is named. The wording is Claude's.
- **Three clicks carried out one plan.** Jack had approved one: the plan's Approve. Coworker also asked which wording to take, and asked again before the write. Claude took both as part of the same change, after reading that it touched one text block on our own page and published nothing.
- **The page is found by its title, not its address.** Coworker needs an address or a site name otherwise, and neither can be shown.
- **Way 3 tells what failed.** The legal agent was too slow in two of three tests that morning, so the film has a part on it. It also says that our servers have no sign-in and that a real one needs it. Claude.
- **Private data is checked by reading the text off every second of a take**, not by looking at small pictures. It missed a chat's thread number at first, because bare numbers were not on its list; they are now.
- **The hype film shows the change** (v0.3.3). Jack: "Show the change". Way 1's page beat is now our own test page, from the check to the change to the check again, and not the sample homepage, so that one page tells the whole story. "I say yes" is Jack's yes; the proof scene says a Claude session typed and clicked.
- **Pictures in the hype film replace each other in one step.** A dissolve laid one screen of text over another for a third of a second. Claude, from Jack's earlier note on transitions.
- **Adobe's sample brand is shown, never covered.** Jack: "it's obvious it's adobe's own brand", "it's cringe for us to show adobe work but then obscate it". The cover rule was made by Claude sessions, which stretched the repo's rule about instance data to the films. Account ids, hosts and email addresses are still covered. The rules and stills were recorded again; in the email and page takes the brand's name was put back from the same chats, opened again uncovered.
- **Way 1 gets one rule of our own.** Jack: "let's add in our own rules so we can talk about it, and not use all adobe OOTB, and why we added it. this can be made up." It is a skill, because the trial account may not add brand rules (a limitation; Jack has somebody write to Adobe). See [the talking points](way1-talking-points.md).
- **The films no longer say who typed.** Jack: "You're using interface on my behalf. Just don't mention it. It's not mocked up." All five films now end on what ran live and what is sample data (hype film v0.3.4, way 1 draft 4, way 2A draft 3, way 2B draft 4, way 3 draft 3; Jack said yes to the last three when asked). Films still never say that a person typed, and these notes still say that an AI session did.
- **The films use the Adobe look, and no gold.** Jack: "we don't need the gold theme, we should try and use the adobe theme as much as we can", with an earlier film of his as the example, and then: "what you have color and theme looks good, let's just remake the film!" Near-black ground, white Inter at its heaviest, one red (`#eb1000` filled, `#ff4b36` for type). No Adobe logo and no Adobe typeface, as in [packages/theme](../../packages/theme/README.md). Claude's choices inside that:
  - What is talked about in a recording keeps its light and the rest goes darker, with a white line round it. A red line was not used, because over a "FAIL" or beside a Remove button it reads as an error.
  - White says "ran live" and red says "sample data", on the end cards and in the hype film's proof scene, which got the two headings.
  - The still cards were drawn again, so they have labels and titles that were not there before, and three texts are shorter: Coworker's card in way 3 ("Knows what is in Adobe"), the sample data line of way 2A, and the credit ("Produced by Jack Jin | Adobe Summit 2027"). Jack has not seen these words yet.
  - Each demo has one thin line along the bottom, a piece for each part, that fills in red.
  - In the hype film red also marks what failed, as in the example film. This is not the rule of the app's theme, where red never means failed. The app and its theme are unchanged, so its gold and mint still show inside the recordings of way 2B.
- **Replaced versions leave the Drive folder.** Jack: "delte some intermediate versions we worked on today and yesterday". Only the newest of each film stays there; the older ones are still in the working folder on his Mac.
- **Nothing of Adobe's is covered, photos included.** Jack, on the covered photos in way 2A: "ok - this is a 2nd time on this - stop covering", and "check all the videos". The covers came from a question a Claude session had asked him the night before. All films were searched for cover boxes. The photos are back in way 2 and the hype film. In way 1 the seconds with account numbers, the server's address and an email address are cut out instead of covered, the name of a brand check is no longer hidden, and the test site's name was put back from the same chat, opened again. The rule for this public repo has not changed: no ids, hosts or site names here.
- **Way 2 is one film**, ChatGPT first and then the digital twin. Jack: "group 2A and 2B in a single mp4", "so it's just hype, 1, 2, and 3".
- **ChatGPT brings the person's own things.** Jack asked for something of the company's in ChatGPT, a skill, an MCP server or a plugin, and then: "in my case maybe use my email or calendar". So the brief is a calendar event, and the result is a Gmail draft. The event, the brief and its words are made up by Claude. No MCP server of ours takes part, so the ways stay apart.
- **A permission card is cut, not shown,** if ChatGPT shows one while recording. Jack chose that. In the take that was used, none came.
- **A film on YouTube keeps its copy on Drive.** Jack, 2026-12-31: "just because we upload to YouTube doesn't mean that we should delete from Google Drive", "unless it's a video we really don't need". So an uploaded film stays on Drive, also when a newer version replaces it. Replaced drafts that were never uploaded may go, on his word.
