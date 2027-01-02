---
name: site-audit
description: Audits one site or every site in the workspace from end to end - content, UI, accessibility, security, technical quality, performance and reliability - against crew's rules and the BestWeb.lk judging criteria as a best-practice checklist, then fixes what's safe to fix, ships it through the gate, and writes a report per site and one for the workspace. Hands each area to the crew agent that owns it and checks itself what none of them covers (wording, live status codes, external links, Unicode, the checklist). Use only when the user asks for a site audit, or a quality or best-practice audit of a site; it is long and ships changes. For one change use crew:review or /crew:ship, for one area that area's agent.
argument-hint: "[site names, or all] [full] [report only]"
---

# Site audit

One pass over a whole site, and the fixes that follow from it. The crew agents already know how to check their own area; this skill decides the order, covers what falls between them, and puts it all in one report.

**The project comes first.** Each site's `CLAUDE.md` wins over this skill, and the workspace's `CLAUDE.md` (in the folder above the repos) says what may run at once, which GitHub account to use and how to push. What's written there as decided is not a finding.

**Run it in the main conversation,** started in any site's folder: it has questions for the user along the way, and the plugin is switched on per project, not in the workspace folder.

## What was asked for

`$ARGUMENTS`, or the user's own words:

- **Which sites:** the ones named; `all` for every site in the workspace; nothing means the project you're in.
- **`full`:** also the browser runs: `npm run e2e`, the UI audit and a bug hunt. Saying `full` is the user asking for them. Without it run none of them, only the gate's own frame check, and list what that leaves unseen under **Not checked**.
- **`report only`:** audit and report, change nothing else. Otherwise fix what's safe (step 4) and ship it.

## Never

- Write to production or a live site: live checks are GET and HEAD, a few at a time. No scanners, no load, no signing in. A project's own new migration goes through `crew:build`, as always.
- Touch a repo that isn't the user's own, or one with uncommitted work in it. Audit the second read only, and say so.
- Invent a fact, a date, a quote, a credential or a picture to fill a gap. Ask for it.
- Redesign. Keep each site's look, components and features.
- Weaken a check, a test or an access rule, or silence an error, to get a pass.
- Print a secret, a cookie or anyone's personal details, in a report or in the chat. Give the file and line.
- Buy, change or redirect a domain.

## 1. Inventory

List the folders beside this one that are git repos. For each, from its files and `git remote -v`:

| Site | Folder | Address | Stack and versions | API, database, sign-in | Deploys by | In search? | Last CI run | Gate now |
| ---- | ------ | ------- | ------------------ | ---------------------- | ---------- | ---------- | ----------- | -------- |

- **Not a site:** crew itself. **A site with no address:** `template`. Run its gate and read its source, but skip the live checks and the checklist.
- **Someone else's:** a remote that isn't the user's account. List it apart and leave it alone.

Then, for each site you'll audit:

1. Read its `CLAUDE.md`, `.claude/theme.md`, its items in the workspace `backlog.md`, and its last `docs/website-quality-audit.md`. A known item isn't new: say it's still open.
2. `git status --short`, the branch, and `git fetch` to see if it's behind. Start from a clean `main` in step with GitHub.
3. `node .claude/hooks/check-crew.mjs`. If its copies of crew's templates drifted, run `npm run update:crew` first, or you'll report faults that are already fixed. With `report only`, just note the drift.
4. Run the gate (`npm run check`, from PowerShell on Windows). Its result is the "before", and it leaves a fresh `out/` for everything below. Compare its steps with the other sites': one that the others run and this site could is a finding.

**One site at a time, to the end:** audit, fix, ship and report before opening the next. A finished report is also where the work picks up again if the session stops.

## 2. Audit

Tell each agent the site's full path, that it's a **full audit** and not a diff, that it must **only report**, and what's already in the backlog.

| Area                            | Who                                                                                | When                                      |
| ------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------- |
| Security, headers, secrets      | `crew:security`                                                                    | always                                    |
| API and access map              | `crew:api`                                                                         | `functions/` exists                       |
| Schema and data health          | `crew:database`                                                                    | a D1 binding                              |
| Search and sharing              | `crew:seo`                                                                         | always (it knows which site is in search) |
| Speed                           | `crew:performance`: FCP, LCP, TBT, CLS and Speed Index, on a phone and a desktop   | always                                    |
| Docs                            | `node "${CLAUDE_PLUGIN_ROOT}/skills/docs/check.mjs" <site>`                         | always                                    |
| Every page as it opens          | `npm run e2e`, then `crew:screenshots`                                             | `full`                                    |
| Look, responsive, accessibility | `crew:bootstrap` with the UI audit                                                 | `full`                                    |
| Forms, saves, sign-in, failures | `crew:bug-hunter`                                                                  | `full`                                    |
| Wording, live site, Unicode     | you, below                                                                         | always                                    |

