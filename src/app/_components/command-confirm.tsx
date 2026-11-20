'use client'

import { Bilingual } from '@/app/_components/bilingual'
import type { CommandConfirmation } from '@/domain/arena/command-confirm'

/**
 * The step that asks before the command area **spends** (M10-T3).
 *
 * ## What this panel is
 *
 * A confirmation of **the command** — *you are about to buy this* — and it
 * is deliberately **not** a confirmation of the plan. The plan still goes
 * through the gate it has always gone through: a person sees it and approves
 * it before anything runs (D-035). Two steps, two things confirmed, and
 * neither replaces the other.
 *
 * ## What this panel says
 *
 * **The domain's words.** Every sentence here is a string the domain built
 * (`buildCommandConfirmation`), and this file adds **none** of its own — a
 * sentence written into a view is a sentence no test can fail (rule 9).
 *
 * ## What it does not do
 *
 * It does not decide whether a command needs a confirmation. The rule lives
 * in the domain (`needsConfirmation`), and this panel is only asked to draw
 * what the domain decided.
 */
export function CommandConfirm({
  confirmation,
  onAccept,
  onCancel,
}: {
  /** What the domain said this panel shows. */
  confirmation: CommandConfirmation
  /** What the accept button does. */
  onAccept: () => void
  /** What the cancel button does. */
  onCancel: () => void
}) {
  return (
    <div
      className="arena-panel mt-3 rounded-lg border border-arena-accent p-3"
      data-testid="command-confirm"
      role="group"
      aria-label={confirmation.heading.en}
    >
      <Bilingual
        en={confirmation.heading.en}
        th={confirmation.heading.th}
        className="text-sm font-semibold text-arena-accent"
      />
      <Bilingual
        en={confirmation.what.en}
        th={confirmation.what.th}
        className="mt-1 block text-sm text-slate-200"
        wrapClassName="mt-1"
      />
      {confirmation.cost === undefined ? null : (
        <Bilingual
          en={confirmation.cost.en}
          th={confirmation.cost.th}
          className="mt-1 block text-xs text-slate-400"
          wrapClassName="mt-1"
        />
      )}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={onAccept}
          className="arena-action rounded-lg border border-arena-accent px-3 py-1 text-sm text-arena-accent"
          data-testid="command-confirm-accept"
        >
          <Bilingual en={confirmation.accept.en} th={confirmation.accept.th} />
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-arena-border px-3 py-1 text-sm text-slate-300"
          data-testid="command-confirm-cancel"
        >
          <Bilingual en={confirmation.cancel.en} th={confirmation.cancel.th} />
        </button>
      </div>
    </div>
  )
}
