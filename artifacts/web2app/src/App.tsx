import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  setBaseUrl, useHealthCheck, useGetPublicConfig, useCreateCaptcha, useRequestUploadUrl, useRecordContactClick,
  useCreateAppRequest, useAccessAppStatus, useGetCurrentAppStatus, useDownloadCurrentApp,
  useAdminLogin, useGetAdminSession, useAdminLogout, useGetAdminDashboard, useListAdminApps,
  useUpdateAdminApp, useListPaymentMethods, useCreatePaymentMethod, useUpdatePaymentMethod,
  useDeletePaymentMethod, useListContacts, useCreateContact, useUpdateContact, useDeleteContact,
  getGetCurrentAppStatusQueryKey, getListAdminAppsQueryKey, getListPaymentMethodsQueryKey, getListContactsQueryKey,
} from '@workspace/api-client-react';
import type { AppRequestInput, Contact, ContactInput, PaymentMethod, PaymentMethodInput } from '@workspace/api-client-react';
import {
  ArrowDownToLine, ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, CircleHelp, Cloud,
  ExternalLink, Globe2, LockKeyhole, Menu, RefreshCw, ShieldCheck, Smartphone, UploadCloud,
  X, LayoutDashboard, AppWindow, Settings2, LogOut, Plus, Pencil, Trash2, Search, Eye, EyeOff,
} from 'lucide-react';
import { Link, Route, Switch, Router as WouterRouter, useLocation } from 'wouter';
import NotFound from '@/pages/not-found';

const client = new QueryClient();
setBaseUrl(import.meta.env.VITE_API_BASE_URL?.trim() || null);
const languages = [
  ['en','English'],['es','Spanish'],['fr','French'],['de','German'],['it','Italian'],
  ['nl','Dutch'],['pt','Portuguese'],['pl','Polish'],['tr','Turkish'],['ar','Arabic'],
  ['ur','Urdu'],['ru','Russian'],['zh','Chinese'],['ja','Japanese'],['ko','Korean'],
] as const;

function Brand({ small = false }: { small?: boolean }) {
  return <Link href="/" data-testid="link-brand" className="brand-lockup">
    <span className="brand-mark"><Cloud size={small ? 20 : 22} strokeWidth={2.5}/><Smartphone size={12} strokeWidth={2.5} className="brand-phone"/></span>
    <span className="brand-name">WebToApp <i>Cloud</i></span>
  </Link>;
}
function PublicHeader() {
  const [open, setOpen] = useState(false);
  return <header className="public-header shell">
    <Brand/>
    <button className="icon-button mobile-menu" aria-label="Toggle navigation" data-testid="button-menu" onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</button>
    <nav className={`public-nav ${open ? 'nav-open' : ''}`}>
      <Link href="/#how" data-testid="link-how">How it works</Link>
      <Link href="/status" data-testid="link-status">Check a build</Link>
      <Link href="/admin/login" data-testid="link-admin">Admin</Link>
      <Link href="/create" className="nav-cta" data-testid="link-start">Start a build <ArrowRight size={15}/></Link>
    </nav>
  </header>;
}
function Footer() {
  const cfg=useGetPublicConfig();
  const trackContact=useRecordContactClick();
  const contacts=cfg.data?.contacts||[];
  return <footer className="footer shell"><Brand small/><span>Practical apps for the businesses behind the web.</span><div className="footer-contacts">{contacts.map((contact,index)=><a key={`${contact.category}-${index}`} href={`https://wa.me/${contact.phoneNumber.replace(/\D/g,'')}?text=${encodeURIComponent(contact.messageTemplate)}`} onClick={()=>trackContact.mutate({data:{category:contact.category}})} target="_blank" rel="noreferrer" data-testid={`link-support-contact-${index}`}>{contact.labelName}<ExternalLink size={11}/></a>)}</div><span className="footer-right">Built for a good first launch.</span></footer>;
}
function PublicFrame({ children }: { children: ReactNode }) {
  return <div className="public-page"><PublicHeader/>{children}<Footer/></div>;
}
function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
function LoadError({ retry, message }: { retry: () => void; message?: string }) {
  return <div className="error-box" role="alert" data-testid="state-error">{message || 'We could not load this right now.'} <button className="inline-retry" onClick={retry} data-testid="button-retry"><RefreshCw size={13}/> Try again</button></div>;
}
function Captcha({ image, onRefresh, disabled }: { image?: string; onRefresh: () => void; disabled?: boolean }) {
  return <div className="captcha-line">
    <div className="captcha-image" data-testid="captcha-image">{image ? <img src={image} alt="Security check"/> : <span>Loading check…</span>}</div>
    <button type="button" className="captcha-refresh" onClick={onRefresh} disabled={disabled} aria-label="Refresh security check" data-testid="button-refresh-captcha"><RefreshCw size={16}/></button>
  </div>;
}

