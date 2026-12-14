# Fricly — animations et micro-interactions

## Périmètre

Améliorer la lisibilité et la réactivité des parcours existants sur Next.js, Tauri (qui affiche le web) et Expo. Ajouter à Expo l’écran Épargne et sa navigation, en réutilisant l’API du foyer. Réutiliser la mascotte de célébration existante et le système de couleurs Fricly. Pas de nouvelle bibliothèque d’animation, de refonte de navigation ni de nouveaux gestes obligatoires.

## Primitives

- Retours immédiats : 120 ms, easing `cubic-bezier(0.2, 0, 0, 1)`. Transitions : 220 ms, même courbe en entrée et `cubic-bezier(0.4, 0, 1, 1)` en sortie. Côté web, tokens CSS et classes ciblées, `transform`/`opacity` lorsque c’est pertinent ; côté Expo, tokens équivalents et primitives React Native existantes.
- Contrôles : retour pressé distinct de l’état sélectionné, focus visible, interactions natives préservées, états indisponibles explicites. Sur tactile, ne pas dépendre de hover. Menus ancrés à leur déclencheur, panneaux latéraux depuis leur bord, feuilles depuis le bas, dialogues centrés sans déplacement important. Ne pas différer la prise ou la restitution du focus jusqu’à la fin du mouvement.
- Statuts : feedback de sauvegarde, de synchronisation et de chargement via texte, annoncé lorsqu’il change sans répéter chaque ligne. Les erreurs restent visibles jusqu’à nouvelle tentative ou action explicite ; les formulaires gardent leurs valeurs. Le mouvement réduit désactive translation, ressort, morphing de graphique et animation de célébration ; les états et annonces restent identiques. Expo lit et observe `AccessibilityInfo` ; le web utilise `prefers-reduced-motion`.

## Transactions, budgets et synchronisation

Sur les interfaces qui permettent une modification, appliquer immédiatement le choix de catégorie sur la ligne, le marquer en cours, puis confirmer ou restaurer la valeur précédente en cas d’échec. Sérialiser les mutations d’une même ligne pour empêcher les réponses obsolètes de rétablir un ancien choix ; les autres lignes restent utilisables. Clés stables et portée visuelle locale : faire apparaître les entrées visibles modifiées sans décalage progressif ni recalcul de position de toutes les lignes. Conserver le focus et la position de lecture si la ligne survit ; lorsque la ligne focalisée disparaît sous un filtre, revenir au contrôle de filtre sans faire défiler la page. Pour un filtre directement actionné, conserver le focus sur le contrôle actionné. Conserver pagination et comportement de liste existants.

Les actions déjà disponibles sur les budgets et connexions bancaires reçoivent des états explicites en cours/réussi/échoué. Une sauvegarde ne ferme le formulaire qu’après confirmation. Un échec conserve la saisie et ne détruit pas les données affichées. Aucun endpoint de synchronisation supplémentaire.

## Tableau de bord

Séparer période demandée et période dont les données sont affichées. Au premier chargement, afficher l’état de chargement sans montant synthétique ni compteur. Ensuite, garder les données précédentes sous leur propre période pendant la requête ; afficher un indicateur associé à la période demandée, et ignorer toute réponse dépassée, y compris après un changement de foyer ou de source. En cas d’échec, signaler la période en erreur, conserver les dernières données du même contexte et offrir un nouvel essai. Ne jamais conserver des données d’un autre contexte.

Au succès, publier les vrais montants et l’alternative textuelle immédiatement. Sur web, désactiver l’animation initiale de Recharts ; réserver la transition à la série après changement, sans cacher les axes ni retarder les valeurs. Conserver domaine et repères des périodes comparables tant que ce domaine contient les nouvelles données ; étendre le domaine au besoin. Changer de domaine si l’unité ou la base de comparaison change. Appliquer le même principe au graphique natif sans introduire de bibliothèque.

## Épargne

Expo propose le même parcours essentiel que le web : objectif et progression, liste des mouvements, création et modification. La confirmation d’atteinte vient des données financières, jamais d’un calcul visuel, d’une réponse optimiste ou d’un changement de seuil. Le serveur identifie et mémorise le premier passage d’un montant strictement sous le seuil à un montant supérieur ou égal, à seuil inchangé, après une mutation financière confirmée. Un solde déjà supérieur au seuil lors de la création, d’une baisse du seuil, ou de l’introduction du dispositif reste affichable comme atteint sans créer d’événement. Les modifications d’accès ne constituent pas une hausse d’épargne. Préserver le cloisonnement existant : l’événement ne doit ni incorporer des montants inaccessibles ni être présenté à un membre dont les données autorisées ne confirment pas le franchissement. Aucun effet de bord dans GET. Idempotence par objectif ; deux entrées concurrentes ne produisent pas deux événements. Un objectif recréé reçoit une identité distincte. La démo reproduit les règles dans son stockage isolé.

Les clients gardent un reçu local par identité d’événement, cloisonné par utilisateur et foyer. À la première réception d’un événement éligible, afficher le porte-monnaie lilas avec un accent citron : mouvement unique de 440 ms (deux temps de 220 ms), sans confettis plein écran, sans modale, sans interception de clic. En mouvement réduit, afficher immédiatement la même confirmation statique. Un événement consommé ne se rejoue pas au remontage, au rechargement, ni après une baisse puis remontée du montant. Le web et Tauri dédupliquent dans leur stockage local respectif ; Expo persiste le reçu via son stockage local existant. L’état « Objectif atteint » reste accessible indépendamment du reçu et suit les données actuelles.

## Vérification et livraison

1. Catégoriser une opération : succès, échec et restauration, saisie rapide, ligne retirée par le filtre, position et focus sur une liste d’au moins 500 transactions. Vérifier la réactivité et l’absence d’animations de masse dans une trace navigateur.
2. Changer la période : affichage stable au départ, navigation rapide avec réponses inversées, valeurs lisibles, échelle conservée lorsqu’elle le permet, erreur et réessai, isolation des foyers.
3. Atteindre un objectif via une entrée financière de test : état sous seuil, franchissement confirmé, une seule animation, réouverture et redémarrage sans rejeu, absence d’animation après baisse du seuil, mode réduit. Couvrir concurrence au serveur et isolation des accès.

Exécuter les parcours web à 320 px et sur bureau, avec tactile/souris/clavier ; vérifier le shell Tauri et Expo sur iOS et Android, y compris le réglage de mouvement réduit. Utiliser uniquement des fixtures, la démo ou un environnement de test isolé. Vérifier les tests ciblés, builds et types par application ; si l’implémentation ajoute une migration, la vérifier sur PostgreSQL jetable. Consigner ce qui a réellement été exécuté et les éventuelles plateformes indisponibles. Livraison sur branche dédiée, sans modifier les fichiers locaux préexistants.
