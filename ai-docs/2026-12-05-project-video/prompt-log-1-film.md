# Prompt log 1: the film

2026-12-05, US Eastern, the evening after the voice was chosen. In order, with Jack's words where
they set direction. Results: `film-results.md`. Decisions: `decisions.md`.

1. **The ask.** Jack: "I do like the idea of animation from a hyperframe ... make some recording if
   it makes sense from a CX coworker perspective. And then for the other one, build a nice
   dashboard, a UI that's showing off, right, the agentic process. Let's use Playwright, get some
   recordings, and then, make sure the recordings demonstrate the capabilities of what we built
   last night and today. Add in the corporate music ... use the skill, use my voice, the way we
   just figured it out." Then: "Start making the video. I know you'll take a while."
2. **Music and length.** Jack: "something upbeat but not too dominant", and "this film should still
   follow project of why it's a thing, what's important, etc. since this is like 3 projects in one
   feel free to go up to 5 minutes, but yeah film editing is still much wanted".
3. **Reading "the other one".** Pattern 2 already had a dashboard, and pattern 3 had only log
   lines. So the new UI is a call board for the campaign approvals MCP server
   (`apps/approvals-board/`), and the story app's own dashboard is filmed for pattern 2. Claude's
   reading; Jack has not confirmed it.
4. **The music bed** was made once from a prompt (120 BPM, a quiet opening, a breakdown, a quiet
   close) and measured bar by bar before anything was cut to it.
5. **Recording the story app.** A replay of the morning's live approval run, at 4x, on a tall page
   so shots could be cropped. A recorder was written over the browser's own screencast frames.
6. **The call board** was built by a subagent while the film was planned: a local page that reads
   the Worker's log and shows each MCP request arriving. It was nudged once to stop researching
   and write, and came back with tests passing.
7. **One live run for both patterns.** Before the first run it was checked that the hop had worked
   once before (the test results of the MCP server). Then one run was started from the story app's
   own form, with every Coworker call held for approval at the dashboard. No person was there:
   this session read the agent's question (read only, about which campaigns are ready) and its
   script clicked "Approve this call", standing in for Jack. Nothing else was asked of Coworker.
   The server's log was captured through the run. Coworker called our server and the answer came
   back from our data. No plan or change was offered or approved.
8. **The script**: 25 lines, checked against the status files before any voice was made, and sent
   to Jack as a table while the work went on.
9. **Three takes of the voice.** One request per line gave clips with sounds the script does not
   have. One request per part gave cleaner speech but ran some lines together. One request per
   line, each told which requests came before it, was a third try. The film uses, line by line,
   whichever take had the least unscripted sound and a clean cut. Details in `film-results.md`.
10. **Scenes** are written by one generator from the cut and the voice's word times, so a change
    to either is one rerun. Three stills of the dashboard carry rings where the line points.
11. **Two questions were put to Jack in the open, without stopping**: whether he wants Coworker's
    own screen recorded (it needs his sign-in), and whether the close may say "Adobe Summit 2027".
    Neither was answered by the time the film was rendered; the film shows Coworker through the
    two dashboards, and the close uses the wording the repo's README already has.
12. **Who approved.** The first render said "I approve" in Jack's voice and "a person approves" on
    screen. A review before the hand-over pointed out that in both demos the approving click was
    an AI session's, standing in for Jack (the morning run's own notes say so, and tonight's click
    was this session's script). Three lines were reworded and voiced again, the film now says "my
    stand-in approved: an AI session, with my yes", and the scene on what was real names it. Two
    on-screen lines that had no source were corrected in the same render (how the plugin is
    installed, and what the unit tests cover). The first render was sent to Jack before this;
    the corrected one replaced it.
13. **Jack watched it.** "Yeah, the video is really good." Then: "let's remove Gary and my name. Just
    kind of say, stay with [the title], Adobe Summit 2027 ... let's just leave our names out. So we
    don't run into conflicts now." The closing line was voiced again without the names, the end
    card and two on-screen notes were changed, and the film was rendered and tested once more.
    The GitHub address on the end card and the server's hostname in the call board footage both
    contain his handle; they were left in, and he was asked whether they should go too.
14. **Version it.** Jack: "make sure to version today's video ... the daily V0.1, and today's date
    should be added ... This by no means is anything final. The YouTube video will be unlisted".
    Then: "Maybe even in the intro slide ... the take of the day ... the version, the date", and
    "v0.1 rather". The intro and the end card got the version, the date and the take, the files
    were renamed with the version, and the upload text was written. Take 7 was rendered and
    passed the gate again. Nothing was uploaded.