function Home() {
  const cfg = useGetPublicConfig();
  useHealthCheck();
  return <PublicFrame>
    <main>
      <section className="hero shell">
        <div className="hero-copy page-enter">
          <div className="eyebrow"><span className="eyebrow-dot"/> YOUR WEBSITE, READY FOR ANDROID</div>
          <h1>Give your website<br/><em>a place on their phone.</em></h1>
          <p className="hero-text">Turn the website you already own into a launchable Android app. No account to make. No email to wait for. Just a PIN to follow your build.</p>
          <div className="hero-actions">
            <Link href="/create" className="btn-primary" data-testid="link-create-app">Make my app <ArrowRight size={17}/></Link>
            <Link href="/status" className="btn-quiet" data-testid="link-check-status">I have a PIN <ArrowRight size={16}/></Link>
          </div>
          {cfg.isLoading ? <div className="fee-skeleton" data-testid="state-config-loading"/> : cfg.isError ? <div className="fee-note fee-error" data-testid="state-config-error">Pricing details are temporarily unavailable.</div> :
            <p className="fee-note" data-testid="text-download-fee"><ShieldCheck size={15}/> {cfg.data?.downloadFeeUsd ? <>A one-time ${cfg.data.downloadFeeUsd.toFixed(2)} download and handling fee applies when your app is ready.</> : <>Any download or handling fee will be shown clearly before you submit.</>}</p>}
        </div>
        <div className="hero-art page-enter delay-2" aria-label="Cloud phone illustration">
          <div className="art-sun"/><div className="art-cloud cloud-drift"><Cloud size={158} strokeWidth={1.3}/><span>your site</span></div>
          <div className="art-path path-a"/><div className="art-path path-b"/>
          <div className="art-phone"><div className="phone-speaker"/><div className="phone-screen"><div className="screen-top"><span/><span/></div><div className="screen-cloud"><Cloud size={38}/></div><div className="screen-lines"><i/><i/><i/></div><div className="screen-action"/></div></div>
          <div className="art-stamp"><Check size={16}/><span>PIN protected</span></div>
          <div className="art-caption">From browser<br/>to pocket.</div>
        </div>
      </section>
      <section className="proof-strip shell"><div><strong>01</strong><span>No account needed</span></div><div><strong>02</strong><span>Six-digit build PIN</span></div><div><strong>03</strong><span>Your website stays yours</span></div></section>
      <section id="how" className="how-section shell">
        <div className="section-heading"><div><div className="eyebrow">A SMALL, CLEAR PROCESS</div><h2>Three steps.<br/><em>Then it’s yours.</em></h2></div><p>We keep the process straightforward, so you can get back to the work of running your business.</p></div>
        <div className="steps-grid">
          <article className="step-card"><span className="step-index">01 / DETAILS</span><div className="step-icon"><Globe2/></div><h3>Start with your website</h3><p>Share your URL, choose a name and color, then pick the languages your customers use.</p></article>
          <article className="step-card step-featured"><span className="step-index">02 / BUILD</span><div className="step-icon"><Cloud/></div><h3>We prepare the app</h3><p>Keep your six-digit PIN. Use it whenever you want to revisit the build status.</p></article>
          <article className="step-card"><span className="step-index">03 / LAUNCH</span><div className="step-icon"><Smartphone/></div><h3>Install and share</h3><p>When it’s ready, unlock the download and install your Android app on a device.</p></article>
        </div>
      </section>
      <section className="trust-band"><div className="shell trust-inner"><div className="trust-icon"><LockKeyhole/></div><div><div className="eyebrow">NO INBOX REQUIRED</div><h2>Your PIN is your key.</h2><p>We don’t ask customers to create an account or provide an email address. Save your PIN somewhere safe—it’s how you return to this build.{cfg.data&&cfg.data.playStoreOfferUsd>0?` Optional Play Store publishing support is available for $${cfg.data.playStoreOfferUsd.toFixed(2)}.`:''}</p></div><Link href="/status" className="btn-quiet" data-testid="link-return-to-build">Return to a build <ArrowRight size={16}/></Link></div></section>
    </main>
  </PublicFrame>;
}

