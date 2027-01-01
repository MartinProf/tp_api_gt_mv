# Urgence Québec

Application React et Vite créée par Guillaume Tremblay et Martin Vézina pour le travail pratique API présenté à Rehouma Haythem. Elle permet de consulter l’occupation des urgences, les listes d’attente en chirurgie et les statistiques de naissance au Québec.

## Démarrage

Avec Node.js 22.13 ou une version plus récente et npm, exécuter ces commandes à la racine du projet.

```sh
npm ci
npm run dev
```

Ouvrir [localhost:5173](http://localhost:5173). Pour effectuer les vérifications et prévisualiser la compilation locale, utiliser les commandes suivantes.

```sh
npm test
npm run build
npm run preview
```

## Utilisation

- Les trois onglets affichent « Toutes les régions » par défaut. Une région choisie dans les urgences est reprise à l’ouverture des rapports. Cliquer sur le logo pour retrouver la vue de tout le Québec.
- Chercher un hôpital par nom, ville ou code postal de l’installation. Trier les résultats par nom, occupation ou distance. Les cœurs permettent d’enregistrer des favoris sur ce navigateur.
- Le bouton « Près de moi » requiert une autorisation sur localhost ou HTTPS. Le calcul à vol d’oiseau s’effectue localement. La position précise n’est pas enregistrée. Le plan détaillé demande à OpenStreetMap les tuiles de la zone visible.
- Cliquer sur un groupe de points pour voir les urgences proches. Sur téléphone, utiliser les onglets Liste et Carte. En cas d’indisponibilité du fond de carte, le site conserve les positions GPS sur une vue schématique indicative. Utiliser le lien de la fiche pour la localisation détaillée.
- Les seuils de couleur sont des repères visuels choisis pour ce projet. Le taux mesure l’occupation des civières. Il ne prédit pas le temps d’attente. La moyenne est non pondérée, les totaux et moyennes excluent les valeurs manquantes. Un tiret désigne une valeur non publiée.

## Données et attribution

Les [relevés horaires du MSSS sur Données Québec](https://www.donneesquebec.ca/recherche/dataset/fichier-horaire-des-donnees-de-la-situation-a-l-urgence) sont diffusés sous [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). L’application utilise le [flux public de Temps aux Urgences](https://patient.quebec/en/data) pour les relevés et coordonnées. Elle consulte le service toutes les 15 minutes, avec une mise en cache minimale de 5 minutes après un succès. L’heure affichée est celle de l’extraction du MSSS à Montréal. Un relevé de plus de deux heures est indiqué comme ancien.

En cas de panne, le dernier relevé est conservé sur cet appareil. À défaut, la vue « Archive » utilise les observations historiques de [Boussole Santé](https://sante.handled.tools/donnees), issues des fichiers [facilities.csv et er-hourly.csv](https://github.com/Arephan/quebec-er-wait-times/tree/main/data). Le fichier local `src/data/archive.json` regroupe 120 installations sur 16 régions et 17 observations par installation, du 19 décembre 2026 de 7 h à 23 h, heure de Montréal. Les noms et les adresses sont reformattés et les coordonnées arrondies. Chaque entrée de la série contient le taux en pourcentage, le nombre de patients présents et le nombre en attente. Les champs inconnus sont conservés à `null`. Les graphiques du direct utilisent jusqu’à 17 relevés successifs, sans mélanger les archives et le direct.

Les onglets régionaux utilisent les jeux de données [Chirurgies](https://www.donneesquebec.ca/recherche/dataset/chirurgies-portrait-de-la-liste-d-attente) et [MED-ÉCHO S15, 2025-2026](https://www.donneesquebec.ca/recherche/dataset/med-echo-rapport-s15-distribution-accouch-cesar-naiss-vivantes-mortinaiss-par-region-traitement/resource/1f36323b-c29d-4e51-a0e1-39c44fcc9b62) de Données Québec. Les actualisations et le tableau des naissances nécessitent un accès réseau.

Pour les chirurgies, le site consulte le [fichier CSV du ministère](https://www.msss.gouv.qc.ca/professionnels/statistiques/documents/chirurgie/Chirurgie_ListeAttente.csv) et les pages de l’API de Données Québec. Le CSV est prioritaire pour une même région et une même période. L’API utilise `PeriodeAttente` et `Total`. Le lecteur accepte aussi `Periode`, `Periode_financiere` et `Total_general`. Si le rapport est incomplet, le site peut demander séparément la Mauricie et le Centre-du-Québec (`q=RSS04`) et le Nord-du-Québec (`q=RSS10`). Chaque ligne de la vue d’ensemble affiche la dernière période disponible pour la région et l’indicateur choisi. Pour comparer les régions sur une période commune, choisir une période dans le menu. Les données absentes sont signalées et ne sont pas comptées comme des zéros.

Le tableau de chirurgie utilise en priorité les données publiées en ligne, puis les relevés déjà enregistrés dans ce navigateur, puis les archives incluses. Les données sont sélectionnées par région et par période. Un échec de connexion ne masque pas les valeurs disponibles. « Détails de connexion » affiche les erreurs des deux services.

Le fichier `src/data/chirurgies.json` reprend les chiffres du système SIMASS du ministère, diffusés par [Données Québec](https://www.donneesquebec.ca/recherche/dataset/chirurgies-portrait-de-la-liste-d-attente) sous [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) et consultés via Index Santé pour les périodes [06](https://www.indexsante.ca/chirurgies/periode-financiere-P06-2026-2027.php), [07](https://www.indexsante.ca/chirurgies/periode-financiere-P07-2026-2027.php) et [08](https://www.indexsante.ca/chirurgies/) de l’exercice 2026–2027. Les valeurs ont été regroupées par période, région, délai et spécialité. Les tests vérifient les sommes des spécialités dans ces 14 régions.

Pour la Mauricie et le Centre-du-Québec (RSS04), les archives d’Index Santé couvrent les périodes se terminant le [7 mars](https://www.indexsante.ca/chirurgies/periode-financiere-P12-2025-2026.php), le [31 mars](https://www.indexsante.ca/chirurgies/periode-financiere-P13-2025-2026.php) et le [2 mai 2026](https://www.indexsante.ca/chirurgies/periode-financiere-P01-2026-2027.php). Les tableaux consultés pour les périodes 02 à 08 de 2026–2027 ne contenaient aucun chiffre pour cette région. Un relevé plus récent obtenu en ligne s’affichera automatiquement.

Le Nord-du-Québec (RSS10) porte la couverture de l’archive à 16 régions. Deux extraits complémentaires couvrent des périodes distinctes de 2026–2027.

- La [Clinique Omicron](https://cliniqueomicron.ca/liste-attente-chirurgie-quebec/) fournit les totaux par délai et le détail de cinq spécialités pour la [période 04](https://www.indexsante.ca/chirurgies/periode-financiere-P04-2026-2027.php).
- Pour la période 08, [Boussole Santé](https://sante.handled.tools/chirurgies/nord-du-quebec-chirurgie-generale) indique 63 personnes en chirurgie générale, dont aucune en attente depuis plus de six mois. L’archive inclut uniquement cette spécialité pour cette période.

Les champs absents restent à `null`. Le site ne déduit aucun total régional d’un extrait partiel.

Les 13 périodes financières de chaque exercice vont d’avril à mars. Par exemple, le code `2627-P01` désigne la première période de 2026–2027. La date de modification du catalogue ne détermine pas le choix du relevé. Cliquer sur le nom de la région pour voir le détail par spécialité.

Fond de carte détaillé © [contributeurs OpenStreetMap](https://www.openstreetmap.org/copyright).

## Hébergement

Vite relaie les sources de données pendant le développement et la prévisualisation. Un hébergeur statique ne reprend pas cette configuration. Le site tente alors les requêtes directes si les règles CORS des services le permettent. Pour un déploiement avec relais, configurer les routes de `vite.config.js` sur le serveur de production. Ne pas exposer le serveur de développement comme serveur public.
