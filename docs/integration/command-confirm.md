# The integration note — M10-T3 (the command area asks before it spends)

**From:** the session that built M10-T3 · **To:** the session that owns
`src/app/campaign/campaign-client.tsx` · **Milestone:** M10

## What I built, and what is already done

| file | what it is |
|---|---|
| `src/domain/arena/command-confirm.ts` | **new** — the rule (*which* commands ask) and the panel's words |
| `src/app/_components/command-confirm.tsx` | **new** — the panel |
| `src/app/_components/command-area.tsx` | **edited** — the two-step behaviour, and an **optional** `confirmFor` prop |
| `src/app/campaign/campaign-regions.tsx` | **edited** — the hunt's area hands the panel the market's facts |
| `tests/unit/command-confirm.test.ts` | **new** — 17 tests |
| `tools/proofs/m10-t3-mutation-proof.py` | **new** — 10 mutations, 10 red |

**The rule.** A command that spends the pool asks first; no other command
does; a command that cannot be used asks nothing. The command area now obeys
the domain's rule, and the panel it draws is the one the domain built.

**Fail-closed.** A caller who could not say the price gets a **shorter**
panel, never no panel — a buy that went through because the price was
missing would be a buy behind the player's back.

**This is a confirmation of the *command*, not of the *plan*.** The plan
still goes through the gate it has always gone through (D-035) — a person
sees it and approves it before anything runs. Nothing in `commands.ts` moves.

## What is left, and it is one call site in your file

The hunt's command area is rendered by `src/app/campaign/campaign-regions.tsx`
— **which is mine**, so I have already wired the area to the panel. What the
panel needs is the **market's** facts about the probe the player chose, and
the market lives on your screen.

### `src/app/campaign/campaign-client.tsx`

You already resolve the chosen probe (`resolveChosenProbe(view.market,
chosenLeadId)`). Where you render `<CampaignCommands … />`, add the `buy`
prop:

```tsx
              <CampaignCommands
                facts={facts}
                handlers={handlers}
                buy={
                  chosenProbe === undefined
                    ? undefined
                    : {
                        title: { en: chosenProbe.titleEn, th: chosenProbe.titleTh },
                        cost: chosenProbe.cost,
                        remaining: facts.actionsLeft,
                      }
                }
              />
```

**Nothing else.** `CommandFacts` does not move — the price travels as the
`buy` prop, so your M10-T2 fields stay exactly as they are.

## What the e2e will look for

- pressing `command-investigate` shows `data-testid="command-confirm"` **and
  buys nothing**;
- the panel names the probe the player chose and its price;
- `command-confirm-cancel` closes the panel and still buys nothing;
- `command-confirm-accept` buys the probe the player chose.

**The e2e file is mine** — `e2e/m10-confirm.spec.ts` — so it does not touch
your `e2e/campaign.spec.ts`.

## One word about the docs

I did not touch `docs/PROGRESS.md`, `docs/DECISIONS.md` or
`docs/LIMITATIONS.md` — they are yours. The decision this task needs is
**D-140** (the number I have claimed; my band is M1700+ and my decision
numbers are D-140+). If you would rather renumber it, say so and I will move
the citations.
