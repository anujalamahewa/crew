// The devices the e2e tests use, for DEVICES in e2e/project.ts. Changing one
// here (a newer iPhone, say) changes it for every project.
// Shared baseline from crew's templates: don't edit per project.

import { devices } from "@playwright/test";

/** The iPhone (Safari, so WebKit): 402 × 681. */
export const PHONE = devices["iPhone 17"];

/** The iPhone on its side: 756 × 352, still under Bootstrap's md. */
export const PHONE_LANDSCAPE = devices["iPhone 17 landscape"];

/**
 * The most used iPad: the base iPad (10th and 11th gen) and the iPad Air,
 * 820 × 1180 in portrait (the top tablet size in the US on StatCounter,
 * 2026). Playwright has no preset for it, so it's the iPad Pro 11's Safari
 * at that size.
 */
export const IPAD = {
  ...devices["iPad Pro 11"],
  viewport: { width: 820, height: 1180 },
  screen: { width: 820, height: 1180 },
};

/** A 1080p desktop in Chrome: 1920 × 1080. */
export const DESKTOP = {
  ...devices["Desktop Chrome"],
  viewport: { width: 1920, height: 1080 },
};
