# Fricly — architecture Open Banking indépendante du fournisseur

**Date :** 2026-11-30  
**Statut :** À relire  
**Portée :** connexion bancaire, synchronisation, modèle de distribution open source et SaaS.

## Intention produit

Fricly est un logiciel de finance personnelle destiné aux familles et aux débutants. Une connexion bancaire doit importer les comptes, soldes et transactions sans lier le produit à un fournisseur unique.

La valeur propre de Fricly reste le foyer, les droits entre membres, les budgets partagés, la pédagogie et les décisions utiles. L'agrégation bancaire est une capacité interchangeable.

## Décision d'architecture

Le domaine Fricly devient la source de vérité. Le front-end ne dépend d'aucun fournisseur bancaire.

```text
Next.js dashboard
  ↓ API Fricly
BankingProvider (contrat Fricly)
  ├── MockProvider
  ├── OpenBankingIoProvider
  └── PowensProvider / autre fournisseur de production futur
  ↓
PostgreSQL : BankConnection, Account, Transaction
```

### Contrat `BankingProvider`

Chaque fournisseur implémente les mêmes opérations :

- `beginConnection(context)` : lance ou fournit le parcours de consentement.
- `completeConnection(context, callback)` : finalise le consentement et retourne les références externes.
- `listAccounts(connection)` : retourne les comptes normalisés.
- `sync(connection)` : retourne comptes, soldes et transactions normalisés.
- `disconnect(connection)` : révoque ou désactive la connexion distante.

Le contrat retourne des modèles Fricly normalisés. Les identifiants, formats, erreurs, SDK et objets bruts du fournisseur restent confinés dans l'adaptateur.

### Modèle de persistance

`BankConnection` stocke au minimum :

- `provider` : identifiant de l'adaptateur (`mock`, `open-banking-io`, `powens`, etc.).
- `providerConnectionId` : référence distante non secrète.
- `status` : `pending`, `active`, `reconnect_required`, `disconnected`, `failed`.
- `consentExpiresAt` et `lastSyncAt`.
- des métadonnées minimales, non sensibles, nécessaires à la reprise.

`Account` et `Transaction` restent des entités Fricly. Les données issues du fournisseur sont dédupliquées via leurs références externes et mises à jour de façon idempotente.

## Deux modes de distribution

### 1. Fricly Open Source auto-hébergé — BYOOB

**BYOOB = Bring Your Own Open Banking.**

L'administrateur d'une instance Fricly crée son propre compte auprès d'un fournisseur compatible et ajoute ses propres secrets localement. Son instance accède à ses comptes, pas à ceux d'autres instances.

Cette approche est cohérente avec open-banking.io pour un usage personnel ou familial auto-hébergé : l'administrateur possède le compte externe, le consentement bancaire et le bundle de clés.

Contraintes :

- L'instance ne doit jamais transmettre les secrets au navigateur ni les commiter.
- Une instance peut connecter les comptes dont son administrateur est autorisé à disposer.
- L'adaptateur open-banking.io reste marqué `experimental` tant que l'interopérabilité des banques françaises et l'import réel ne sont pas validés.
- La documentation indique explicitement que chaque instance doit créer et payer son propre compte fournisseur.

### 2. Fricly Cloud SaaS — fournisseur sous contrat Fricly

Pour une plateforme Fricly hébergée qui connecte les banques de nombreux clients, Fricly doit avoir un contrat direct avec un fournisseur AISP/agrégateur tel que Powens ou Salt Edge.

Une stratégie consistant à demander à chaque client Cloud de créer un compte open-banking.io n'est pas retenue pour le produit : elle dégrade fortement l'onboarding, fragmente le support et la facturation, et n'établit pas à elle seule le droit de redistribuer ou de white-labeler l'intégration.

Les conditions open-banking.io interdisent explicitement la revente ou le white-label sans accord écrit. Un compte standard ne doit donc pas être utilisé comme backend partagé de Fricly Cloud.

## Cas particulier : multi-utilisateur et multi-foyer

Un foyer Fricly peut contenir plusieurs utilisateurs, mais les comptes et connexions bancaires sont rattachés au foyer selon les autorisations internes Fricly. Cette règle ne change pas selon le fournisseur.

Pour le mode BYOOB, l'administrateur d'instance est responsable des comptes externes associés à son instance. Pour Fricly Cloud, Fricly doit utiliser une connexion fournisseur rattachée au foyer/client concerné et appliquer ses propres règles d'accès.

## Sécurité

- Les clés API, clés privées et bundles de credentials restent uniquement côté serveur.
- Ils sont fournis par variables d'environnement ou gestionnaire de secrets et ne sont jamais stockés en base en clair, dans le navigateur, dans les logs ou dans Git.
- Les endpoints ne retournent jamais les secrets ni les réponses brutes contenant des données bancaires non nécessaires.
- Les échecs de consentement, limites de taux et consentements expirés deviennent des états explicites de `BankConnection`.

## Premier incrément : spike BYOOB

Le premier incrément ne lance pas Fricly Cloud. Il valide un import réel sur l'instance de développement d'Antoine :

1. Ajouter le contrat `BankingProvider` et migrer le mock existant vers ce contrat.
2. Ajouter `OpenBankingIoProvider` derrière un feature flag serveur.
3. Importer les comptes, soldes et transactions d'un compte autorisé.
4. Permettre une synchronisation manuelle idempotente.
5. Afficher les données importées dans les pages existantes.
6. Couvrir le contrat commun avec des tests pour le mock et l'adaptateur.

Aucune clé réelle n'est demandée dans un chat ni ajoutée au dépôt.

## Hors périmètre du spike

- Connexion bancaire de clients externes Fricly Cloud.
- Paiements ou initiation de virements.
- Synchronisation automatique planifiée.
- Catégorisation enrichie spécifique au fournisseur.
- Migration de connexions entre fournisseurs.
- Fonctionnalités PFM de foyer, budget ou recommandation.

## Validation attendue

- Le changement d'adaptateur ne modifie pas les contrats du front-end.
- Un mock permet d'exécuter les tests sans banque ni secret.
- Les données importées sont visibles dans Fricly et une seconde synchronisation ne les duplique pas.
- Un consentement expiré ou invalide devient `reconnect_required`, sans supprimer l'historique déjà importé.
