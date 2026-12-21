import Link from "next/link";

export default function Accueil() {
  return (
    <>
      <h1>Apprends les bases des crypto-actifs, pas à pas</h1>
      <p>
        Des leçons courtes, des exemples concrets et un quiz à la fin de chaque leçon pour vérifier ce que tu as
        compris.
      </p>
      <p className="actions">
        <Link href="/inscription" className="bouton">
          Créer un compte
        </Link>
        <Link href="/connexion">J&apos;ai déjà un compte</Link>
      </p>
    </>
  );
}
