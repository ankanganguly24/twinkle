# Twinkle product plan

Twinkle helps first-time fitness creators turn an idea or a rough recording into a Reel or YouTube Short. The first format is an informative English talking-to-camera video. The product target is ten minutes from starting to downloading a finished video, even when the creator arrives without a topic. Measure that time with first-time creators before claiming it publicly.

## What works today

The homepage leads with a fitness example, an audible before-and-after edit, four filming situations from one creator’s week, a timed photo demo and a sample challenge day with a source. Use Case shows a spoken fitness tip and an edit from existing clips. Signup and the guest path lead to a profile-based shot planner. The studio can record up to 60 seconds in a supported browser, preview up to six local clips, and hold an edit brief during the session. Original files stay on the device. The homepage edit is hand-assembled from licensed footage.

## Planned editor

Start with three actions. Help the creator find an idea, record a take or choose an existing video. Let them choose captions, background noise reduction, pause and fumble removal, music and visuals. Accept directions and attachments, and save edits separately from source media so a creator can restore a cut. Anchor visuals to source phrases and prompt the creator if a phrase matches more than once. Review a playable draft with quick actions to fix captions, restore a cut, swap music and export a vertical MP4. Keep the original available for comparison. Test orientation and audio sync on real iPhone and Android footage. Recover from render failures without losing the take or edit brief. Get explicit agreement before transferring media for processing.

Use cleared audio and duck music under speech. For silent footage, test beat-aligned cuts. Offer a music-free export when the creator wants to add a platform track after downloading. Default to creator-provided media, licensed stock or simple graphics for cutaways.

Start Auto Edit with a gallery of original Twinkle templates and previews. The creator picks a treatment before processing and can adjust the first cut's captions, pacing, B-roll and music before export.

Keep footage on the device by default. Creators may explicitly choose a public UploadThing copy for an individual clip after being told that anyone with the link can access it. Cloud copies expire after seven days. Show the deadline and ask creators to download their originals and finished videos to their device before expiry. Twinkle keeps saved project text separately and retains no media backups. Private cloud storage remains available when configured.

## Pricing

Normal is planned at ₹400 per month and includes recording or upload, English captions, noise reduction, pause and fumble removal and vertical MP4 export. Creator is planned at ₹800 per month and adds higher usage, the 30-day coach, sourced recommendations, multiple timed visuals, motion titles and soundtrack control. Checkout and plan entitlements are still in development. The prior quote endpoint and previously saved estimates remain available for compatibility.

## Coach and 30-day challenge

Recommend a single idea with a hook, a short script or shot list, the reason it fits and a route into recording or upload. Adapt the plan if the creator cannot speak, is in a loud space or has existing clips. Show the supporting source and date where available. Let creators track their own challenge progress and adjust the next action after a missed day. Defer the daily vlog collection flow until multi-clip editing reliably preserves the moments the creator wants to keep.

The dashboard creates one recommendation per creator for a rolling 24-hour cycle. It uses creator experience, audience, format, language and structured filming constraints to draft a script and explain why the idea fits. The card shows the next available time and any YouTube references used. An editable plan from the local library is available when AI fails.

Ideas takes an open-ended topic with profile-based suggestions and region, recency and view filters. It displays public YouTube views, likes and comments when available. The shortlist combines topic relevance and reach, with paid Perplexity Decider V1.2 ordering results using public metrics and recency. The reviewed library remains available alongside video research. A selected idea can become an editable project brief.

Deploy the updated Firestore rules before saving the new profile fields to a Firebase project. Existing profiles without these fields remain valid.

### Creator memory

The signed-in creator can love or skip daily ideas and YouTube references, and optionally say whether the topic, hook, format, or audience fit drove that reaction. Taking a daily idea or a YouTube research result to the editor also records a use signal. Feedback follows the account across sessions. Recent titles and signals guide the next daily idea and reference ranking. Skipped YouTube references are excluded from subsequent searches. Profile shows the saved entries and lets the creator clear them.
