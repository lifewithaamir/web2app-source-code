import { ArrowRight, Check, Clock, Copy } from "lucide-react";
import "./_group.css";

export function Current() {
  return (
    <div className="build-preview">
      <main className="form-wrap">
        <section className="success-card card-surface">
          <div className="success-seal"><Check size={27} /></div>
          <div className="eyebrow">REQUEST RECEIVED</div>
          <h1>Your app is building.</h1>
          <p>Save this unique PIN. You’ll need it to check your build; no account is required.</p>
          <div className="pin-reveal">482913</div>
          <button className="copy-pin-button" type="button"><Copy size={14} /> Copy PIN</button>
          <div className="success-expiry">Customer build access until Nov 18, 2026</div>

          <div className="build-guidance">
            <Clock size={17} />
            <div>
              <b>We’re checking the build as it runs.</b>
              <p>Keep this page open to see progress here. Your PIN stays visible if you need to return later.</p>
            </div>
          </div>

          <div className="github-step-progress">
            <div className="progress-heading"><b>Live build progress</b><span>8 of 25 steps</span></div>
            <div className="progress-track"><span /></div>
            <p>Current step: Set up Java</p>
            <small>Step count is progress, not a time percentage.</small>
          </div>

          <div className="apk-activity-card">
            <div className="apk-art">APK</div>
            <div>
              <div className="eyebrow">APP ASSEMBLY</div>
              <b>Your APK is being assembled</b>
              <p>Recent successful native APK builds take about 3 minutes.</p>
              <div className="apk-meter"><span /></div>
            </div>
          </div>

          <p className="retention-copy">We keep your app profile, including its logo and selected settings, for up to 14 days after your request. Your PIN’s build and download access has a separate expiry.</p>
          <div className="success-actions">
            <a className="btn-primary" href="#">I have a PIN <ArrowRight size={15} /></a>
          </div>
          <a className="back-link" href="#">Back to home</a>
        </section>
      </main>
    </div>
  );
}
