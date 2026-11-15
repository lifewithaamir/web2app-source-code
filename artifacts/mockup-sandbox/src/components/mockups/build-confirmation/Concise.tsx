import { ArrowRight, Check, Clock, Copy } from "lucide-react";
import "./_group.css";

export function Concise() {
  return (
    <div className="build-preview">
      <main className="form-wrap success-page-wrap">
        <section className="success-card card-surface">
          <div className="success-seal"><Check size={27} /></div>
          <div className="eyebrow">BUILD STATUS</div>
          <h1>Your app is building.</h1>
          <p>Save this PIN to track your build.</p>
          <div className="pin-reveal">482913</div>
          <button className="copy-pin-button" type="button"><Copy size={14} /> Copy PIN</button>
          <div className="success-expiry">PIN valid until Nov 18, 2026</div>

          <div className="build-guidance">
            <Clock size={17} />
            <div>
              <b>Build in progress</b>
              <p>Typical build: about 3 min. Updates automatically.</p>
            </div>
          </div>

          <div className="github-step-progress">
            <div className="progress-heading"><b>Live build progress</b><span>8 / 25 steps</span></div>
            <div className="progress-track"><span /></div>
            <p>Step: Set up Java</p>
            <small>Steps show tasks, not time remaining.</small>
          </div>

          <div className="apk-activity-card">
            <div className="apk-art">APK</div>
            <div>
              <div className="eyebrow">BUILDING APK</div>
              <b>Preparing your APK</b>
              <p>About 2 min left · running 1 min.</p>
              <div className="apk-meter"><span /></div>
            </div>
          </div>

          <p className="retention-copy">Profile/settings: kept 14 days. Play builds renew this period. PIN expires separately.</p>
          <div className="success-actions">
            <a className="btn-primary" href="#">Track build <ArrowRight size={15} /></a>
          </div>
          <a className="back-link" href="#">Home</a>
        </section>
      </main>
    </div>
  );
}
