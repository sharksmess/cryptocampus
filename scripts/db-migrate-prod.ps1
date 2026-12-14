# Migrations de production (D-052) : lancees par l'humain, depuis son poste, AVANT la fusion.
#
# - La chaine d'ADMINISTRATION de Neon (role proprietaire, connexion directe, pas *pooled*)
#   est saisie en masque par Read-Host -AsSecureString : absente de l'historique PowerShell,
#   jamais affichee, jamais ecrite sur le disque.
# - Elle n'existe en clair que dans la variable d'environnement du processus le temps de
#   `pnpm db:migrate`, puis elle est retiree (variable supprimee, memoire non geree mise a zero).
# - Migrations additives uniquement : toute suppression passe par une decision humaine.
#
# Usage, a la racine du depot, sur la branche a fusionner (a jour) :
#   powershell -ExecutionPolicy Bypass -File scripts/db-migrate-prod.ps1
# Procedure complete : docs/04-runbooks/mise-en-ligne.md
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$root = (git rev-parse --show-toplevel).Trim()
Set-Location $root

Write-Host 'Migrations de PRODUCTION (Neon). Colle la chaine de connexion d administration (rien ne s affiche).'
$secure = Read-Host -Prompt 'Chaine d administration Neon' -AsSecureString
$bstr = [System.IntPtr]::Zero
$exitCode = 1
try {
    $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    $env:DATABASE_URL_MIGRATE = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    if (-not ($env:DATABASE_URL_MIGRATE -match '^postgres(ql)?://')) {
        throw 'La saisie ne ressemble pas a une URL PostgreSQL (valeur non affichee). Aucune migration lancee.'
    }
    pnpm db:migrate
    $exitCode = $LASTEXITCODE
    if ($exitCode -eq 0) {
        Write-Host 'Migrations appliquees. Verifie le role applicatif dans l editeur SQL de Neon (procedure, etape 3).'
    } else {
        Write-Host "Echec des migrations (code $exitCode). Rien n est fusionne tant que ce n est pas resolu."
    }
}
finally {
    Remove-Item Env:\DATABASE_URL_MIGRATE -ErrorAction SilentlyContinue
    if ($bstr -ne [System.IntPtr]::Zero) {
        [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    }
    $secure.Dispose()
    Remove-Variable -Name secure, bstr -ErrorAction SilentlyContinue
}
exit $exitCode
