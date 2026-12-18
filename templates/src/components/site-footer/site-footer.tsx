// Under every page, matching the header: the site's name and year, and the
// credit. Centred on every screen: one line from 768px (iPad) up, each part
// on its own line on phones (`d-block d-md-inline`). The credit opens in the
// same tab, with no arrow. A starter: copy it once, then change the words.

import { site } from "@/lib/site";
import styles from "./site-footer.module.css";

const year = new Date().getFullYear();

export function SiteFooter() {
  return (
    // site-footer: <Snow> piles December snow on its bottom edge (layout.tsx).
    <footer
      id="site-footer"
      className={`bg-body border-top pt-3 text-center text-body-secondary ${styles.footer}`}
    >
      <div className="container">
        <p className="mb-0">
          <span className="d-block d-md-inline">
            © {year} {site.name}.
          </span>{" "}
          <span className="d-block d-md-inline">
            Built by{" "}
            <a
              className={`link-secondary ${styles.link}`}
              href="https://anujalamahewa.com/"
            >
              Anuja Lamahewa
            </a>
            .
          </span>
        </p>
      </div>
    </footer>
  );
}
