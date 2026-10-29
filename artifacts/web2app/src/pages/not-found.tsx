import { Cloud, ArrowLeft, Smartphone } from 'lucide-react';
import { Link } from 'wouter';
import { LocalizedTree, SiteLanguageSelect } from '@/lib/i18n';

export default function NotFound() {
  return (
    <LocalizedTree><div className="not-found-page">
      <div className="not-found-brand"><span><Cloud/><Smartphone/></span><b>WebToApp <i>Cloud</i></b><SiteLanguageSelect/></div>
      <main className="not-found-card card-surface" data-testid="page-not-found">
        <div className="not-found-graphic"><Cloud size={57}/><span>404</span></div>
        <div className="eyebrow">THIS ROUTE DOESN’T EXIST</div>
        <h1>Looks like this page<br/>drifted away.</h1>
        <p>The address may be out of date, or you may have followed a link that moved.</p>
        <Link href="/" className="btn-primary" data-testid="link-not-found-home"><ArrowLeft size={16}/> Back to WebToApp Cloud</Link>
      </main>
    </div></LocalizedTree>
  );
}
