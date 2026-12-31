// Under every page, matching the header: the site's name and year, and the
// credit. Centred on every screen: one line from 768px (iPad) up, each part
// on its own line on phones (`d-block d-md-inline`). The credit opens in the
// same tab, with no arrow. Its height, padding and text size are crew's
// (#site-footer in _crew-layout.scss), the same on every site: add no spacing
// or size here. A starter: copy it once, then change the words.

import { site } from "@/lib/site";

const year = new Date().getFullYear();

export function SiteFooter() {
  return (
    <footer
      id="site-footer"
      className="bg-body border-top text-center text-body-secondary"
    >
      <div className="container">
        <p className="mb-0">
          <span className="d-block d-md-inline">
            © {year} {site.name}.
          </span>{" "}
          <span className="d-block d-md-inline">
            Built by{" "}
            <a className="link-secondary" href="https://anujalamahewa.com/">
              Anuja Lamahewa
            </a>
            .
          </span>
        </p>
      </div>
    </footer>
  );
}
