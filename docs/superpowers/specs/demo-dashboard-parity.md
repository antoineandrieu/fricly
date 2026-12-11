# Démo publique modifiable et réinitialisable

## Parcours validé

Sans inscription, `/demo` ouvre un espace fictif propre à ce navigateur. Il expose les vrais écrans et la navigation du dashboard : Vue d’ensemble, Comptes, Transactions, Budgets, Foyer, Prévisions, Patrimoine, Récurrences, Épargne et Scénarios. Les liens directs doivent fonctionner. Les écrans, validations et calculs sont partagés avec le produit connecté, pas recopiés.

Un bandeau « Démo · Données fictives » reste visible. Les écritures internes sont autorisées : par exemple, modifier un budget ou un scénario, et importer un CSV d’exemple fourni par Fricly. Pour éviter la collecte de données réelles dans la démo, l’import public ne prend pas de fichier personnel. Les connexions bancaires et les invitations utilisent des simulations explicitement signalées ; aucun appel à une banque et aucun e-mail réel.

Les modifications survivent au rechargement. « Réinitialiser la démo » ouvre une confirmation qui explique que les modifications de cet espace seront perdues. L’annulation ne change rien. Après confirmation, les données fictives initiales sont restaurées et tous les écrans affichent le nouvel état. En cas d’échec, l’interface indique que la réinitialisation n’a pas abouti et permet de réessayer.

## Architecture et isolation

- Déployer le même code métier sur un backend de démo séparé, avec sa propre base, ses propres secrets et aucun accès réseau ni identifiant pour les services de production. L’instance démo n’exécute pas de synchronisation réelle et n’embarque pas les secrets des prestataires. Les inscriptions publiques restent fermées.
- Sous `/demo`, utiliser une configuration de client dédiée qui ne lit ni n’écrit la session normale. Le frontend atteint le backend de démo via des routes dédiées de même origine ; le chemin de production ne relaie jamais une session démo.
- Le serveur attribue un identifiant opaque aléatoire dans un cookie dédié, `HttpOnly`, `SameSite` et `Secure` en production. Chaque session est liée côté serveur à un seul espace fictif et ne peut pas accéder à un autre espace, même si le client fournit son identifiant. Les écritures sont vérifiées côté serveur ; les créations de session sont limitées en fréquence.
- Préremplir chaque espace à partir d’un jeu de données déterministe et cohérent entre écrans. Durée initiale proposée : 24 heures à compter de la création, sans renouvellement au rechargement. Nettoyer les espaces expirés. Une session expirée ouvre une nouvelle démo et signale que les modifications précédentes ont expiré.
- Réinitialiser uniquement l’espace de la session courante, dans une transaction. Une erreur laisse l’état précédent intact. Au succès, invalider les données en cache côté client avant de réafficher le dashboard.

## Critères d’acceptation

1. Les dix écrans sont accessibles sans compte, via la navigation et en accès direct, avec des exemples cohérents sur mobile et desktop.
2. Modifier un budget et un scénario, puis importer le CSV d’exemple ; recharger et retrouver les valeurs, y compris dans les écrans qui en dépendent.
3. Ouvrir deux contextes navigateur et vérifier que les modifications restent isolées. Annuler une réinitialisation, puis la confirmer ; vérifier la restauration des valeurs initiales uniquement dans le premier contexte.
4. Vérifier l’expiration, le refus d’accès à l’espace d’une autre session et l’absence de requête à la production, aux banques et au service d’envoi d’e-mails.
5. Rejouer les tests des écrans authentifiés et de la fermeture des inscriptions. Documenter le déploiement séparé, la durée de conservation et les intégrations simulées dans le README.