- The agents that only read can run side by side. Whatever starts a server or a browser (speed, e2e, the UI audit, the bug hunt) runs alone: they share the site's port and the computer's memory.
- Without `full`, don't send `crew:bootstrap` to judge the UI from source. The frame check is what you have; contrast, clipped text, focus, tap targets and the error states go under **Not checked**.

### Wording

Read the text of every public page in the built `out/`, and for text that comes from the API, the live page.

- Left-over or unfinished: lorem ipsum, TODO, "coming soon", dummy data, an empty section, a page with nothing on it.
- Out of date: a past event called next, an old job, age, price or year.
- Spelling and grammar, and one spelling of each name and term across the site. Keep the writer's voice: correct mistakes, don't rewrite.
- A title and description that say what the page shows; links and menu labels that say where they go.
- Anything offensive, defamatory, or about a person who may not want it public.
- Text, pictures or fonts copied from someone else with no licence or credit, and translations nobody has read through.

### The live site

- Every page answers 200, and an unknown address answers a real 404 with a way home.
- `http://` goes to `https://` in one step, `www.` and old addresses land where `CLAUDE.md` says, and the certificate isn't about to run out.
- The served headers are the ones in `public/_headers`, and the API's own responses have theirs.
- The live site is the last commit on `main`: the last deploy passed.
- Each external link, once. 404, 410 or no such host is broken. 401, 403, 429 and 999 usually mean the site refuses scripts: open it by hand before calling it broken.
- No debug page, source map, test endpoint or local address (`127.0.0.1`, `localhost`) in `out/` or answering live.

### Unicode

- `<meta charset="utf-8">` first in the head, the right `lang` on the page and on any passage in another language.
- No damaged text: `rg -n "\x{FFFD}|Ã[\x{80}-\x{BF}]|â€" out -g "*.html"`.
- Sinhala and Tamil are real Unicode text with a font that has the letters, never Latin letters dressed up by a legacy font (FM Abhaya and the like).
- Names in Sinhala or Tamil and emoji survive a form, the database and the page it's shown on: a unit or smoke test, or the bug hunt.

## 3. Judge

Open the code or the page behind every finding before you keep it; an agent's list is where to look, not the verdict. One cause is one finding, however many pages show it. Say how each was found: **seen** (rendered, served or measured) or **read** (source only).

| Severity     | What it means                                                                                                       | In the agents' words         |
| ------------ | ------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| **Critical** | Someone reaches data or tools they shouldn't, a secret is public, data is lost, or the site doesn't open            | blocking                     |
| **High**     | Something people come to do fails or can't be done with a keyboard, or a serious advisory ships                     | blocking, or should fix      |
| **Medium**   | It works but is wrong, confusing, slow or fragile                                                                   | should fix                   |
| **Low**      | Polish                                                                                                              | note                         |

A Critical finding doesn't wait for the report: tell the user as soon as it's confirmed. For a leaked secret, say which one and where, and that it has to be rotated. Rotating it and cleaning git history are theirs to do.

## 4. Fix

Take them in this order: security, broken features, accessibility, responsive layout, wording and metadata, speed.

**Fix without asking** when it's the smallest change that closes the finding, keeps the look and the behaviour, and has one reasonable answer.

**Ask first,** and put it under **Needs a decision**, when it changes who can see or do something, what a page says beyond a plain mistake, how it looks, an API's shape, the database, what search engines may read, or adds a dependency, a page, a feature or an outside origin.

- Give the named findings back to the agent that owns the area and ask it to fix those and nothing else. When the cause isn't clear, `crew:systematic-debugging` first.
- A security or behaviour fix gets a test at the lowest layer that can hold it (`crew:testing`): one that fails without the fix.
- **A fault in a file the sites share is fixed in crew's `templates/`,** never in a site's copy. Keep a list as you go. After the last site, change them together, push crew, then in every site `npm run update:crew`, the gate and a push. A Critical one is done at once. When the user named only some sites, don't touch the others: put the shared fault in the backlog and ask.
- What's left goes in the workspace `backlog.md` under the site, marked **Security:**, **UI:** or **Bug:** where it is one. Take out what's now fixed.

## 5. Verify and ship

