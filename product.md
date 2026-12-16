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

Normal costs ₹400 per month and includes recording or upload, English captions, noise reduction, pause and fumble removal and vertical MP4 export. Creator costs ₹800 per month and adds higher usage, the 30-day coach, sourced recommendations, multiple timed visuals, motion titles and soundtrack control. Checkout and plan entitlements are still in development. The prior quote endpoint and previously saved estimates remain available for compatibility.

## Coach and 30-day challenge

Recommend a single idea with a hook, a short script or shot list, the reason it fits and a route into recording or upload. Adapt the plan if the creator cannot speak, is in a loud space or has existing clips. Show the supporting source and date where available. Let creators track their own challenge progress and adjust the next action after a missed day. Defer the daily vlog collection flow until multi-clip editing reliably preserves the moments the creator wants to keep.

The dashboard uses a local collection of topics for each saved creator focus and can opt in to paid GPT-4.1 Mini through OpenRouter. It recognizes time, seating, noise, indoor filming and existing footage in the setup note, then sends only those structured attributes plus niche, format and language to the model. Raw setup text and optional profile notes stay in Twinkle. Adapt keeps the topic and changes the filming setup. If AI is unconfigured or unavailable, the local plan remains usable.

**What can you film right now?** returns one idea that fits the creator's current setup. The local library is the fallback. Creators may search YouTube's official API for embeddable videos under four minutes; these are short-form candidates, not confirmed Shorts. Search sends only niche and query keywords to YouTube. The plan goes directly into recording, clip selection or the editor.

The profile also accepts optional experience and audience notes of up to 240 characters each. Ideas searches a small, reviewed reference library. Each entry identifies its source, date and what to borrow. Dates marked Reviewed indicate the library review date. The editor keeps the selected reference, editable script, shot directions and caption language in the current dashboard session. The library does not provide live engagement counts. Discovery uses paid Perplexity Decider V1.2 to rank recent popular YouTube candidates and highlight a top pick, with YouTube view order as the fallback.

Creators may paste a public YouTube Shorts or Instagram Reel URL and describe its structure, pacing or framing. With a separate explicit consent, OpenRouter receives those notes and the creator's niche, format and language to draft an original idea. Twinkle does not fetch, watch, scrape or download the source. The breakdown is based only on creator notes, not a claim of video analysis.

Deploy the updated Firestore rules before saving the new profile fields to a Firebase project. Existing profiles without these fields remain valid.