function CreatePage() {
  const cfg = useGetPublicConfig();
  const cap = useCreateCaptcha();
  const upload = useRequestUploadUrl();
  const submit = useCreateAppRequest();
  const [name,setName] = useState(''); const [url,setUrl] = useState('');
  const [color,setColor] = useState('#2678c9'); const [selected,setSelected] = useState<string[]>(['en']);
  const [defaultLang,setDefaultLang] = useState('en'); const [logo,setLogo] = useState('');
  const [captchaAnswer,setCaptchaAnswer] = useState(''); const [complete,setComplete] = useState<{pin:string;expiresAt:string}|null>(null);
  useEffect(() => { cap.mutate(); }, []);
  const challenge = cap.data;
  const refresh = () => {setCaptchaAnswer(''); cap.mutate();};
  const toggleLanguage = (code: string) => {
    const next = selected.includes(code) ? selected.filter(x => x !== code) : [...selected,code];
    if (next.length) {setSelected(next); if (!next.includes(defaultLang)) setDefaultLang(next[0]);}
  };
  const uploadLogo = async (file?: File) => {
    if (!file || !challenge) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) { alert('Choose a PNG, JPG or WebP image under 5 MB.'); return; }
    try {
      const signed = await upload.mutateAsync({data:{captchaId:challenge.id,captchaAnswer,fileName:file.name,contentType:file.type as 'image/png'|'image/jpeg'|'image/webp',sizeBytes:file.size,purpose:'app_logo'}});
      const result = await fetch(signed.uploadUrl,{method:'PUT',headers:{'Content-Type':file.type},body:file});
      if (!result.ok) throw new Error('The image could not be uploaded. Please try again.');
      setLogo(signed.objectKey);
    } catch (err) { alert(errorMessage(err)); }
  };
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!challenge) return;
    const cleanUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    const input: AppRequestInput = {appName:name.trim(),websiteUrl:cleanUrl,themeColor:color,logoObjectKey:logo||null,selectedLanguages:selected as AppRequestInput['selectedLanguages'],defaultLanguage:defaultLang as AppRequestInput['defaultLanguage'],captchaId:challenge.id,captchaAnswer};
    submit.mutate({data:input},{onSuccess:created=>setComplete({pin:created.pin,expiresAt:created.expiresAt})});
  };
  if (complete) return <PublicFrame><main className="form-wrap shell page-enter"><div className="success-card card-surface"><div className="success-seal"><Check size={28}/></div><div className="eyebrow">REQUEST RECEIVED</div><h1>Your build has a PIN.</h1><p>Keep this six-digit number. It’s the only thing you need to check the build again.</p><div className="pin-reveal font-mono" data-testid="text-created-pin">{complete.pin}</div><div className="success-expiry">Available until {new Date(complete.expiresAt).toLocaleDateString()}</div><Link className="btn-primary" href="/status" data-testid="link-view-status">Check build status <ArrowRight size={16}/></Link><Link href="/" className="back-link" data-testid="link-home">Back to home</Link></div></main></PublicFrame>;
  return <PublicFrame><main className="form-wrap shell page-enter"><div className="form-intro"><Link href="/" className="back-link" data-testid="link-back-home"><ArrowLeft size={15}/> Home</Link><div className="eyebrow">NEW ANDROID BUILD</div><h1>Let’s make it <em>yours.</em></h1><p>Start with the website you already have. No account, no email—just the details we need.</p></div>
    <form className="builder-form card-surface" onSubmit={onSubmit} data-testid="form-create-app">
      <div className="form-step-title"><span>01</span><div><b>App details</b><small>The name and website customers know</small></div></div>
      <div className="field-grid mobile-stack">
        <label><span className="label">App name</span><input className="field" data-testid="input-app-name" value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={60} placeholder="e.g. Northside Bakery"/></label>
        <label><span className="label">Website address</span><input className="field" data-testid="input-website-url" value={url} onChange={e=>setUrl(e.target.value)} required type="url" placeholder="https://yourbusiness.com"/></label>
      </div>
      <div className="field-grid mobile-stack">
        <label><span className="label">App color</span><span className="color-field"><input type="color" value={color} onChange={e=>setColor(e.target.value)} aria-label="App theme color" data-testid="input-theme-color"/><input className="field color-code font-mono" value={color} onChange={e=>setColor(e.target.value)} pattern="#[0-9A-Fa-f]{6}" data-testid="input-theme-color-code"/></span></label>
        <label><span className="label">App logo <span className="optional">Optional</span></span><span className="upload-wrap"><UploadCloud size={18}/><span>{logo ? 'Logo uploaded' : 'Choose PNG, JPG or WebP · up to 5 MB'}</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>uploadLogo(e.target.files?.[0])} data-testid="input-logo-file" aria-label="Upload app logo"/></span></label>
      </div>
      <div className="form-step-title form-step-languages"><span>02</span><div><b>Languages</b><small>Choose what your app should support</small></div></div>
      <div className="language-list">{languages.map(([code,label])=><label className={`language-choice ${selected.includes(code)?'selected':''}`} key={code} data-testid={`language-option-${code}`}><input type="checkbox" checked={selected.includes(code)} onChange={()=>toggleLanguage(code)}/><span className="check-square">{selected.includes(code)&&<Check size={12}/>}</span>{label}</label>)}</div>
      <label className="default-language"><span className="label">Default language</span><select className="field" value={defaultLang} onChange={e=>setDefaultLang(e.target.value)} data-testid="select-default-language">{languages.filter(([code])=>selected.includes(code)).map(([code,label])=><option key={code} value={code}>{label}</option>)}</select></label>
      <div className="form-step-title form-step-languages"><span>03</span><div><b>One last check</b><small>Help us keep automated requests out</small></div></div>
      <div className="captcha-area"><Captcha image={challenge?.imageDataUrl} onRefresh={refresh} disabled={cap.isPending}/><label className="captcha-input"><span className="label">Enter the 4 characters shown</span><input className="field font-mono" value={captchaAnswer} onChange={e=>setCaptchaAnswer(e.target.value.replace(/\D/g,'').slice(0,4))} inputMode="numeric" maxLength={4} required data-testid="input-captcha-answer" placeholder="0000"/></label></div>
      {submit.isError && <LoadError retry={()=>submit.reset()} message={errorMessage(submit.error)}/>}
      <div className="fee-disclosure" data-testid="notice-fee-disclosure"><ShieldCheck size={18}/><div><b>Clear pricing, before you submit.</b><p>{cfg.isLoading ? 'Loading current fee details…' : cfg.isError ? 'Current pricing must load before you can submit your request.' : cfg.data!.downloadFeeUsd > 0 ? `A mandatory one-time $${cfg.data!.downloadFeeUsd.toFixed(2)} download and handling fee applies when the app is ready. You are not charged by submitting this request.` : 'There is no mandatory download or handling fee for this request.'}</p></div></div>
      {cfg.isError&&<LoadError retry={()=>cfg.refetch()} message="Could not load current pricing. Please retry before submitting."/>}
      <button className="btn-primary submit-wide" type="submit" disabled={submit.isPending||!challenge||!cfg.data} data-testid="button-submit-app">{submit.isPending?'Sending your request…':'Request my app'} <ArrowRight size={17}/></button>
      <p className="form-footnote"><LockKeyhole size={13}/> Your PIN is shown once after submission. Save it somewhere safe.</p>
    </form>
  </main></PublicFrame>;
}

