# Pricing and launch strategy

The goal is to help a creator finish a real short before asking them to spend. Creator and Studio are future one-time token packs. Public pricing shows the three plans. Signed-in creators use Plans and tokens in the dashboard to apply coupons, view their balance and save a preference. Pack preferences do not grant tokens or create an order.

## Five pricing strategies

| Strategy | How it works in Twinkle |
| --- | --- |
| Freemium | Ideas, editing and 720p MP4 exports are available in the free lane, with existing service limits. |
| Three clear choices | Free is for trying the workflow, Creator for a regular series, and Studio for batch work. Creator is highlighted by use case. |
| Usage based pricing | A new saved edit costs 10 tokens to unlock in 1080p. Re-exporting that revision does not spend more tokens. |
| Volume pricing | Creator is ₹299 for 100 tokens. Studio is ₹699 for 300 tokens and has a lower cost per 1080p unlock. |
| One-time packs | The price is shown upfront, in INR, with no subscription or automatic renewal. |

## Five upsell strategies

| Strategy | How it works in Twinkle |
| --- | --- |
| Starter endowment | Each account starts with 10 tokens, enough to try one 1080p unlock on a real edit. |
| Contextual upgrade | The editor shows free 720p beside optional 1080p, with the token cost before the click. |
| Limited launch offer | WELCOME50 adds 50 tokens and reserves 50% off one future pack. Firestore caps claims at 50 accounts. |
| Balance-aware recovery | If the wallet cannot cover a new unlock, the editor links to the balance and offers. The wallet translates tokens into remaining new unlocks. |
| Low-commitment next step | Signed-in users can save the pack that fits their volume. The preference follows their account without payment. |

The three choices draw on Simonson's work on how people evaluate an intermediate option. The starter grant draws on Nunes and Drèze's work on endowed progress. The model combines tier and usage pricing with a free core workflow. These studies inform the design. The prices and pack sizes are launch hypotheses and have not been validated with Twinkle customers. [Choice Based on Reasons](https://doi.org/10.1086/209205) · [The Endowed Progress Effect](https://doi.org/10.1086/500480) · [SaaS Pricing Models](https://stripe.com/resources/more/saas-pricing-models-101)

## Handover

The welcome campaign is defined on the server. A successful claim is permanent for that account, survives reloads and requires no environment changes. The discount is reserved for a future first pack purchase. The server currently records claims, preferences and token unlocks. No payment or paid entitlement is created. When payment work is scoped, consume the discount once in the verified purchase transaction and credit paid tokens only after verification.

An HD unlock is attached to the saved timeline revision and remains available if its job fails or is canceled. Exports still depend on the configured media worker and source retention.
