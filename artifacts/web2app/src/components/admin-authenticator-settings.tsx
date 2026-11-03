import { useEffect, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import {
  useEnableAdminTotp,
  useGetAdminLoginOptions,
  getGetAdminLoginOptionsQueryKey,
  useGetAdminTotpSecurity,
  useReplaceAdminTotp,
  useStartAdminTotpSetup,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Copy, KeyRound, ShieldCheck } from "lucide-react";

export function AdminAuthenticatorSettings() {
  const queryClient = useQueryClient();
  const security = useGetAdminTotpSecurity();
  const loginOptions = useGetAdminLoginOptions();
  const startSetup = useStartAdminTotpSetup();
  const enable = useEnableAdminTotp();
  const replace = useReplaceAdminTotp();
  const [setupSecret, setSetupSecret] = useState("");
  const [setupUri, setSetupUri] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [replacementProof, setReplacementProof] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [replacementStarted, setReplacementStarted] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!setupUri) {
      setQrDataUrl("");
      return;
    }
    let active = true;
    void QRCode.toDataURL(setupUri, { width: 240, margin: 2 }).then((image) => {
      if (active) setQrDataUrl(image);
    });
    return () => {
      active = false;
    };
  }, [setupUri]);

  const beginSetup = () => {
    startSetup.mutate(
      { data: security.data?.enabled ? { currentCode: replacementProof } : {} },
      {
        onSuccess: (result) => {
          setSetupSecret(result.secret);
          setSetupUri(result.otpauthUri);
          setVerificationCode("");
          setRecoveryCodes([]);
        },
      },
    );
  };

  const submitSetupStart = (event: FormEvent) => {
    event.preventDefault();
    beginSetup();
  };

  const completeSetup = (event: FormEvent) => {
    event.preventDefault();
    const mutation = security.data?.enabled ? replace : enable;
    mutation.mutate(
      { data: { code: verificationCode } },
      {
        onSuccess: (result) => {
          setRecoveryCodes(result.recoveryCodes);
          setSetupSecret("");
          setSetupUri("");
          setQrDataUrl("");
          setReplacementProof("");
          setVerificationCode("");
          setReplacementStarted(false);
          void security.refetch();
          void loginOptions.refetch();
          void queryClient.invalidateQueries({
            queryKey: getGetAdminLoginOptionsQueryKey(),
          });
        },
      },
    );
  };

  const copyRecoveryCodes = async () => {
    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const error =
    startSetup.error || enable.error || replace.error;

  return (
    <section className="settings-section admin-authenticator-card card-surface" aria-labelledby="admin-authenticator-title">
      <div className="settings-heading">
        <div>
          <div className="eyebrow">ADMIN SIGN-IN SECURITY</div>
          <h2 id="admin-authenticator-title">Authenticator app</h2>
          <p>
            Use a time-based six-digit code from Google Authenticator, Microsoft
            Authenticator, 1Password, or another compatible app.
          </p>
        </div>
        <span className={`authenticator-state ${security.data?.enabled ? "is-enabled" : ""}`}>
          <ShieldCheck size={15} />
          {security.isLoading ? "Checking…" : security.data?.enabled ? "Enabled" : "Not enabled"}
        </span>
      </div>

      {security.isError && (
        <div className="error-box" role="alert">
          Could not check authenticator settings. Refresh this page and try again.
        </div>
      )}

      {!security.isLoading && !security.isError && !security.data?.enabled && !setupUri && (
        <div className="authenticator-actions">
          <p>After setup, future sign-ins will ask for your authenticator code instead of CAPTCHA.</p>
          <button
            type="button"
            className="btn-primary"
            onClick={beginSetup}
            disabled={startSetup.isPending}
            data-testid="button-start-authenticator-setup"
          >
            <KeyRound size={16} />
            {startSetup.isPending ? "Preparing QR code…" : "Set up authenticator"}
          </button>
        </div>
      )}

      {security.data?.enabled && !setupUri && !recoveryCodes.length && (
        <div className="authenticator-actions">
          <p>
            Your next admin sign-in requires a six-digit code. If you replace your
            phone, use a saved recovery code to sign in first.
          </p>
          {!replacementStarted ? (
            <button
              type="button"
              className="btn-quiet"
              onClick={() => setReplacementStarted(true)}
              data-testid="button-replace-authenticator"
            >
              Replace authenticator
            </button>
          ) : (
            <form onSubmit={submitSetupStart} className="authenticator-inline-form">
              <label>
                <span className="label">Current authenticator or recovery code</span>
                <input
                  className="field font-mono"
                  required
                  autoComplete="one-time-code"
                  value={replacementProof}
                  onChange={(event) => setReplacementProof(event.target.value.toUpperCase())}
                  placeholder="000000 or recovery code"
                  data-testid="input-authenticator-replacement-proof"
                />
              </label>
              <button type="submit" className="btn-primary" disabled={startSetup.isPending}>
                {startSetup.isPending ? "Preparing…" : "Continue"}
              </button>
            </form>
          )}
        </div>
      )}

      {setupUri && (
        <form onSubmit={completeSetup} className="authenticator-enrollment">
          <div className="authenticator-steps">
            <div className="authenticator-qr-frame">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="QR code to add WebToApp Cloud to your authenticator app" />
              ) : (
                <span>Preparing QR code…</span>
              )}
            </div>
            <div>
              <h3>1. Scan this QR code</h3>
              <p>In your authenticator app, add an account and scan this code.</p>
              <p className="authenticator-manual-key">
                Can’t scan it? Enter this setup key manually:
                <code>{setupSecret}</code>
              </p>
              <p className="field-help">The QR code and setup key are shown only in this signed-in session.</p>
            </div>
          </div>
          <label>
            <span className="label">2. Enter the six-digit code from the app</span>
            <input
              className="field font-mono authenticator-code-field"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={verificationCode}
              onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              data-testid="input-authenticator-enrollment-code"
            />
          </label>
          <div className="authenticator-form-actions">
            <button
              type="button"
              className="btn-quiet"
              onClick={() => {
                setSetupSecret("");
                setSetupUri("");
                setReplacementStarted(false);
              }}
              data-testid="button-cancel-authenticator-setup"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={!qrDataUrl || enable.isPending || replace.isPending}
              data-testid="button-confirm-authenticator"
            >
              {enable.isPending || replace.isPending ? "Verifying…" : "Verify and enable"}
              <Check size={15} />
            </button>
          </div>
        </form>
      )}

      {recoveryCodes.length > 0 && (
        <div className="authenticator-recovery" role="status" data-testid="authenticator-recovery-codes">
          <h3>Save your recovery codes now</h3>
          <p>
            Each code works once if you cannot access your authenticator. They
            will not be shown again; replacing the authenticator creates a new set.
          </p>
          <div className="recovery-code-grid">
            {recoveryCodes.map((code) => <code key={code}>{code}</code>)}
          </div>
          <button type="button" className="btn-quiet" onClick={() => void copyRecoveryCodes()}>
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? "Copied" : "Copy recovery codes"}
          </button>
        </div>
      )}

      {error && (
        <div className="error-box" role="alert" data-testid="state-authenticator-error">
          {error.message || "Could not update authenticator settings. Check the code and try again."}
        </div>
      )}
    </section>
  );
}