function StatusPage() {
  const cap = useCreateCaptcha(); const access = useAccessAppStatus(); const qc = useQueryClient();
  const config = useGetPublicConfig();
  const trackContact = useRecordContactClick();
  const [pin,setPin] = useState(''); const [answer,setAnswer] = useState('');
  const current = useGetCurrentAppStatus({query:{enabled:false,queryKey:getGetCurrentAppStatusQueryKey()}});
  const download = useDownloadCurrentApp({query:{enabled:false,queryKey:['/api/apps/current/download']}});
  useEffect(()=>{cap.mutate();},[]);
  const submit = (e:FormEvent) => {e.preventDefault(); if (!cap.data)return; access.mutate({data:{pin,captchaId:cap.data.id,captchaAnswer:answer}},{onSuccess:()=>{qc.invalidateQueries({queryKey:getGetCurrentAppStatusQueryKey()});current.refetch();setAnswer('');}});};
  const doDownload = async () => {
    const result = await download.refetch();
    if (result.data) {const href=URL.createObjectURL(result.data);const a=document.createElement('a');a.href=href;a.download=`${current.data?.appName||'android-app'}.apk`;a.click();URL.revokeObjectURL(href);}
  };
  const status=current.data;
  const unlockContacts=config.data?.contacts.filter(contact=>contact.category==='unlock_download')||[];
  return <PublicFrame><main className="status-wrap shell page-enter"><div className="status-heading"><div><Link href="/" className="back-link" data-testid="link-status-home"><ArrowLeft size={15}/> Home</Link><div className="eyebrow">YOUR BUILD, AT A GLANCE</div><h1>Where’s your app?</h1><p>Enter the PIN you received when you requested your build.</p></div><div className="status-illustration"><Cloud/><Smartphone/></div></div>
    {!status ? <form className="status-access card-surface" onSubmit={submit} data-testid="form-status-access"><div className="form-step-title"><span><LockKeyhole size={18}/></span><div><b>Open your build</b><small>Your six-digit PIN is your access key</small></div></div>
      <label><span className="label">Six-digit PIN</span><input className="field pin-input font-mono" inputMode="numeric" autoComplete="one-time-code" value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,'').slice(0,6))} maxLength={6} required placeholder="— — — — — —" data-testid="input-pin"/></label>
      <Captcha image={cap.data?.imageDataUrl} onRefresh={()=>{setAnswer('');cap.mutate();}} disabled={cap.isPending}/>
      <label><span className="label">Enter the 4 characters shown</span><input className="field font-mono" inputMode="numeric" value={answer} onChange={e=>setAnswer(e.target.value.replace(/\D/g,'').slice(0,4))} maxLength={4} required data-testid="input-status-captcha"/></label>
      {access.isError&&<LoadError retry={()=>access.reset()} message={errorMessage(access.error)}/>}
      <button className="btn-primary submit-wide" disabled={access.isPending||pin.length!==6} data-testid="button-access-status">{access.isPending?'Checking PIN…':'View build status'} <ArrowRight size={16}/></button>
      <p className="form-footnote"><CircleHelp size={13}/> PIN not working? Check all six digits and refresh the security check.</p>
    </form> : <section className="status-result card-surface" data-testid="status-build-result">
      <div className="result-top"><div><div className="eyebrow">BUILD STATUS</div><h2 data-testid="text-status-app-name">{status.appName}</h2></div><span className={`status-pill status-${status.status}`} data-testid="status-build">{status.status==='ready'?<Check size={13}/>:<span className="status-dot"/>}{status.status}</span></div>
      <a href={status.websiteUrl} target="_blank" rel="noreferrer" className="site-link" data-testid="link-status-website">{status.websiteUrl}<ExternalLink size={14}/></a>
      <div className="status-progress"><div className={`progress-step active ${status.status!=='queued'?'done':''}`}><span>{status.status==='queued'?'1':<Check size={13}/>}</span><small>Request received</small></div><i className={status.status!=='queued'?'done':''}/><div className={`progress-step ${status.status==='building'||status.status==='ready'?'active':''} ${status.status==='ready'?'done':''}`}><span>{status.status==='ready'?<Check size={13}/>:2}</span><small>Building</small></div><i className={status.status==='ready'?'done':''}/><div className={`progress-step ${status.status==='ready'?'active done':''}`}><span>{status.status==='ready'?<Check size={13}/>:3}</span><small>Ready</small></div></div>
      {status.errorMessage&&<div className="error-box" data-testid="text-status-error">{status.errorMessage}</div>}
      <div className={`unlock-panel ${status.isUnlocked?'unlocked':''}`}><div><b>{status.isUnlocked?'Your app is ready to download':status.status==='ready'?'Your download is ready to unlock':'Your download is not unlocked yet'}</b><p>{status.isUnlocked?'Install your APK on an Android device and share it with your customers.':status.status==='ready'&&config.data?config.data.downloadFeeUsd>0?`A one-time $${config.data.downloadFeeUsd.toFixed(2)} download and handling fee applies. Follow the payment instructions below, then contact support with your PIN.`:'Your app is ready. Contact support to request download access.':'Your APK will appear here when the build is complete.'}</p></div>{status.isUnlocked&&status.status==='ready'&&<button className="btn-primary" onClick={doDownload} disabled={download.isFetching} data-testid="button-download-app"><ArrowDownToLine size={16}/>{download.isFetching?'Preparing…':'Download APK'}</button>}</div>
      {status.status==='ready'&&!status.isUnlocked&&<section className="payment-instructions" data-testid="section-payment-instructions">
        <div className="payment-instructions-heading"><span className="eyebrow">UNLOCK YOUR DOWNLOAD</span><h3>Payment instructions</h3><p>After sending payment, message support with your app name and six-digit PIN. Your download will unlock after it is confirmed.</p></div>
        {config.isLoading?<div className="payment-loading">Loading available payment methods…</div>:config.isError?<LoadError retry={()=>config.refetch()} message="Payment instructions could not be loaded."/>:config.data?.paymentMethods.length?<div className="payment-method-grid">{config.data.paymentMethods.map((method,index)=><article className="payment-method-card" key={`${method.currencyName}-${index}`} data-testid={`public-payment-method-${index}`}><div><b>{method.currencyName}</b>{method.extraDetails&&<p>{method.extraDetails}</p>}</div>{method.qrUrl&&<img src={method.qrUrl} alt={`${method.currencyName} payment QR code`} loading="lazy"/>}</article>)}</div>:<p className="payment-empty" data-testid="empty-public-payment-methods">No payment methods are configured yet. Please contact support before sending any payment.</p>}
        {unlockContacts.length>0&&<div className="unlock-contact-list">{unlockContacts.map((contact,index)=><a className="btn-primary" key={`${contact.phoneNumber}-${index}`} href={`https://wa.me/${contact.phoneNumber.replace(/\D/g,'')}?text=${encodeURIComponent(contact.messageTemplate.replaceAll('{PIN}',status.pin).replaceAll('{APP_NAME}',status.appName))}`} onClick={()=>trackContact.mutate({data:{category:contact.category}})} target="_blank" rel="noreferrer" data-testid={`link-unlock-contact-${index}`}>Contact {contact.labelName}<ExternalLink size={15}/></a>)}</div>}
        {!unlockContacts.length&&!config.isLoading&&!config.isError&&<p className="payment-empty" data-testid="empty-unlock-contact">No download-support contact is configured. Please try again later.</p>}
      </section>}
      {download.isError&&<LoadError retry={doDownload} message={errorMessage(download.error)}/>}
      <div className="status-meta"><span>PIN <b className="font-mono">{status.pin}</b></span><span>Created {new Date(status.createdAt).toLocaleDateString()}</span><span>Expires {new Date(status.expiresAt).toLocaleDateString()}</span></div>
      <button className="text-button" onClick={()=>{qc.removeQueries({queryKey:getGetCurrentAppStatusQueryKey()});}} data-testid="button-check-another">Check another PIN</button>
    </section>}
  </main></PublicFrame>;
}

