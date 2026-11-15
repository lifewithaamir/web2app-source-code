import "./_group.css";

export function CleanerMobileFooter() {
  return (
    <div className="clean-footer">
      <footer className="site-footer">
        <div className="footer shell">
          <div className="footer-main">
            <div className="footer-brand">
              <a className="brand-lockup" href="/">
                <span className="brand-mark">
                  <img src="/__mockup/images/webtoapp-cloud-mark.png" alt="" />
                  <svg className="brand-motion-overlay" viewBox="0 0 64 64" aria-hidden="true">
                    <path className="brand-motion-cloud" d="M15 31c0-6 5-11 11-11 3 0 6 1 8 4 2-2 5-3 8-3 7 0 12 5 12 12 0 6-5 11-12 11H27c-7 0-12-5-12-12Z" />
                    <path className="brand-motion-route" d="M11 43h16c7 0 7-18 17-18h8" />
                  </svg>
                </span>
                <span className="brand-name">WebToApp <i>Cloud</i></span>
              </a>
              <p>Practical apps for the businesses behind the web.</p>
            </div>
            <nav className="footer-nav" aria-label="Footer navigation">
              <span className="footer-label">Explore</span>
              <a href="/#how">How it works</a>
              <a href="/create">Start a build</a>
              <a href="/status">Check a build</a>
              <a href="/about">About WebToApp Cloud</a>
            </nav>
            <nav className="footer-nav footer-legal-nav" aria-label="Legal information">
              <span className="footer-label">Information</span>
              <a href="/privacy-policy">Privacy policy</a>
              <a href="/terms">Terms of service</a>
            </nav>
            <div className="footer-support">
              <span className="footer-label">Support</span>
              <div className="footer-contacts">
                <a href="#support">Ask a question <span aria-hidden="true">↗</span></a>
              </div>
            </div>
          </div>
          <div className="footer-bottom">
            <span>© 2026 WebToApp Cloud. All rights reserved.</span>
            <div className="footer-attribution">
              <span className="footer-credit">Developed by <strong>CH Aamir Habib</strong></span>
              <span className="footer-right">· Built for a good first launch.</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
