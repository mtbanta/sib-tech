# Questions to Alpaca and Anthropic: drafts for Michael to send

Written on Wednesday 2026-12-23 at Michael's request (entry 238 of `builds/c2-decisions-in-force.md`): "Drafts of the open questions to Alpaca and Anthropic: group 2, document only; I'll send them."

**Nothing here has been sent.** Trading is paper only, and no decision to trade with real money has been made. Asking a question changes nothing.

| Message | Goes to | Before sending |
|---|---|---|
| 1. Alpaca, main (10 questions) | support@alpaca.markets, the address in `builds/build-c-log.md`, section E. The channel used for Alpaca's earlier replies is not on record, so use that one if it worked | Fill in the [blanks] |
| 1b. Alpaca, optional (3 questions) | The same | Send only if wanted; nothing waits on it |
| 2. Anthropic (10 questions) | No channel is on record: Michael picks the channel | Fill in the [blanks], check that every fact about you is true, and check that the quoted terms still read the same (they were read on 2026-10-13) |

Copy only the text between the lines "MESSAGE STARTS" and "MESSAGE ENDS". Part 4 is for Michael only.

## Message 1: Alpaca, main

MESSAGE STARTS

Subject: Trading API: 10 short questions about live account behaviour

Hello,

I am an individual using the Trading API with a paper account, for my own personal use: [paper account email]. My own program buys U.S. stocks, long only, in whole shares, and sells everything before the close. Each entry is a bracket order (a buy with a take-profit and a stop-loss attached). Sometimes I use an OCO order (one cancels the other) for the two exits. The account has `no_shorting` set to true and `max_margin_multiplier` set to 1.

I do not have a live account. Before I decide whether to consider one, I would like to know where live differs from paper. Unless a question says otherwise, it is about a live account with those same two settings. A yes, a no or one fact for each number is plenty.

1. Your support team told me on December 17, 2026 that in a very fast market both exit orders of a bracket may fill before the cancel lands. With `no_shorting` true, is the second fill always prevented, so that the account can never end up short?

2. If I hold 5 shares, have no open orders, and send a sell for 6, is the whole order always rejected?

3. If I change the take-profit's limit price or the stop's stop price with PATCH /v2/orders/{order_id}, does the new order stay linked to the other exit, so that a fill of one still cancels the other? (In small paper tests it did, for both bracket and OCO orders.)

4. When a take-profit fills only in part, does the stop stay live for the remaining shares? (Your documentation says "the stop-loss order will be adjusted to the remaining quantity". On paper, the stop was canceled about 2 milliseconds after the first partial fill.)

5. If an account ever did hold a short position, would GET /v2/positions show `qty` as a negative number?

6. Can I, as an individual, get a credential for my own account that can place and cancel orders but cannot change account settings such as `max_margin_multiplier`? (Your OAuth page lists `trading` and `account:write` as separate scopes, but I could not tell whether an individual may use that for their own account.)

7. Do your market data terms, and the exchanges' terms, allow my own program to use real-time Algo Trader Plus prices to choose my own trades, with no person watching the screen? (I ask because your Terms and Conditions name an agreement for market data "display services".)

8. Would that use need any fee or license beyond the Algo Trader Plus subscription, for example for "non-display use"?

9. On paper, market sell orders sent near the close often wait several seconds between `created_at` and `submitted_at`. For example, 38 sales sent at about 3:55 PM Eastern over 8 trading days in November 2026 each waited between 11.5 and 16.3 seconds. Is this wait only a feature of the paper simulator?

10. Your support page describes commission-free trading for "self-directed individual cash brokerage accounts". Are U.S. stock trades sent through the API also commission-free in a margin account that never borrows?

If any answer is different on paper, please say so. If a question belongs with another team, please tell me which.

Thank you,
[your name]

MESSAGE ENDS

## Message 1b: Alpaca, optional

MESSAGE STARTS

Subject: Trading API: 3 short questions, not urgent

Hello,

I am an individual using the Trading API with a paper account, for my own personal use: [paper account email]. I do not have a live account. These are not urgent. A yes, a no or one number is plenty.

1. Does a new live account with less than 25,000 dollars get 4 times intraday buying power by default?

2. Can a bracket order be sent for a fractional number of shares?

3. How many stock data stream connections may be open at the same time under one login with Algo Trader Plus? (Your support team told me earlier that you do not list a number for personal logins, while your documentation says the limit is 1 in many subscriptions. I would like to know whether two of my own programs could each hold one.)

Thank you,
[your name]

MESSAGE ENDS

## Message 2: Anthropic

