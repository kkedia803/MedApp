# MedApp

Instructions for coding agents (Codex reads this file; Claude Code reads it via
`CLAUDE.md`). Keep it short, true and current. Global rules for how Claude Code
and Codex work together live in the agent kit and apply on top of this file.

## Overview
TODO: one paragraph on what this app does and who uses it.

## Stack
TODO: languages, frameworks, database, hosting.

## Commands
Run these from the repo root. Only list commands that have been verified to work.
- Install: TODO
- Dev server: TODO
- Test: TODO
- Lint / format: TODO
- Type-check: TODO

## Structure
TODO: the main folders and what lives in each.

## Conventions
TODO: naming, patterns to follow, libraries to prefer or avoid.

## Project rules
- Never commit secrets or `.env` files; read config from environment variables.
- Never put real personal data in code, fixtures, logs or prompts; use made-up test data.
- Every new feature or bug fix comes with a test.

## Workflow
- Plan: `docs/PLAN.md`. Tasks and owners: `docs/TASKS.md`. Latest state: `docs/HANDOFF.md`.
- One task per branch (`claude/<task>` or `codex/<task>`); the other agent reviews before merge.
