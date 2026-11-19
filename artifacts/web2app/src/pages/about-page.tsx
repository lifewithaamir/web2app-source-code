import { Link } from 'wouter';
import './about-page.css';

export function AboutPage() {
  return (
    <div className="about-page">
      <a className="about-skip-link" href="#about-main">Skip to content</a>
      <header className="about-header">
        <div className="about-header-inner">
          <Link href="/" className="about-brand" aria-label="WebToApp Cloud home">
            <img src="/webtoapp-cloud-mark.png" alt="" />
            <span>WebToApp <i>Cloud</i></span>
          </Link>
          <nav className="about-nav" aria-label="Main navigation">
            <Link href="/#how">How it works</Link>
            <a href="/guides">Guides</a>
            <a href="/faq">FAQs</a>
            <a href="/contact">Support</a>
            <a href="/create" className="about-nav-cta">Start a build <span aria-hidden="true">↗</span></a>
          </nav>
        </div>
      </header>

      <main id="about-main">
        <section className="about-hero" aria-labelledby="about-title">
          <div className="about-hero-inner">
            <div className="about-hero-copy">
              <p className="about-eyebrow"><span /> ABOUT WEBTOAPP CLOUD</p>
              <h1 id="about-title">A simpler way to bring your website <em>to Android.</em></h1>
              <p className="about-lede">WebToApp Cloud helps small businesses and site owners package the website they already have as an Android app—without losing sight of what the app is, and what it isn’t.</p>
              <div className="about-hero-actions">
                <a href="/create" className="about-button about-button-primary">Create an app <span aria-hidden="true">→</span></a>
                <a href="/status" className="about-button about-button-quiet">I have a PIN</a>
              </div>
              <div className="about-hero-note"><span className="about-note-dot" /> Your website remains the experience inside the app.</div>
            </div>
            <div className="about-hero-art" aria-label="Illustration of a website being shown on an Android phone">
              <div className="about-art-orbit about-orbit-one" />
              <div className="about-art-orbit about-orbit-two" />
              <div className="about-art-sun" />
              <div className="about-art-cloud"><span>YOUR WEBSITE</span><b>www</b></div>
              <div className="about-art-route" aria-hidden="true">·················</div>
              <div className="about-art-phone">
                <div className="about-phone-speaker" />
                <div className="about-phone-screen">
                  <div className="about-screen-bar"><i /><i /></div>
                  <div className="about-screen-site">
                    <span>YOUR SITE</span>
                    <b>Your business<br />on the go.</b>
                    <i /><i /><i />
                    <strong>Explore</strong>
                  </div>
                  <div className="about-phone-home" />
                </div>
              </div>
              <div className="about-art-label"><span>01</span> WEBSITE → APP PACKAGE</div>
            </div>
          </div>
          <div className="about-hero-bottom"><span>WEBTOAPP CLOUD</span><span>WEBSITE-TO-ANDROID BUILD SERVICE</span></div>
        </section>

        <section className="about-intro about-wrap" aria-labelledby="about-purpose">
          <div className="about-section-index">01 <span>THE IDEA</span></div>
          <div className="about-intro-copy">
            <h2 id="about-purpose">Keep the site you know.<br /><em>Give it an app-shaped home.</em></h2>
            <p>Many businesses already have the important pieces online: their pages, products, services, and updates. This service takes the address of that existing website and prepares an Android app package that displays it on a phone.</p>
            <p>It is a practical bridge between your website and an Android app—not a promise to rebuild your site, change its content, or replace the systems behind it.</p>
          </div>
          <aside className="about-quote-card">
            <span className="about-quote-mark" aria-hidden="true">“</span>
            <p>The app points back to your existing website. Your site is still where its content lives.</p>
            <span className="about-quote-rule" />
            <small>THE SHORT VERSION</small>
          </aside>
        </section>

        <section className="about-process" aria-labelledby="about-process-title">
          <div className="about-wrap">
            <div className="about-process-head">
              <div>
                <div className="about-section-index">02 <span>HOW IT WORKS</span></div>
                <h2 id="about-process-title">A clear request.<br /><em>A private way back.</em></h2>
              </div>
              <p>There’s no mystery in the hand-off. Share the details for your app, keep your PIN, and use it to return to the build status.</p>
            </div>
            <div className="about-steps">
              <article className="about-step">
                <span className="about-step-number">01</span>
                <div className="about-step-mark about-mark-url">URL</div>
                <h3>Tell us what to package</h3>
                <p>Submit your website URL and app name. Choose a theme or color, and add an optional logo. The app’s built-in controls are in English; your website keeps its own language and content.</p>
                <a href="/create" className="about-inline-link">See the request form <span aria-hidden="true">↗</span></a>
              </article>
              <article className="about-step about-step-featured">
                <span className="about-step-number">02</span>
                <div className="about-step-mark about-mark-pin">PIN<span>••••</span></div>
                <h3>Keep your build PIN</h3>
                <p>After you submit, you receive a private PIN. Save it somewhere safe; it’s how you return to see build status.</p>
                <a href="/status" className="about-inline-link">Open build status <span aria-hidden="true">↗</span></a>
              </article>
              <article className="about-step">
                <span className="about-step-number">03</span>
                <div className="about-step-mark about-mark-app"><i /><i /><i /></div>
                <h3>Get your Android package</h3>
                <p>Build times can vary. Check back with your PIN for current progress and the available next step when the build is ready.</p>
                <a href="/status" className="about-inline-link">Check a build <span aria-hidden="true">↗</span></a>
              </article>
            </div>
          </div>
        </section>

        <section className="about-boundaries about-wrap" aria-labelledby="about-boundaries-title">
          <div className="about-boundaries-heading">
            <div className="about-section-index">03 <span>WHAT TO EXPECT</span></div>
            <h2 id="about-boundaries-title">Useful to know<br /><em>before you begin.</em></h2>
            <p>A good fit starts with the right expectations. Here’s the line between packaging your site and changing how your site works.</p>
          </div>
          <div className="about-boundary-list">
            <article className="about-boundary">
              <span className="about-boundary-symbol" aria-hidden="true">+</span>
              <div><h3>Your website, displayed in an app</h3><p>The app package displays your existing website. The site’s pages and behavior remain tied to the website you provide.</p></div>
            </article>
            <article className="about-boundary">
              <span className="about-boundary-symbol" aria-hidden="true">≠</span>
              <div><h3>Not a full native rebuild</h3><p>This service packages and displays your website; it does not turn the site into a fully native Android application.</p></div>
            </article>
            <article className="about-boundary">
              <span className="about-boundary-symbol" aria-hidden="true">↗</span>
              <div><h3>Offline behavior is not guaranteed</h3><p>Your app depends on the website it displays. Do not assume the site or its features will work without an internet connection.</p></div>
            </article>
            <article className="about-boundary">
              <span className="about-boundary-symbol" aria-hidden="true">G</span>
              <div><h3>Google Play is a separate service</h3><p>Preparing an Android package and help with Google Play publishing are separate. Google reviews submissions and makes its own approval decisions.</p></div>
            </article>
          </div>
        </section>

        <section className="about-play" aria-labelledby="about-play-title">
          <div className="about-play-inner about-wrap">
            <div className="about-play-stamp" aria-hidden="true"><span>OPTIONAL</span><b>G</b></div>
            <div className="about-play-copy">
              <p className="about-eyebrow">A SEPARATE NEXT STEP</p>
              <h2 id="about-play-title">Considering Google Play?</h2>
              <p>An optional package and publishing service is available separately from the website-to-app build. It does not guarantee that an app will be approved or published: Google makes the decision.</p>
                <a href="/contact" className="about-inline-link">Ask about the service <span aria-hidden="true">↗</span></a>
            </div>
            <div className="about-play-side">
              <span>PACKAGE BUILD</span><i aria-hidden="true" />
              <span>PLAY PUBLISHING</span><small>SEPARATE SERVICE</small>
            </div>
          </div>
        </section>

        <section className="about-operator about-wrap" aria-labelledby="about-operator-title">
          <div className="about-operator-card">
            <div className="about-operator-aside">
              <span className="about-operator-monogram">CH</span>
              <span className="about-operator-caption">SERVICE OPERATOR</span>
            </div>
            <div className="about-operator-copy">
              <div className="about-section-index">04 <span>WHO’S BEHIND IT</span></div>
              <h2 id="about-operator-title">Run by <em>CH Aamir Habib.</em></h2>
              <p>WebToApp Cloud is operated by CH Aamir Habib in Pakistan. The service is built around a straightforward idea: help site owners get an Android package from the website they already maintain.</p>
              <div className="about-operator-links">
                 <a href="/privacy-policy">Privacy policy <span aria-hidden="true">↗</span></a>
                 <a href="/terms">Terms of service <span aria-hidden="true">↗</span></a>
                 <a href="/contact">Contact <span aria-hidden="true">↗</span></a>
              </div>
            </div>
          </div>
        </section>

        <section className="about-final-cta" aria-labelledby="about-next-title">
          <div className="about-wrap about-final-inner">
            <div>
              <p className="about-eyebrow"><span /> READY WHEN YOU ARE</p>
              <h2 id="about-next-title">Start with the site<br /><em>you already have.</em></h2>
              <p>Bring your URL and app details. We’ll give you a private PIN to check the build.</p>
            </div>
            <div className="about-final-actions">
              <a href="/create" className="about-button about-button-primary">Start a build <span aria-hidden="true">→</span></a>
              <a href="/status" className="about-button about-button-light">Already requested? Check status</a>
              <small>Build-time estimates can vary.</small>
            </div>
            <div className="about-final-ornament" aria-hidden="true"><span /><i /><b /></div>
          </div>
        </section>
      </main>

      <footer className="about-footer">
        <div className="about-footer-inner">
          <Link href="/" className="about-footer-brand">WebToApp <i>Cloud</i></Link>
          <span>Practical apps for the businesses behind the web.</span>
          <nav aria-label="Legal and service links">
             <a href="/privacy-policy">Privacy</a>
             <a href="/terms">Terms</a>
             <a href="/contact">Contact</a>
          </nav>
          <small>© {new Date().getFullYear()} WebToApp Cloud · Operated by CH Aamir Habib, Pakistan</small>
        </div>
      </footer>
    </div>
  );
}