function AdminLogin() {
  const session=useGetAdminSession(); const login=useAdminLogin(); const [,go]=useLocation();
  const [username,setUsername]=useState('');const [password,setPassword]=useState('');const [show,setShow]=useState(false);
  useEffect(()=>{if(session.data?.authenticated)go('/admin/dashboard');},[session.data]);
  const submit=(e:FormEvent)=>{e.preventDefault();login.mutate({data:{username,password}},{onSuccess:()=>{session.refetch();go('/admin/dashboard');}});};
  return <div className="admin-login-page"><div className="admin-login-brand"><Brand/><span>OPERATIONS CONSOLE</span></div><div className="admin-login-card card-surface page-enter"><div className="admin-lock"><LockKeyhole/></div><div className="eyebrow">AUTHORIZED ACCESS ONLY</div><h1>Welcome back.</h1><p>Sign in to manage app requests and service settings.</p>
    <form onSubmit={submit} className="login-form"><label><span className="label">Username</span><input className="field" autoComplete="username" required value={username} onChange={e=>setUsername(e.target.value)} data-testid="input-admin-username"/></label><label><span className="label">Password</span><span className="password-field"><input className="field" type={show?'text':'password'} autoComplete="current-password" required minLength={12} value={password} onChange={e=>setPassword(e.target.value)} data-testid="input-admin-password"/><button type="button" aria-label="Toggle password visibility" onClick={()=>setShow(!show)} data-testid="button-toggle-password">{show?<EyeOff size={16}/>:<Eye size={16}/>}</button></span></label>
      {login.isError&&<LoadError retry={()=>login.reset()} message={errorMessage(login.error)}/>}<button className="btn-primary submit-wide" disabled={login.isPending} data-testid="button-admin-login">{login.isPending?'Signing in…':'Sign in'} <ArrowRight size={16}/></button></form>
    <div className="session-note"><ShieldCheck size={15}/> Admin sessions expire after 15 minutes of inactivity.</div><Link href="/" className="back-link" data-testid="link-admin-home"><ArrowLeft size={15}/> Return to WebToApp Cloud</Link></div></div>;
}

