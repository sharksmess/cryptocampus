/** Avertissement de toutes les pages (US-10, CA-12.6) : toujours visible, jamais replie. */
export function Avertissement() {
  return (
    <aside className="avertissement" aria-label="Avertissement">
      <p>
        <strong>Contenu pédagogique :</strong> ce n&apos;est pas un conseil en investissement. Les crypto-actifs sont
        risqués : tu peux perdre tout le capital investi.
      </p>
    </aside>
  );
}
