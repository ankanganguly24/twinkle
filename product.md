# Twinkle product brief

## The job

“I have ten minutes before work. Help me film something my audience will recognise as mine.”

Twinkle is a personal creative director for solo creators. Start with people publishing short fitness tips, learning updates, travel diaries and lifestyle vlogs. Their time and comfort on camera vary from day to day. Keep the creator's real voice, face, experiences and original footage central.

## First visit

1. The home page shows what the person contributes and where Twinkle helps. The Use Case page explains the three stages. Pricing remains inspectable before registration.
2. Start as a guest or create an account. Ask only for a name, subject, filming format and caption language. English is the default. Show Hinglish with a written example.
3. Open the studio on a concrete shot list. A creator can switch to a silent sequence without changing their long-term preference. Aim for this moment in under a minute. Test with first-time users before claiming it.
4. Select up to six local videos and review them in a vertical player. Files never leave the device in this release. An estimate selected earlier appears under Plan.

![Creator studio](docs/studio.png)

### Acceptance story

Ankan chooses Fitness, Silent vlog and Hinglish. Today he gets three timed directions for a ten-second rest-day post. Tomorrow he turns off silent mode and receives a spoken sequence. No repeated briefing. If he edits his saved preferences, future sessions should open with the new default.

## Competitive position

[Submagic](https://care.submagic.co/en/article/how-to-use-ai-auto-edit-in-submagic-gaxw7t/) is a reference for fast first cuts. [Dandori](https://apps.apple.com/in/app/reels-video-ideas-dandori/id6803550186) already guides shooting. [SMMCopilot](https://smmcopilot.ai/features/mcp/) integrates with agents. A chat interface or shot list alone offers little protection against replication.

Our first bet is the handoff between choosing what to film, capturing it and revising a finished short. The current profile and optional silent mode make the first part testable. Measure whether creators can complete the same task more quickly than their existing tool or agent. A creator who repeatedly corrects the same style should be able to save that correction.

### What could compound

- **Preferences under creator control.** Today we store four explicit fields. Later, let creators save or forget preferred pacing, words to keep, caption treatment and recurring formats. Never infer medical conditions from a low-energy session.
- **Source-linked edits.** Later, attach a watch photo to the original words “two kilometres”. A trim or subtitle translation must preserve that cue. Missing or repeated matches require a visible choice.
- **Feedback from actual outcomes.** With consent, learn which directions lead to recorded shots, what gets discarded, what gets published and what the creator does again. Keep personal media out of analytics. Do not pool private footage for training.
- **Evidence for recommendations.** Distinguish dated platform trends, historical examples and original experiments. Show the platform, region, time and source. Never predict guaranteed views. Offer cleared music or let users add platform tracks in the destination app.

## Packaging

One free video at launch. Three paid prepaid packs, each with exactly the same independent switches. Single covers one video. Weekly covers four with 15% off. Daily covers thirty with 35% off. Pack names describe posting cadence. No recurring charge. The catalog in src/features/pricing/catalog.ts owns all amounts and rounding.

A creator can buy captions alone, or choose research without editing. A single use of Smart cuts and Captions totals ₹98. The four-use pack rounds the discounted subtotal to ₹333. Prices are hypotheses. The current server returns quotes only. Future checkout must recalculate from IDs, verify payment server-side and grant each entitlement only once.

## First 100 paying customers

Start with ten English and Hinglish creators who already publish weekly. Observe how long it takes to produce a post from unused clips. Ask for permission to show a 20-second before-and-after demonstration. Show the real time saved, including revisions. Give each partner a tagged link to the same editable example.

A test scenario is 20 partners × two demonstrations × 125 unique visits × 20% own-footage previews × 10% paid conversion. That requires 5,000 qualified visits for 100 first buyers. These are assumptions. Exclude guests using samples, refunds and partner accounts. Check seven-day repeat projects and thirty-day repeat purchases before scaling spend.

## Delivery order

1. **Current** — public pages, guest and Firebase profile paths, personalised shot prompts, local preview and estimates.
2. **Next** — prove synced MP4 export from mixed orientations. Then ship one high-quality edit with editable captions, creator photos and undo. Test actual iPhone footage.
3. **Then** — camera guidance, research with verifiable sources and payment for independently valuable features. Measure usable exports per creator.
4. **Later** — opt-in personal style memory, consented performance review and reusable series.

Avoid synthetic avatars, voice cloning, social graphs, marketplaces, automatic publishing and invented testimonials. The product must work for one creator.
