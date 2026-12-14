import Link from "next/link";
import { SignOutButton } from "./SignOutButton";

export function SiteHeader({ connected }: { connected: boolean }) {
  return (
    <header className="entete">
      <Link href="/" className="marque">
        CryptoCampus
      </Link>
      <nav aria-label="Navigation principale">
        <ul>
          {connected ? (
            <>
              <li>
                <Link href="/parcours">Mon parcours</Link>
              </li>
              <li>
                <SignOutButton />
              </li>
            </>
          ) : (
            <>
              <li>
                <Link href="/connexion">Se connecter</Link>
              </li>
              <li>
                <Link href="/inscription">Créer un compte</Link>
              </li>
            </>
          )}
        </ul>
      </nav>
    </header>
  );
}
