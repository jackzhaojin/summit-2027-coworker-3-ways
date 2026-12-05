---
name: campaign-approval-status
description: Look up the latest approval status of Trail Season marketing campaigns (approved and ready to launch, in review and waiting on whom, changes requested, live, draft) in the campaign approvals system, through the campaign-approvals MCP server. Use it whenever someone asks which campaigns are approved or ready, what is holding a campaign up, or who it is waiting on, and before any work that should only happen for an approved campaign. Fetch the status instead of asking the person to paste it in.
---

# Campaign approval status

The campaign approvals system holds the approval state of every Trail Season campaign: each review stage, who approves it, what they decided and said, the assets, and anything blocking launch. Reach it through the `campaign-approvals` MCP server. Its two tools only read; neither changes a campaign.

## When to use it

- Someone asks which campaigns are approved, ready to launch, in review, sent back, live or still in draft.
- Someone asks where one campaign stands: its current review stage, who it is waiting on, or what is blocking it.
- Before work that depends on approval, such as scheduling a send, publishing a page or preparing launch assets: check that the campaign is approved and ready first.

## How

1. Call `list_campaign_approvals`. Narrow it with its filters when the question allows: `status`, `readyToLaunch`, `channel`, `market`, `launchFrom` and `launchTo` (dates as YYYY-MM-DD), or `search` for words in a name. It returns one summary per campaign, most recently updated first, with `currentStage`, `waitingOn`, `readyToLaunch` and the number of open blockers.
2. For any campaign the answer depends on, call `get_campaign_approval` with its id (or name). It returns every approval stage with the approver, decision, date and comment, the assets and their review status, the open blockers and the history.
3. Answer from what the tools returned:
   - name each campaign with its id and status;
   - for one that is not ready, say who it is waiting on and what blocks it, with dates and any reference numbers;
   - "approved" alone does not mean ready to launch: check `readyToLaunch` and the blockers;
   - give the data's `asOf` time.
4. Never guess or fill in a status, an approver, a date or a reference the tools did not return. If a campaign is not found, say so, and show the closest names from the list.

## Notes

- Trail Season, its people and its campaigns are made-up demo data for the session "3 Ways to Use Coworker".
- The server is read-only. Approving a campaign or changing its status happens in the approvals system, not here.
