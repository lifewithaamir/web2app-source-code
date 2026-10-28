import './_group.css';

const faq = [
  [
    'How long does an Android app build take?',
    'This is an estimate, not a guarantee. Recent GitHub Actions builds typically take about 25 minutes, but queue and build times can vary. Save your PIN and check the status after this estimate.',
  ],
  [
    'How do I track my app build?',
    'Save the six-digit PIN shown after you submit. Enter it on the Check a build page to view private progress and download details. Requests stay available for up to 73 hours. After downloading, the PIN and related app files expire two hours after your most recent successful download.',
  ],
  [
    'What does it cost to download the app?',
    'The current public download and handling fee is $5.00, payable when the app is ready. Submitting a request does not charge you.',
  ],
  [
    'Can you publish my app on Google Play?',
    'Yes. We offer an optional service to help publish your app on Google Play. The current offer is $20.00. Contact us to get started. Google sets the account requirements and makes the final approval decision.',
  ],
  [
    'Do I need an account or email?',
    'No. A six-digit PIN is used to return to your request. Keep it private and somewhere safe.',
  ],
] as const;

export function Compact() {
  return (
    <main className="faq-demo">
      <section className="faq-section faq-section-compact shell">
        <div>
          <div className="eyebrow">GOOD TO KNOW</div>
          <h2>Clear answers.<br /><em>No fine print.</em></h2>
          <p>Useful details before you send a request.</p>
        </div>
        <div className="faq-list">
          {faq.map(([question, answer], index) => (
            <details key={question}>
              <summary data-testid={`summary-faq-${index}`}>{question}<span>+</span></summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
