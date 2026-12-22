# TV-DETAILS-001 — TV Details title, pinned rows and hero actions

Status: baseline for KMP TV layouts. Source revision: viptv-org/app `78db3a46`.
Applies to a title's TV Details page opened from a card. Back restores the
originating card, shelf and focus as before; loading and failure states are
unchanged.

## Title

The hero keeps the title logo as decoration and draws the title as text under it:
36/44 bold, one or two lines with an ellipsis, `text.primary`, in the hero's
800 × scale column. The logo-to-title gap is 12 × scale. The hero's top spacer is
56 × scale smaller with a logo than without (194 × scale for a series, 164 for a
film), so a one-line title keeps the actions at their 1× height; a second line
moves the content below down. A title with no logo art keeps its title text in
the logo slot at 52/60 bold.

## Pinned rows

While focus is in the Episodes row or the More Like This row, that row pins and
draws the page title above its shelf. The shared header is 154 × scale tall with
96 × scale side insets and a 56 × scale top inset, and sets the title at 36/44
bold in up to two lines with an ellipsis. Pinned More Like This is at least the
viewport height minus 96 × scale tall, so the row can scroll to the top instead
of leaving the hero half cut off. Leaving the row unpins it.

## Hero actions

Save and Restart always show their labels beside their icons, focused or not:
**Add to My List**, **Remove from My List** when saved, **Saving…** while the
save runs, and **Play from the beginning**. Each label is 24/30 bold on one line
with a 12 × scale gap after the icon; a pending save swaps the icon for a
spinner. Focus changes only the colours, never the button size or layout. The
labels are the controls' accessible names. These controls add no new focus stops
or input behavior.

## Acceptance

1. Open a movie and a series, each with a logo and without one. The title text
   is always readable, at most two lines, and a one-line title keeps the actions
   at their 1× height.
2. Move focus into Episodes, then into More Like This. Each pinned row shows the
   page title header; More Like This scrolls to the top of the viewport and
   leaving the row removes the header.
3. Focus and unfocus Save and Restart. Both labels stay visible and only the
   colours change; the saved state reads **Remove from My List** and a pending
   save reads **Saving…**.
