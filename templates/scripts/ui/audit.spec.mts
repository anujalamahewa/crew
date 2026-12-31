// The UI audit: every screen (and popup) in a real browser, measured for the
// things a source review can't see - clipped text, contrast, overlapping
// siblings, unequal columns, tiny buttons, keyboard focus, axe - and
// screenshotted with each finding outlined and numbered. It also records the
// page frame (content width, h1, description line, nav, grid, buttons) and
// reports the pages that don't line up with the rest.
//
// It doesn't fail on findings: it writes e2e-ui/<device>/report.md and
// report.json for crew:bootstrap to read. Run it after a build:
//
//   npm run ui:audit                          # mobile + desktop
//   npm run ui:audit -- --project=mobile      # one device
//
// Requires @axe-core/playwright for the accessibility pass (optional: without
// it the audit says so and runs the rest).
// Shared baseline from crew's templates: don't edit per project.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import {
  imageProblems,
  layoutProblems,
  loadImages,
  popupProblems,
  watchErrors,
} from "../../e2e/checks";
import { closePopup, openPopup, popupApplies } from "../../e2e/popups";
import * as project from "../../e2e/project";
import { SCREENS } from "../../e2e/routes";
import { cutToScreenshotLimit } from "../../e2e/screenshots";
import { sessionToken } from "../../e2e/server";
import { excused } from "../../e2e/spacing";
import {
  annotate,
  auditPage,
  axeAudit,
  compareFrames,
  formatReport,
  keyboardIssues,
  unannotate,
  type Issue,
  type PageAudit,
} from "./checks";

const { BEFORE_SCREENSHOT, POPUPS, SIGN_IN_AS } = project;
const EXPECTED_FAILURES: Record<string, string> =
  (project as { EXPECTED_FAILURES?: Record<string, string> })
    .EXPECTED_FAILURES ?? {};

/** UI_ROUTES=/offers,/admin audits only those routes (and their children). */
const ONLY = (process.env.UI_ROUTES ?? "")
  .split(",")
  .map((route) => route.trim())
  .filter(Boolean);
const wanted = (route: string) =>
  !ONLY.length ||
  ONLY.some(
    (only) =>
      route === only ||
      (only !== "/" && route.startsWith(`${only.replace(/\/$/, "")}/`)),
  );
const screens = SCREENS.filter((screen) => wanted(screen.route));

test.describe.configure({ mode: "serial" });
test.setTimeout(900_000);

