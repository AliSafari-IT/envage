export default function HeroWorkflow() {
  return (
    <svg
      className="hero-workflow"
      viewBox="0 0 400 344"
      role="img"
      aria-labelledby="hero-workflow-title hero-workflow-description"
    >
      <title id="hero-workflow-title">From local .env file to encrypted Git commit</title>
      <desc id="hero-workflow-description">
        envage uses age to encrypt .env into .env.age. Commit the encrypted file to Git.
        Teammates use their authorized private keys to decrypt it locally.
      </desc>

      <rect x="1" y="1" width="398" height="342" rx="22" className="hero-workflow-panel" />
      <text x="24" y="33" className="hero-workflow-heading">ENVAGE WORKFLOW</text>
      <path d="M24 46h352" className="hero-workflow-line" />

      <g transform="translate(24 60)" className="hero-workflow-local">
        <rect width="352" height="64" rx="12" className="hero-workflow-card" />
        <rect x="12" y="12" width="40" height="40" rx="9" className="hero-workflow-icon-bg" />
        <path d="M26 21h9l5 5v17H26z M35 21v6h5 M30 32h6m-6 5h6" className="hero-workflow-icon" />
        <text x="66" y="27" className="hero-workflow-filename">.env</text>
        <text x="66" y="47" className="hero-workflow-label">Plaintext stays local</text>
      </g>

      <path d="M44 124v28m-4-4 4 4 4-4 M44 220v28m-4-4 4 4 4-4" className="hero-workflow-line" />
      <text x="60" y="144" className="hero-workflow-action">ENCRYPT WITH AGE</text>
      <text x="60" y="240" className="hero-workflow-action">COMMIT TO GIT</text>

      <g transform="translate(24 156)" className="hero-workflow-encrypted">
        <rect width="352" height="64" rx="12" className="hero-workflow-card" />
        <rect x="12" y="12" width="40" height="40" rx="9" className="hero-workflow-icon-bg" />
        <path d="M27 30v-4a5 5 0 0 1 10 0v4 M24 30h16v13H24z M32 35v3" className="hero-workflow-icon" />
        <text x="66" y="27" className="hero-workflow-filename">.env.age</text>
        <text x="66" y="47" className="hero-workflow-label">Encrypted environment file</text>
      </g>

      <g transform="translate(24 252)" className="hero-workflow-git">
        <rect width="352" height="64" rx="12" className="hero-workflow-card" />
        <rect x="12" y="12" width="40" height="40" rx="9" className="hero-workflow-icon-bg" />
        <path d="M27 29v9m0 0c0-6 10-2 10-9 M30 26a3 3 0 1 1-6 0 3 3 0 0 1 6 0z M40 26a3 3 0 1 1-6 0 3 3 0 0 1 6 0z M30 41a3 3 0 1 1-6 0 3 3 0 0 1 6 0z" className="hero-workflow-icon" />
        <text x="66" y="27" className="hero-workflow-filename">Git repository</text>
        <text x="66" y="47" className="hero-workflow-label">Teammates decrypt locally with their keys</text>
      </g>

      <circle cx="44" cy="127" r="3" className="hero-workflow-pulse" />
      <circle cx="44" cy="223" r="3" className="hero-workflow-pulse hero-workflow-pulse-second" />
    </svg>
  );
}
