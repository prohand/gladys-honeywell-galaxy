# Honeywell Galaxy

Pilotez et surveillez une centrale d'alarme **Honeywell Galaxy Dimension** (GD-48, GD-96, GD-264, GD-520) depuis Gladys, en local, via son module Ethernet : mode de chaque groupe, alarmes, état des zones, mise en et hors service.

## Prérequis

- Une centrale Galaxy équipée d'un **module Ethernet** (E080) relié à votre réseau, avec une adresse IP fixe.
- Dans la programmation de la centrale (par votre installateur ou avec le logiciel RSS) :
  - format **SIA niveau 4** (le seul niveau qui accepte les commandes) ;
  - **chiffrement désactivé** sur le module Ethernet ;
  - un utilisateur de type **« distant »** (remote) avec un code à 6 chiffres ;
  - si besoin, l'adresse IP de Gladys autorisée pour l'accès SIA.
- Gladys se connecte au module sur le **port TCP 10005** : rien à ouvrir côté Gladys.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **Honeywell Galaxy** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Dans l'onglet **Configuration** de l'intégration :

| Champ                        | Rôle                                                                                                        |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Adresse du module            | Adresse IP du module Ethernet, ex. `192.168.1.50`.                                                          |
| Port de commande             | `10005` sauf réglage particulier.                                                                           |
| Code distant                 | Code à 6 chiffres de l'utilisateur « distant ».                                                             |
| Numéro de compte             | Code client de la centrale. Il identifie les appareils dans Gladys : ne le changez plus ensuite.            |
| Groupes                      | Les groupes à afficher : `1=Maison, 2=Garage` ou `A1, A2` (1 à 32, A1 à D8).                                |
| Zones                        | Les zones à afficher : `1001=Porte d'entrée:door, 1002=Couloir`. Types : `motion`, `door`, `smoke`, `leak`. |
| Autoriser la mise en service | Désactivé par défaut : Gladys lit seulement la centrale. Activez-le pour armer et désarmer depuis Gladys.   |
| Intervalle                   | Fréquence de lecture de la centrale (10 s par défaut).                                                      |

Enregistrez, puis cliquez sur **Tester la connexion** : le message indique combien de groupes sont armés, ou la cause de l'échec (module injoignable, code refusé…).

Allez ensuite dans **Découverte** pour ajouter les groupes et les zones.

## Appareils

- **Groupe** : _Mode d'armement_ (Désarmé, Armé, Armé partiel), modifiable depuis Gladys si la commande est autorisée, et _Alarme_ (1 pendant une alarme).
- **Zone** : la détection (mouvement, ouverture, fumée ou fuite selon le type déclaré ; une ouverture vaut 1 quand elle est fermée), l'_autoprotection_ et l'_état brut_ de la zone (`closed`, `open`, `masked`, `fault`…).

Chaque appareil porte un badge « local », ou « injoignable » quand la centrale ne répond plus.

## Scènes et tableaux de bord

**Déclencheurs**

- _Alarme Galaxy déclenchée_ : un groupe passe en alarme (filtre : le groupe ; variables : numéro et nom du groupe).
- _Mode de la centrale Galaxy changé_ : un groupe est armé, armé en partiel ou désarmé, au clavier, au badge ou depuis Gladys (filtres : groupe, nouveau mode ; variables : nouveau mode, mode précédent, groupe).
- _Connexion à la centrale Galaxy changée_ : la centrale ne répond plus, ou répond de nouveau (variables : état, raison).

**Actions** (la commande doit être autorisée dans la configuration)

- _Armer ou désarmer la Galaxy_ : armer, armer en partiel, armer en forcé, désarmer, acquitter l'alarme ou annuler la mise en service, sur un groupe ou sur tous. Sortie : _accepté par la centrale_.
- _Exclure une zone Galaxy_ : exclut une zone pour la prochaine mise en service, ou la réintègre.
- _Lire la centrale Galaxy_ : lit la centrale tout de suite et donne aux actions suivantes le nombre de groupes armés, de groupes en alarme et de zones ouvertes.

**Widget** _Alarme Galaxy_ : compteurs (groupes armés, alarmes, zones ouvertes), l'état de chaque groupe et de la connexion, et, si la commande est autorisée, les boutons **Tout armer**, **Armer en partiel**, **Tout désarmer** et **Acquitter** (avec confirmation).

## Sécurité

Le code distant est conservé dans la configuration de Gladys et n'apparaît jamais dans les journaux. Tant que la commande n'est pas autorisée, l'intégration ne fait que lire la centrale. Une fois autorisée, tout utilisateur de Gladys peut armer ou désarmer : réservez-la à une installation de confiance.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-honeywell-galaxy/issues).