MESSAGE STARTS

Subject: Do your terms allow my personal use of Claude Code for a trading program? 10 short questions

Hello,

I would like a written answer on whether my use of Claude is allowed. I am one person, and this is for my own use only. Nothing is sold, published or given to anyone else.

What exists today:
- A program trades U.S. stocks by itself in a simulated ("paper") account at a broker, with no real money. I have not decided to trade with real money. I am only considering whether I ever might.
- Fixed rules in ordinary code choose every order that program sends. No language model is called when it chooses, sizes or sends an order.
- I use Claude Code signed in with [my Max plan: please confirm]. The program itself makes no Claude API calls.

What Claude does, stated in full:
- Claude Code wrote the program, including its trading rules. The current strategy is a placeholder that Claude proposed, meant to test the system.
- Claude also proposes changes to rules and settings, writes research notes, and reviews each trading day, including individual stocks and trades. I decide on the settings and on changes to how it trades.
- Claude Code reads the paper account's orders, positions, balances and trading records for those reviews.
- Claude Code installs new versions of the program on the server that runs it.
- In approved tests on several days in November and December 2026, Claude Code ran scripts it had written that sent orders to the paper account. The scripts, not I, set details such as the stock.
- Claude Code sessions run for hours, with several agents, and I do not watch every step.
- I am not a programmer. The code is reviewed by separate Claude agents. [Please confirm or correct: no human programmer has reviewed it.]
- My training or experience in investing: [describe, or "none"]. Securities license: [yes, which one / no].

The terms I am asking about, as I read them on October 13, 2026:
- Consumer Terms, section 3: a user may not use the services "To rely upon the Services, the Materials, or the Actions to buy or sell securities or to provide or receive advice about securities".
- Usage Policy effective November 12, 2026: a "qualified person" must review a "High-risk AI Recommendation" before it is "used to implement a decision". It excludes "applying a fixed rule, formula, or algorithm where the model exercises no judgment about the individual", and "Internal drafting, research, summarization, or analysis that is not the ultimate High-risk AI Recommendation delivered".

A yes or no to each number would settle it for me:

1. Do the Consumer Terms allow what I describe above while all trading is simulated?

2. Would they still allow it if the same program traded my own real money?

3. Do the Consumer Terms allow me to use Claude for research notes and proposed settings about securities, if I read them and make the decision myself?

4. When the program's fixed rules, written by Claude and approved by me, choose an order, does the "fixed rule, formula, or algorithm" exclusion apply?

5. Does the "Internal drafting, research, summarization, or analysis" exclusion cover the research notes and proposed settings that I then decide on?

6. Where review by a "qualified person" is required, can I be that person for my own account?

7. Does Anthropic require a securities license for that role when the account is my own?

8. Where review is required, is it enough that I review the rules and settings before the program runs, without reviewing each order?

9. Your help article on agents lists "unauthorized, illegal, or fraudulent financial transactions (such as brokerage or investment advisory activities)". Does that rule out Claude Code running a script, with my approval, that sends an order to my own account?

10. If I used Claude Code with a pay-as-you-go API key instead, under the Commercial Terms, would my own investing count as "consumer use", which those terms exclude?

If an answer depends on something I have not said, please tell me what. If any part of what I do now is not allowed, please say which part.

Thank you,
[your name]

MESSAGE ENDS

## Part 4: for Michael only

**Paper trading only. Research input for a human decision, never an instruction to act.** "Row" is the row in `builds/live-readiness.md` (branch `live-readiness-2026-12-22`). The last three columns are the builder's proposals, not decisions. Any change to money code needs your yes and a group 1 review.

**Silence is never a yes:** the row stays open. The builder suggests one reminder after two weeks, then bringing it back to you.

### Alpaca