function AdminGate({children}: {children:ReactNode}) {
  const session=useGetAdminSession(); const [,go]=useLocation();
  useEffect(()=>{if(!session.isLoading&&!session.data?.authenticated)go('/admin/login');},[session.isLoading,session.data]);
  if(session.isLoading)return <div className="admin-loading"><div className="skeleton-bar"/><div className="skeleton-bar short"/><div className="skeleton-grid"><i/><i/><i/></div></div>;
  if(session.isError)return <div className="admin-loading"><LoadError retry={()=>session.refetch()} message="Could not confirm your admin session."/></div>;
  if(!session.data?.authenticated)return null;
  return <>{children}</>;
}
function AdminShell({children,active}:{children:ReactNode;active:string}) {
  const session=useGetAdminSession();const logout=useAdminLogout();const [,go]=useLocation();
  const logoutRef=useRef(logout.mutate);logoutRef.current=logout.mutate;
  const goRef=useRef(go);goRef.current=go;
  const sessionRefreshRef=useRef(session.refetch);sessionRefreshRef.current=session.refetch;
  useEffect(()=>{
    if(!session.data?.authenticated)return;
    let timer:ReturnType<typeof setTimeout>;
    const expire=()=>logoutRef.current(undefined,{onSuccess:()=>{sessionRefreshRef.current();goRef.current('/admin/login');}});
    const reset=()=>{clearTimeout(timer);timer=setTimeout(expire,15*60*1000);};
    const events=['pointerdown','keydown','touchstart','scroll'];
    events.forEach(event=>window.addEventListener(event,reset,{passive:true}));
    reset();
    return()=>{clearTimeout(timer);events.forEach(event=>window.removeEventListener(event,reset));};
  },[session.data?.authenticated]);
  return <div className="admin-layout"><aside className="admin-sidebar"><Brand/><div className="admin-sidebar-label">WORKSPACE</div><nav className="admin-side-nav">
    <Link href="/admin/dashboard" className={active==='dashboard'?'active':''} data-testid="link-admin-dashboard"><LayoutDashboard size={18}/> Overview</Link>
    <Link href="/admin/apps" className={active==='apps'?'active':''} data-testid="link-admin-apps"><AppWindow size={18}/> App requests</Link>
    <Link href="/admin/settings" className={active==='settings'?'active':''} data-testid="link-admin-settings"><Settings2 size={18}/> Settings</Link>
  </nav><div className="admin-sidebar-bottom"><div className="session-user"><span className="user-avatar">{(session.data?.username||'A').slice(0,1).toUpperCase()}</span><div><b>{session.data?.username}</b><small>Administrator</small></div></div><button className="logout-button" onClick={()=>logout.mutate(undefined,{onSuccess:()=>{session.refetch();go('/admin/login');}})} disabled={logout.isPending} data-testid="button-admin-logout"><LogOut size={16}/> Sign out</button><small className="inactivity-note"><ShieldCheck size={13}/> 15-minute inactivity timeout</small></div></aside>
    <div className="admin-main"><header className="admin-topbar"><div><span className="admin-top-label">WEBTOAPP CLOUD</span><span className="admin-top-separator">/</span><span>{active==='dashboard'?'Overview':active==='apps'?'App requests':'Settings'}</span></div><span className="admin-live"><i/> SYSTEM READY</span></header><main className="admin-content">{children}</main></div></div>;
}
function AdminDashboard() {
  const query=useGetAdminDashboard();const data=query.data;
  const rows=data?[
    ['Daily visitors',data.dailyVisitors,'Across the service'],['Returning visitors',data.returningVisitors,'People coming back'],
    ['Total app requests',data.totalApps,'All build requests'],['Builds in progress',data.buildsInProgress,'Currently building'],
    ['Ready to download',data.readyApps,'Builds completed'],['Unlocked apps',data.unlockedApps,'Downloads available'],
    ['Play Store inquiries',data.playStoreInquiries,'Publishing interest'],
  ]:[];
  return <AdminGate><AdminShell active="dashboard"><div className="admin-page-heading"><div><div className="eyebrow">THE DAY, IN VIEW</div><h1>Operations overview</h1><p>A live read on app builds and customer activity.</p></div><button className="btn-quiet" onClick={()=>query.refetch()} data-testid="button-refresh-dashboard"><RefreshCw size={15}/> Refresh</button></div>
    {query.isLoading?<div className="dashboard-skeleton"><i/><i/><i/><i/></div>:query.isError?<LoadError retry={()=>query.refetch()}/>:<><div className="metrics-grid">{rows.map(([label,value,note],i)=><article className={`metric-card ${i===2?'metric-focus':''}`} key={label as string} data-testid={`metric-${String(label).toLowerCase().replaceAll(' ','-')}`}><span>{label}</span><strong>{value}</strong><small>{note}</small></article>)}</div><div className="admin-lower-grid"><section className="admin-welcome card-surface"><div className="welcome-cloud"><Cloud size={45}/></div><div className="eyebrow">BUILT AROUND CLARITY</div><h2>Keep every build moving.</h2><p>Review customer requests, track progress, and unlock downloads when they’re ready.</p><Link href="/admin/apps" className="btn-primary" data-testid="link-dashboard-apps">Manage app requests <ArrowRight size={15}/></Link></section><section className="quick-links card-surface"><div className="eyebrow">QUICK ACCESS</div><Link href="/admin/apps" data-testid="link-quick-apps"><span className="quick-icon"><AppWindow size={18}/></span><div><b>App requests</b><small>Review, lock or unlock downloads</small></div><ArrowRight size={16}/></Link><Link href="/admin/settings" data-testid="link-quick-settings"><span className="quick-icon"><Settings2 size={18}/></span><div><b>Service settings</b><small>Payment methods and contacts</small></div><ArrowRight size={16}/></Link></section></div></>}
  </AdminShell></AdminGate>;
}
function AdminApps() {
  const [page,setPage]=useState(1);const [status,setStatus]=useState('');
  const query=useListAdminApps({page,pageSize:10,...(status?{status:status as 'queued'|'building'|'ready'|'failed'}:{})});
  const update=useUpdateAdminApp();const qc=useQueryClient();const result=query.data;
  const changeLock=(pin:string,isUnlocked:boolean)=>update.mutate({pin,data:{isUnlocked}},{onSuccess:()=>qc.invalidateQueries({queryKey:getListAdminAppsQueryKey({page,pageSize:10,...(status?{status:status as 'queued'|'building'|'ready'|'failed'}:{})})})});
  return <AdminGate><AdminShell active="apps"><div className="admin-page-heading"><div><div className="eyebrow">CUSTOMER BUILDS</div><h1>App requests</h1><p>Review build status and manage download access.</p></div><button className="btn-quiet" onClick={()=>query.refetch()} data-testid="button-refresh-apps"><RefreshCw size={15}/> Refresh</button></div>
    <div className="table-toolbar"><div className="table-count">{result?`${result.total} requests`:'Loading requests'}</div><label className="filter-select"><Search size={15}/><select value={status} onChange={e=>{setPage(1);setStatus(e.target.value);}} aria-label="Filter by status" data-testid="select-app-status"><option value="">All statuses</option><option value="queued">Queued</option><option value="building">Building</option><option value="ready">Ready</option><option value="failed">Failed</option></select></label></div>
    <div className="table-card card-surface">{query.isLoading?<div className="table-skeleton"><i/><i/><i/><i/></div>:query.isError?<LoadError retry={()=>query.refetch()}/>:!result?.items.length?<div className="empty-state"><div className="empty-icon"><AppWindow/></div><h3>No requests here yet</h3><p>When customers request an app, their build details will appear here.</p></div>:<div className="table-scroll"><table><thead><tr><th>APP</th><th>WEBSITE</th><th>STATUS</th><th>CREATED</th><th>DOWNLOAD</th><th/></tr></thead><tbody>{result.items.map(app=><tr key={app.pin} data-testid={`row-app-${app.pin}`}><td><b>{app.appName}</b><small className="pin-small font-mono">PIN {app.pin}</small></td><td><a href={app.websiteUrl} target="_blank" rel="noreferrer" className="table-link">{app.websiteUrl}<ExternalLink size={12}/></a></td><td><span className={`status-pill status-${app.status}`}>{app.status}</span></td><td>{new Date(app.createdAt).toLocaleDateString()}</td><td><span className={`access-tag ${app.isUnlocked?'is-unlocked':''}`}>{app.isUnlocked?'Unlocked':'Locked'}</span></td><td><button className={`small-action ${app.isUnlocked?'lock-action':'unlock-action'}`} onClick={()=>changeLock(app.pin,!app.isUnlocked)} disabled={update.isPending} data-testid={`button-toggle-lock-${app.pin}`}>{app.isUnlocked?<><LockKeyhole size={13}/> Lock</>:<><Check size={13}/> Unlock</>}</button></td></tr>)}</tbody></table></div>}</div>
    {update.isError&&<div className="error-box admin-action-error" data-testid="state-lock-error">Could not update download access. Please retry the action.</div>}
    <div className="pagination"><span>{result?`Page ${result.page} of ${Math.max(1,Math.ceil(result.total/result.pageSize))}`:'—'}</span><div><button className="page-button" onClick={()=>setPage(Math.max(1,page-1))} disabled={page<=1} aria-label="Previous page" data-testid="button-page-previous"><ChevronLeft size={16}/></button><button className="page-button" onClick={()=>setPage(page+1)} disabled={!result||page>=Math.ceil(result.total/result.pageSize)} aria-label="Next page" data-testid="button-page-next"><ChevronRight size={16}/></button></div></div>
  </AdminShell></AdminGate>;
}