1. Repeat the check that found the fault, the same way: the same request, page, measurement or script. A finding is **fixed** only with that before and after. Otherwise it's **changed, not confirmed**, and stays open.
2. Write the site's report (step 7), so that it's in the same commit.
3. `crew:build` runs the gate, commits by file name, pushes and watches the deploy. Tell it whether the user asked for the browser runs.
4. Repeat the live checks that the fixes touched, on the deployed site.

If the gate can't be made to pass honestly, push nothing for that site, say what fails, and go on to the next.

## 6. Best-practice checklist

The [BestWeb.lk judging criteria](https://bestweb.lk/evaluation-criteria/) are a good outside list of what a finished website has. They're used here for that only: the competition is for `.lk` domains, these sites aren't entering it, so leave out its entry rules, fee, logo and dates. Read the page again on each audit, since it changes; if it can't be read, use this copy from January 2027 and say so.

For each area say **strong**, **partly** or **weak**, with the finding or measurement behind it. No score: the page doesn't say how the marks inside an area are given.

| Area        | What a good site has                                                                                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Technical   | Every page reachable, a way home from each, contact details, no broken links, consistent addresses, valid HTML (W3C), WCAG, every browser and screen size, privacy policy       |
| Content     | Enough of it, varied, up to date, relevant, correct spelling and grammar, good pictures; descriptions, crawlable links, robots.txt, alt text                                    |
| Performance | Good FCP, LCP, TBT, CLS and Speed Index, on a phone and a desktop                                                                                                               |
| Design      | Clear structure, easy to use, consistent, readable fonts, media that earns its place, helpful error pages                                                                       |
| Security    | The OWASP Top 10 covered, TLS set up properly, a web application firewall (Cloudflare's, in the dashboard: an owner task)                                                       |
| To avoid    | Too many ads, offensive content, copied work or missing credit, machine translation nobody edited                                                                               |

**Not everything on their list suits a small site.** Each of these goes under **Ideas**, one line on what it would give this site's visitors, or is left out when the answer is nothing. None is a finding, and none is built in an audit:

- Site search, a feedback form, a chat box, a newsletter, a second language, newer technology for its own sake.
- Cookie consent, when the only cookie is the sign-in or there are none. Cookies that track people without asking are a real finding.
- A privacy policy, unless the site stores or sends visitors' details: then a missing one is a real finding.
- Being in search. Every site but anuja-lamahewa is kept out on purpose (`crew:seo`), so judge the rest on what people see: titles, descriptions, alt text, share cards.

## 7. Reports

Plain words, and only what was checked. They're rewritten on each audit, since git keeps the old ones.

**Each site: `docs/website-quality-audit.md`.** Run `npx prettier --write` on it in the site, because the gate checks its format. It's committed, so an open security finding says what's wrong and where, not how to use it. If the repo is public, leave open security findings out and put them only in the workspace report.

```markdown
# Website quality audit

**Audited:** <date>, commit <hash>, <with or without the browser runs>
**Result:** N finding(s): C critical, H high, M medium, L low. F fixed, R open.

## The site

Address, what it's for, stack and versions, API and data, how it deploys.

## Findings

| #   | Area | Severity | Where | Found (seen or read) | Status | Fix and files |
| --- | ---- | -------- | ----- | -------------------- | ------ | ------------- |

## Measured

| What | Before | After | How |
| ---- | ------ | ----- | --- |

## Checks run

| Check | Result |
| ----- | ------ |

## Still open

Needs a decision, then owner tasks (dashboards, domains, keys), then the rest.

## Not checked

What, and why.

## Best-practice checklist

Each area: strong, partly or weak, and why. Then ideas.
```

The gate's line can say it passed: the report is only pushed if it does.

**The workspace: `website-quality-audit.md`,** beside `backlog.md`. Git ignores new files there until `.gitignore` names them: add `!/website-quality-audit.md` the first time, and commit it in that repo. It has the inventory, then one row per site, then the rest:

| Site | Critical | High | Medium | Low | Fixed | Open | Gate | LCP, phone | Weakest area |
| ---- | -------- | ---- | ------ | --- | ----- | ---- | ---- | ---------- | ------------ |

- **In common:** faults on several sites, and what changed in crew because of them.
- **Do next:** the open items across every site, the most important first.
- **Repos left alone,** and why.

With `report only`, write both but commit and push neither.

## In your answer

The workspace table, what was fixed, every **Needs a decision** and owner task, and what wasn't checked. Leave the rest to the reports. Say "fixed" only for what step 5 confirmed, and never that a site "complies" with OWASP or WCAG: say which checks it passed.