| Question | Why it matters | If yes | If no | If no answer | Row |
|---|---|---|---|---|---|
| 1. No-shorting stops the second fill | Two filled exits would leave a short, which the stack cannot buy back | Close the row; keep the short alert | A short is possible live: you decide again about fix 3 (a buy to cover) | Treat a short as possible | 14, 9 |
| 2. Oversized sell refused | The last guard if shares leave just before a sale | Still confirm by the paper test | You decide again about a fresh check before each sale (entry 222) | The paper test settles paper only | 16, 13 |
| 3. Changed exits stay linked | The close-out and the trailing stop both rely on it | Close the question; still check the first live case | Do not use either on live until redesigned | Check it on the first live case, if there ever is one | 15, 11 |
| 4. Stop stays live after a partial fill | Decides whether the rest is briefly without a stop | Live is safer than paper; test that the stack handles a resized stop | Same as paper, which the stack already handles | Plan for both | 18 |
| 5. A short shows a negative count | The new short alert looks for a negative count | The fix works as built | Proposal: read `side` too | Proposal: read `side` too, as a backstop | 17 |
| 6. A key that cannot change the cap | Today's key can raise the borrowing cap | Proposal: use such a key for any live account | The cap stays a guard against accidents only | As no | 21 |
| 7. Program may use live prices | The whole design has a program reading prices | Keep the answer on file | No live use of that feed | Do not assume it is allowed | 19 |
| 8. Extra fee | Could cost far more than the 99 dollar plan | Ask the price; a new paid plan is a hard stop | Cost stays the plan's | Cost unknown | 19 |
| 9. The wait is paper only | It lengthens the time without a stop at the close | Live may be faster; measure it if live ever comes | Keep an early close-out | Assume live waits too | 20 |
| 10. Commission-free on margin | Alpaca's documents say every account opens as a margin account | No change | Add the cost to any live estimate | Cost unknown | 23 |
| 1b.1. 4 times by default | Only matters if live would borrow | Set the cap to 1 first | No change | Set the cap to 1 first anyway | 22 |
| 1b.2. Fractional brackets | Only matters for shares priced above the position size | An option for later | Whole shares stay | Whole shares stay | 24 |
| 1b.3. Streams per login | Only matters once stack D exists (the answer is a number) | 2 or more: both stacks can stream | 1: they cannot stream at once on one login | Test when D is built | 25 |

### Anthropic (all row 30)

**Read this first.** Message 2 describes what you do now, not only a future plan, so an unfavourable answer could reach today's paper work. The builder proposes that any "no" to 1 or 3, or "yes" to 9, is brought to you the same day, before more of that work is done. A reply from a support agent may not be a formal ruling: keep the reply and note who sent it.

| Question | Why it matters | If yes | If no | If no answer |
|---|---|---|---|---|
| 1. Allowed while simulated | Covers all of today's work | The Consumer Terms are settled for paper; 4 to 8 still cover the Usage Policy | Stop and decide with you what must change | Today's position, unsettled |
| 2. Allowed with real money | Must be settled before any live trade | The Consumer Terms stop being the obstacle; 4 to 8 and the hard stops remain | No live trading built this way | No live trading on an assumption |
| 3. Research and proposed settings | The daily reviews and proposals | Carry on | Stop those; decide what replaces them | Unsettled |
| 4. Fixed-rule exclusion | Decides whether orders need a qualified reviewer at all | 6 to 8 matter less for orders | 6 to 8 decide it | Assume review is needed for live |
| 5. Research exclusion | The same, for notes and settings | No formal reviewer needed for them | 6 and 7 decide it | Assume review is needed for live |
| 6. You as the reviewer | If not, an outside person is needed | Record how you review | An outside reviewer, or no live trading | Assume not, for live |
| 7. License required | You may not be able to meet it | As no to 6, unless you hold one | Your experience is what counts | Unsettled |
| 8. Review before it runs is enough | Reviewing each order is not practical at this speed | Your approval of rules and settings is the review | This design does not fit live | Assume not, for live |
| 9. Scripts that send orders | Claude's paper tests, and the two tests planned under entry 238 | No such tests, whoever starts them, until you have decided what the answer means | The tests are not ruled out by that article | Your yes for each run stays the rule |
| 10. "Consumer use" with an API key | Whether switching plans would help | Switching does not help | An API key is a possible route; it costs money, so it needs your yes | Do not switch on a guess |

### Run 3's twelve questions: what became of them

- **Kept, updated:** old 1 (now 10), old 3 (now 6), old 4 (now 7), old 5 (now 8), old 6 (now 4), old 7 (now 5), old 9 (now 9), old 10 (now 1 to 3).
- **Left out of old 4:** the minimum "training or experience". The message states yours, so the answer to 6 should cover it.
- **Dropped:** old 8 (it covered only the time before November 12, 2026); old 2, 11 and 12 (the API credit, a new API account's limits, and priority access), because the stack calls no model.

### Already answered, so not asked

- A paper-only login gets the free one-exchange feed only; one paid plan covers every account under one login (`builds/build-c-log.md`, Alpaca support's reply).
- On paper, changed exits stay linked: 11 of 11 moved take-profits on 2026-11-18, two exit pairs on 2026-11-23, and more on 2026-12-01. Question 3 therefore asks about live.
- On paper, a sell is refused when open orders already hold the shares (2026-11-17). A sell larger than the holding itself was not found on record, so question 2 stays.