type ModalKind='payment'|'contact'|null;
function AdminSettings() {
  const payments=useListPaymentMethods();const contacts=useListContacts();const qc=useQueryClient();
  const uploadUrl=useRequestUploadUrl();const uploadCaptcha=useCreateCaptcha();
  const createPayment=useCreatePaymentMethod();const updatePayment=useUpdatePaymentMethod();const deletePayment=useDeletePaymentMethod();
  const createContact=useCreateContact();const updateContact=useUpdateContact();const deleteContact=useDeleteContact();
  const [modal,setModal]=useState<ModalKind>(null);const [editPayment,setEditPayment]=useState<PaymentMethod|null>(null);const [editContact,setEditContact]=useState<Contact|null>(null);
  const [currency,setCurrency]=useState('');const [details,setDetails]=useState('');const [qr,setQr]=useState('');const [active,setActive]=useState(true);
  const [category,setCategory]=useState<'unlock_download'|'playstore_publishing'>('unlock_download');const [label,setLabel]=useState('');const [phone,setPhone]=useState('');const [template,setTemplate]=useState('');const [qrAnswer,setQrAnswer]=useState('');
  useEffect(()=>{if(modal==='payment'){setQrAnswer('');uploadCaptcha.mutate();}},[modal]);
  const openPayment=(item?:PaymentMethod)=>{setEditPayment(item||null);setCurrency(item?.currencyName||'');setDetails(item?.extraDetails||'');setQr(item?.qrObjectKey||'');setActive(item?.isActive??true);setModal('payment');};
  const openContact=(item?:Contact)=>{setEditContact(item||null);setCategory(item?.category||'unlock_download');setLabel(item?.labelName||'');setPhone(item?.phoneNumber||'');setTemplate(item?.messageTemplate||'');setActive(item?.isActive??true);setModal('contact');};
  const savePayment=(e:FormEvent)=>{e.preventDefault();const data:PaymentMethodInput={currencyName:currency,extraDetails:details||null,qrObjectKey:qr||null,isActive:active};const done=()=>{qc.invalidateQueries({queryKey:getListPaymentMethodsQueryKey()});setModal(null);};if(editPayment)updatePayment.mutate({id:editPayment.id,data},{onSuccess:done});else createPayment.mutate({data},{onSuccess:done});};
  const saveContact=(e:FormEvent)=>{e.preventDefault();const data:ContactInput={category,labelName:label,phoneNumber:phone,messageTemplate:template,isActive:active};const done=()=>{qc.invalidateQueries({queryKey:getListContactsQueryKey()});setModal(null);};if(editContact)updateContact.mutate({id:editContact.id,data},{onSuccess:done});else createContact.mutate({data},{onSuccess:done});};
  const removePayment=(item:PaymentMethod)=>{if(confirm(`Remove ${item.currencyName}?`))deletePayment.mutate({id:item.id},{onSuccess:()=>qc.invalidateQueries({queryKey:getListPaymentMethodsQueryKey()})});};
  const removeContact=(item:Contact)=>{if(confirm(`Remove ${item.labelName}?`))deleteContact.mutate({id:item.id},{onSuccess:()=>qc.invalidateQueries({queryKey:getListContactsQueryKey()})});};
  const uploadQr=async(file?:File)=>{if(!file||!uploadCaptcha.data)return;if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>5*1024*1024){alert('Choose a PNG, JPG or WebP image under 5 MB.');return;}try{const signed=await uploadUrl.mutateAsync({data:{captchaId:uploadCaptcha.data.id,captchaAnswer:qrAnswer,fileName:file.name,contentType:file.type as 'image/png'|'image/jpeg'|'image/webp',sizeBytes:file.size,purpose:'payment_qr'}});const response=await fetch(signed.uploadUrl,{method:'PUT',headers:{'Content-Type':file.type},body:file});if(!response.ok)throw new Error('The QR image could not be uploaded.');setQr(signed.objectKey);}catch(err){alert(errorMessage(err));}};
  return <AdminGate><AdminShell active="settings"><div className="admin-page-heading"><div><div className="eyebrow">SERVICE CONFIGURATION</div><h1>Settings</h1><p>Keep payment instructions and customer support contacts up to date.</p></div></div>
    <section className="settings-section"><div className="settings-heading"><div><h2>Payment methods</h2><p>Shown to customers when a download is ready to unlock.</p></div><button className="btn-primary" onClick={()=>openPayment()} data-testid="button-add-payment"><Plus size={16}/> Add payment method</button></div>
      {payments.isLoading?<div className="settings-skeleton"><i/><i/></div>:payments.isError?<LoadError retry={()=>payments.refetch()}/>:!payments.data?.length?<div className="settings-empty card-surface" data-testid="empty-payment-methods"><span><Settings2/></span><div><b>No payment methods yet</b><p>Add a method to provide customers with payment instructions.</p></div></div>:<div className="settings-list">{payments.data.map(item=><article className="setting-row card-surface" key={item.id} data-testid={`payment-method-${item.id}`}><div className="setting-kind payment-kind"><span className={`active-dot ${item.isActive?'':'inactive'}`}/><div><b>{item.currencyName}</b><small>{item.extraDetails||'No additional instructions'} · {item.isActive?'Active':'Inactive'}</small></div></div><div className="row-actions"><button className="icon-button" onClick={()=>openPayment(item)} aria-label={`Edit ${item.currencyName}`} data-testid={`button-edit-payment-${item.id}`}><Pencil size={16}/></button><button className="icon-button danger-icon" onClick={()=>removePayment(item)} aria-label={`Delete ${item.currencyName}`} data-testid={`button-delete-payment-${item.id}`}><Trash2 size={16}/></button></div></article>)}</div>}
    </section>
    <section className="settings-section"><div className="settings-heading"><div><h2>WhatsApp contacts</h2><p>Provide a helpful contact route for customer questions.</p></div><button className="btn-primary" onClick={()=>openContact()} data-testid="button-add-contact"><Plus size={16}/> Add contact</button></div>
      {contacts.isLoading?<div className="settings-skeleton"><i/><i/></div>:contacts.isError?<LoadError retry={()=>contacts.refetch()}/>:!contacts.data?.length?<div className="settings-empty card-surface" data-testid="empty-contacts"><span><Globe2/></span><div><b>No contacts configured</b><p>Add a WhatsApp contact to help customers reach the right person.</p></div></div>:<div className="settings-list">{contacts.data.map(item=><article className="setting-row card-surface" key={item.id} data-testid={`contact-${item.id}`}><div className="setting-kind"><span className={`active-dot ${item.isActive?'':'inactive'}`}/><div><b>{item.labelName}</b><small>{item.phoneNumber} · {item.category==='unlock_download'?'Download support':'Play Store publishing'} · {item.isActive?'Active':'Inactive'}</small></div></div><div className="row-actions"><button className="icon-button" onClick={()=>openContact(item)} aria-label={`Edit ${item.labelName}`} data-testid={`button-edit-contact-${item.id}`}><Pencil size={16}/></button><button className="icon-button danger-icon" onClick={()=>removeContact(item)} aria-label={`Delete ${item.labelName}`} data-testid={`button-delete-contact-${item.id}`}><Trash2 size={16}/></button></div></article>)}</div>}
    </section>
    {(deletePayment.isError||deleteContact.isError)&&<div className="error-box admin-action-error" data-testid="state-settings-delete-error">Could not remove that item. Please try again.</div>}
    {modal&&<div className="modal-backdrop" role="presentation" onClick={()=>setModal(null)}><div className="settings-modal card-surface" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">{modal==='payment'?'PAYMENT SETUP':'CONTACT SETUP'}</div><h2>{modal==='payment'?(editPayment?'Edit payment method':'Add payment method'):(editContact?'Edit contact':'Add WhatsApp contact')}</h2></div><button className="icon-button" onClick={()=>setModal(null)} aria-label="Close dialog" data-testid="button-close-settings-modal"><X/></button></div>
      <form onSubmit={modal==='payment'?savePayment:saveContact} className="settings-form">
        {modal==='payment'?<><label><span className="label">Currency / method name</span><input className="field" required minLength={2} maxLength={50} value={currency} onChange={e=>setCurrency(e.target.value)} placeholder="e.g. Mobile Money" data-testid="input-payment-currency"/></label><label><span className="label">Payment instructions</span><textarea className="field" rows={3} maxLength={255} value={details} onChange={e=>setDetails(e.target.value)} placeholder="Instructions customers should follow" data-testid="input-payment-details"/></label><label><span className="label">Payment QR image <small className="optional">Optional</small></span><span className="upload-wrap"><UploadCloud size={17}/><span>{qr?'QR image uploaded':'Choose PNG, JPG or WebP · up to 5 MB'}</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>uploadQr(e.target.files?.[0])} data-testid="input-payment-qr-file" aria-label="Upload payment QR image"/></span></label>{uploadCaptcha.data&&<div className="captcha-area"><Captcha image={uploadCaptcha.data.imageDataUrl} onRefresh={()=>{setQrAnswer('');uploadCaptcha.mutate();}} disabled={uploadCaptcha.isPending}/><label><span className="label">Security check</span><input className="field font-mono" value={qrAnswer} onChange={e=>setQrAnswer(e.target.value.replace(/\D/g,'').slice(0,4))} maxLength={4} inputMode="numeric" placeholder="4 digits" data-testid="input-payment-upload-captcha"/></label></div>}</>:<><label><span className="label">Contact name</span><input className="field" required value={label} onChange={e=>setLabel(e.target.value)} placeholder="e.g. Download support" data-testid="input-contact-label"/></label><label><span className="label">WhatsApp phone number</span><input className="field" required value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+1 555 012 3456" data-testid="input-contact-phone"/></label><label><span className="label">Contact purpose</span><select className="field" value={category} onChange={e=>setCategory(e.target.value as typeof category)} data-testid="select-contact-category"><option value="unlock_download">Download support</option><option value="playstore_publishing">Play Store publishing</option></select></label><label><span className="label">Message template</span><textarea className="field" required rows={4} value={template} onChange={e=>setTemplate(e.target.value)} placeholder="A suggested message for customers" data-testid="input-contact-template"/></label></>}
        <label className="active-toggle"><input type="checkbox" checked={active} onChange={e=>setActive(e.target.checked)} data-testid="input-setting-active"/> Active and available to customers</label>
        {(createPayment.isError||updatePayment.isError||createContact.isError||updateContact.isError)&&<div className="error-box" data-testid="state-settings-save-error">Could not save changes. Please check the fields and try again.</div>}
        <div className="modal-actions"><button type="button" className="btn-quiet" onClick={()=>setModal(null)} data-testid="button-cancel-settings">Cancel</button><button type="submit" className="btn-primary" disabled={createPayment.isPending||updatePayment.isPending||createContact.isPending||updateContact.isPending} data-testid="button-save-settings">{createPayment.isPending||updatePayment.isPending||createContact.isPending||updateContact.isPending?'Saving…':'Save changes'} <Check size={15}/></button></div>
      </form>
    </div></div>}
  </AdminShell></AdminGate>;
}

function Router() {
  const [location]=useLocation();
  return <ErrorBoundary resetKey={location}><Switch>
    <Route path="/" component={Home}/><Route path="/create" component={CreatePage}/><Route path="/status" component={StatusPage}/>
    <Route path="/admin/login" component={AdminLogin}/><Route path="/admin/dashboard" component={AdminDashboard}/>
    <Route path="/admin/apps" component={AdminApps}/><Route path="/admin/settings" component={AdminSettings}/>
    <Route path="/admin" component={NotFound}/><Route component={NotFound}/>
  </Switch></ErrorBoundary>;
}
function App() {
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    const register = () => {
      navigator.serviceWorker
        .register(`${import.meta.env.BASE_URL}sw.js`, {
          scope: import.meta.env.BASE_URL,
        })
        .catch((error) => console.warn('Offline support is unavailable.', error));
    };
    if (document.readyState === 'complete') {
      register();
      return;
    }
    window.addEventListener('load', register, { once: true });
    return () => window.removeEventListener('load', register);
  }, []);
  return <QueryClientProvider client={client}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/,'')}><Router/></WouterRouter><Toaster/></TooltipProvider></QueryClientProvider>;
}
export default App;
