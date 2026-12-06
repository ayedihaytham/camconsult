---
name: camconsult-visual-verify
description: Visually verifies every CamConsult UI change with a browser (before/after screenshots on desktop and mobile, console, keyboard). Use at the end of any work on a screen, before concluding.
---

# CamConsult: mandatory visual verification

## Prerequisites
A browser automation tool: the Playwright MCP server (`claude mcp list`; if absent: `claude mcp add playwright npx @playwright/mcp@latest`) or, in the Claude desktop app, the built-in browser pane.
The app runs locally (`npm run dev`: API on 5181, web on 5180) or on the test environment named by the user. Never write credentials into code, repository files or commit messages.

## Procedure
1. **Before**: capture the affected screen at 1440 px and 390 px wide (if work has not started yet).
2. Implement the change.
3. **After**: same captures, same data. Compare and list intended and unintended differences.
4. **Console**: no new errors or warnings.
5. **Keyboard**: Tab reaches every interactive element in logical order, focus is visible, Escape closes dialogs and panels.
6. **States**: check empty, loading, error, long text, negative value.
7. **Motion**: check behaviour under `prefers-reduced-motion`.

`AGENTS.md` also asks for representative widths 375, 768, 1024 and 1440 px on responsive work.

## Report to deliver
- Screen(s) verified, sizes tested.
- Problems found and fixed.
- Remaining problems, with their severity.
- Files modified.

## Rules
- Never say "done" without after-change screenshots.
- If a screenshot shows a defect (overflow, contrast, alignment), fix it and recapture.
- If no browser tool is available, say so clearly and propose precise manual checks.
