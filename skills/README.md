# skills

Agent skills (folders with a `SKILL.md`) for working with Coworker and the content supply chain, usable from Claude Code, Coworker and other agents that read skills.

A skill that belongs to a plugin lives in that plugin's folder, so the plugin installs as one unit:

- [campaign-approval-status](../plugins/campaign-approvals/skills/campaign-approval-status/SKILL.md), in the campaign-approvals plugin: when to fetch campaign approval status from the approvals system, and how to answer from it.

## Our own

- [tasting-notes-rule](tasting-notes-rule/SKILL.md): one copy rule of our own for demo 1, beside Adobe's brand checks. A flavor note that is also an allergen has to say it is not an ingredient. The story behind it is made up. How to add it to Coworker: [the setup guide](../patterns/1-out-of-the-box/coworker-setup.md#5-our-own-rule-tasting-notes-are-not-ingredients).

## Copied in, with credit

- [project-demo-video](project-demo-video/SKILL.md): make the demo a person talks over live, with a real run on screen, nothing zooming, and one thing lit up at a time. The demos for this talk are made with it. It comes from [ai-builder-kit](https://github.com/jackzhaojin/ai-builder-kit) v3.4.0 by Jack Jin (Apache 2.0), unchanged; [SOURCE.md](project-demo-video/SOURCE.md) says which version and how to get a newer one.

## Planned

- How to use Coworker well from an external agent: picking the org, when to hand a task to `ask_coworker`, what to read back.
- Campaign steps across the content supply chain, mapped to the three patterns.
