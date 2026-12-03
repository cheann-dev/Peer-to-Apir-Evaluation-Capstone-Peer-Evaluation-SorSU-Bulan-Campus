import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export default function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth-shell">
      <section className="auth-brand" aria-label="PeerCheck introduction">
        <Link to="/" aria-label="Return to PeerCheck landing page">
          <img className="auth-logo" src="/sorsu.png" alt="Sorsogon State University crest" />
        </Link>
        <h1>PeerCheck</h1>
        <p className="auth-sub">Capstone Peer Evaluation · SorSU Bulan Campus</p>
        <p className="auth-note">
          Evaluate your teammates honestly and constructively. Your feedback stays private—teammates can never read what you wrote about them.
        </p>
      </section>
      <main id="main" className="auth-panel">
        <div className="auth-card">
          {children}
          <footer className="auth-foot">
            <span>PeerCheck · IT Capstone Evaluation</span>
            <span>SorSU CICT Bulan Campus</span>
          </footer>
        </div>
      </main>
    </div>
  );
}