test("UI audit", async ({ page, context, baseURL }, info) => {
  const device = info.project.name;
  const out = join(process.cwd(), "e2e-ui", device);
  mkdirSync(out, { recursive: true });
  if (SIGN_IN_AS)
    await context.addCookies([
      {
        name: "session",
        value: sessionToken(SIGN_IN_AS),
        url: baseURL ?? "",
      },
    ]);

  const audits: PageAudit[] = [];
  const notes: string[] = [];
  const errors = watchErrors(page);
  let axeInstalled: boolean | undefined;

  const collect = async (
    screen: string,
    route: string,
    within?: Parameters<typeof auditPage>[1]["within"],
  ) => {
    const audit = await auditPage(page, { screen, route, device, within });
    const axe = await axeAudit(page, screen, within);
    if (axeInstalled === undefined) axeInstalled = axe.installed;
    audit.issues.push(...axe.issues);
    return audit;
  };

  for (const screen of screens) {
    errors.length = 0;
    const issues: Issue[] = [];
    try {
      await page.goto(screen.url, {
        waitUntil: "domcontentloaded",
        timeout: 45_000,
      });
      await page
        .waitForLoadState("networkidle", { timeout: 10_000 })
        .catch(() => undefined);
      if (screen.tab) {
        await page.getByRole("tab", { name: screen.tab }).click();
        await page
          .waitForLoadState("networkidle", { timeout: 10_000 })
          .catch(() => undefined);
      }
      await page.evaluate(() => document.fonts.ready);
      await loadImages(page);
      const images = await imageProblems(page);
      for (const problem of [...images.problems, ...images.slow])
        issues.push({
          category: "layout",
          screen: screen.name,
          where: "page",
          what: problem,
          severity: images.problems.includes(problem) ? "should-fix" : "note",
        });
      const layout = await layoutProblems(page);
      for (const problem of layout.problems)
        issues.push({
          category: "layout",
          screen: screen.name,
          where: "page",
          what: problem,
          severity: "should-fix",
        });
      if (layout.small.length)
        notes.push(
          `${screen.name}: ${layout.small.length} target(s) under 44px (${layout.small.slice(0, 3).join("; ")}${layout.small.length > 3 ? "; …" : ""})`,
        );
      if (BEFORE_SCREENSHOT) await BEFORE_SCREENSHOT(page);

      const audit = await collect(screen.name, screen.route);
      audit.issues.push(...issues);
      const expected = EXPECTED_FAILURES[screen.route];
      audit.issues.push(
        ...(await keyboardIssues(page, screen.name)),
        ...errors
          .filter((error) => !expected || !error.includes(expected))
          .map((error): Issue => ({
            category: "console",
            screen: screen.name,
            where: "page",
            what: error,
            severity: "blocking",
          })),
      );
      audits.push(audit);

      await annotate(page, audit.issues);
      await page.evaluate(() => window.scrollTo(0, 0));
      await cutToScreenshotLimit(page);
      await page.screenshot({
        path: join(out, `${screen.name}.png`),
        fullPage: true,
      });
      await unannotate(page);
    } catch (error) {
      audits.push({
        screen: screen.name,
        route: screen.route,
        device,
        frame: null,
        issues: [
          {
            category: "console",
            screen: screen.name,
            where: "page",
            what: `couldn't audit: ${error instanceof Error ? error.message : String(error)}`,
            severity: "blocking",
          },
        ],
      });
    }
  }

  for (const popup of POPUPS) {
    if (!popupApplies(popup, page.viewportSize()?.width ?? 768)) continue;
    errors.length = 0;
    try {
      const dialog = await openPopup(page, popup);
      if (!dialog) {
        notes.push(`popup-${popup.name}: skipped, needs ${popup.needs}`);
        continue;
      }
      const audit = await collect(`popup-${popup.name}`, popup.route, dialog);
      for (const problem of (await imageProblems(page)).problems)
        audit.issues.push({
          category: "layout",
          screen: audit.screen,
          where: "popup",
          what: problem,
          severity: "should-fix",
        });
      const layout = await layoutProblems(page, dialog);
      for (const problem of [
        ...layout.problems,
        ...(await popupProblems(dialog)),
      ])
        audit.issues.push({
          category: "layout",
          screen: audit.screen,
          where: "popup",
          what: problem,
          severity: "should-fix",
        });
      audit.issues.push(
        ...errors
          .filter((error) => {
            const expected = EXPECTED_FAILURES[popup.route];
            return !expected || !error.includes(expected);
          })
          .map((error): Issue => ({
            category: "console",
            screen: audit.screen,
            where: "popup",
            what: error,
            severity: "blocking",
          })),
      );
      audits.push(audit);

      await annotate(page, audit.issues, { fixed: true });
      await page.screenshot({ path: join(out, `popup-${popup.name}.png`) });
      await unannotate(page);
      await closePopup(dialog);
    } catch (error) {
      audits.push({
        screen: `popup-${popup.name}`,
        route: popup.route,
        device,
        frame: null,
        issues: [
          {
            category: "console",
            screen: `popup-${popup.name}`,
            where: "popup",
            what: `couldn't audit: ${error instanceof Error ? error.message : String(error)}`,
            severity: "blocking",
          },
        ],
      });
    }
  }

  if (axeInstalled === false)
    notes.push(
      "axe wasn't run: install @axe-core/playwright (dev) for the automated accessibility pass.",
    );
  notes.push(
    "Keyboard: the audit tabs through each page and reports missing focus rings; focus order, screen readers, forced colours and real devices still need a person.",
  );

  // Pages that leave the shared frame on purpose aren't compared.
  const { deviations } = compareFrames(
    audits.filter(
      ({ route }) => !excused(route, project.FRAME_EXCEPTIONS).size,
    ),
  );
  writeFileSync(
    join(out, "report.json"),
    `${JSON.stringify({ device, audits, deviations, notes }, null, 2)}\n`,
  );
  writeFileSync(
    join(out, "report.md"),
    formatReport(device, audits, deviations, notes),
  );

  const count = audits.reduce((sum, audit) => sum + audit.issues.length, 0);
  console.log(
    `UI audit (${device}): ${audits.length} screen(s), ${count} finding(s), ${deviations.length} frame deviation(s).`,
  );
  console.log(`Report: ${join(out, "report.md")}`);
  info.annotations.push({
    type: "ui audit",
    description: `${count} finding(s); report in e2e-ui/${device}/`,
  });
  expect(audits.length).toBeGreaterThan(0);
});
