# Demo video script (under 3 minutes)

Target length: **2:55**. Narration is about 300 words, at a calm pace. Times are approximate; trim the voiceover before you speed anything up.

## Before filming

**Consent.** Everyone whose voice is recorded is a team member who has agreed, in writing, to be in the video. No real candidates, and no voices from the internet.

**Record these clips** (same microphone and room for all, so the only thing that changes is the voice):

| Clip | Who | Length | Notes |
|---|---|---|---|
| `enroll-a` | Person A | about 20 s | Reads the sentence shown on GhostCheck's "New check" page. Used as the enrollment for all three checks. |
| `1-normal` | Person A | 40 to 60 s | Answers an interview question normally. |
| `2-swap` | A, then B | 50 to 60 s | A answers for about 25 s, then Person B takes over mid-answer for 25 to 30 s. Note the exact time B starts. |
| `3-polly` | A, then Amazon Polly | 50 to 60 s | A answers for about 20 s, then an Amazon Polly voice reading an answer is played from a phone or laptop speaker into the microphone for 25 to 30 s. Note the time it starts. |

**Run all three checks before filming.** Each one takes 1 to 2 minutes, so film the upload once and cut straight to the finished reports.

**Rehearse the Polly clip first.** GhostCheck has only been measured on older text-to-speech voices. Run:
```
npm run analyse -- enroll-a.wav 3-polly.wav
```
- **If the Polly stretch isn't flagged,** don't edit the result. Either show what really happens and say the neural-voice case needs more tuning, or try a louder, closer speaker and record again.
- **Write down the real timestamps** from each report (for example "swap around 0:24") and put them in the voiceover.

**Screen and sound**
- Browser at 1280×720 or larger, zoom about 110%. Close other tabs.
- Hide the bookmarks bar.
- Show nothing private: no `.env`, no e-mail, no work account.
- **No copyrighted music.** Use silence, your own music, or a royalty-free track you have the rights to.
- No third-party logos on screen.
- Add captions; many judges watch without sound.

## Scenes

### 1. The problem (0:00 to 0:15)
**On screen:** the GhostCheck home page, with the ghost floating.

**Voiceover:**
> Remote interviews have a new problem: the person on the call isn't always the person who applied. Stand-ins, cloned voices, hidden AI help. Recruiters can't listen for it in every interview, and a gut feeling isn't a fair way to decide.

### 2. How it works (0:15 to 0:35)
**On screen:** click **Start a check**. Tick the consent box, upload `enroll-a` and `1-normal`, click **Start check**. Show the progress bar for a second, then cut.

**Voiceover:**
> GhostCheck compares the interview with a short enrollment clip the real applicant recorded when they applied. Nothing is recorded until everyone has agreed. Two open-source voice models then run on this laptop: one compares voices, one listens for synthetic speech.

### 3. A normal interview (0:35 to 0:55)
**On screen:** the finished report for `1-normal`: **No concerns**, an all-green timeline. Scroll briefly past "What was checked".

**Voiceover:**
> Here's a normal interview. The voice matches the enrollment all the way through, and nothing sounds synthetic. No concerns, and no ghost. Quiet pauses are skipped, so nerves don't count against anyone.

### 4. Someone takes over (0:55 to 1:35)
**On screen:**
1. Open the report for `2-swap`: **Needs review**, the ghost fades in, and the "Same person" timeline turns red partway through.
2. Click **▶ around 0:XX** on the swap flag. The recording plays, and you hear the voice change.
3. Open **Evidence and innocent explanations** on that flag.

**Voiceover:**
> Now a teammate takes over halfway. GhostCheck flags a possible mid-interview swap around 0:XX, and shows exactly where. Click the time and you hear it. Every flag comes with its evidence, and with the innocent reasons a real person could cause it: a different headset, a cold, or the interviewer's own voice.

### 5. A synthetic voice (1:35 to 2:05)
**On screen:** open the report for `3-polly`: **Needs review**. Point to the "Real voice" row turning red from 0:YY, then the "Voice sounds synthetic" flag with its confidence.

**Voiceover:**
> In the third interview, a synthetic voice made with Amazon Polly is played into the microphone. An anti-spoofing model, Spectra-AASIST3, scores every four seconds, and GhostCheck flags only a sustained stretch, so one odd moment never counts.

*(If the rehearsal didn't flag the Polly stretch, replace this voiceover with what really happened.)*

### 6. A person decides (2:05 to 2:20)
**On screen:** scroll to **Your review**. Type a short note, for example "Voice changes at 0:XX, asked for a second call", and click **Reviewed: concern**. The saved review appears.

**Voiceover:**
> GhostCheck never says pass or fail, and never rejects anyone. A single weak signal can't change the status. The recruiter listens, and records their own decision.

### 7. Built with Kiro (2:20 to 2:45)
**On screen**, quick cuts in Kiro:
- `.kiro/steering/product.md`, with "Never auto-reject" visible;
- `.kiro/specs/ghostcheck-mvp/requirements.md`;
- the `.kiro/hooks/` folder;
- a terminal running `npm test`, showing **89 passed**.

**Voiceover:**
> We built it spec-first in Kiro. Steering docs hold the rules, like "never auto-reject". The requirements became small scoring functions, property-based tests prove that one weak signal never means "Needs review", and agent hooks run the tests and guard our git pushes.

### 8. What's next (2:45 to 2:55)
**On screen:** the README's **Roadmap (not built yet)** list, then back to the home page and the ghost.

**Voiceover:**
> Next on the roadmap, not built yet: face match and liveness, and detecting hidden AI helpers. GhostCheck points to the moments worth a listen. A person always decides.

## After filming

- Check the total length is under 3:00 in the exported file, not just in the editor.
- Upload to YouTube as **Public**, not Unlisted, and paste the link into the Devpost form.
- Delete the raw recordings, or keep them only as long as the team agrees.
