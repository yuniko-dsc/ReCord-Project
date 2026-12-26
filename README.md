<p align="center">
  <img src="docs/images/banniere.svg" width="100%" alt="Re:Cord, le client Discord pensé pour la voix. Natif pour Windows, écrit en Rust.">
</p>

<p align="center">
  <a href="#le-son">Le son</a> &nbsp;&nbsp;
  <a href="#les-plugins">Les plugins</a> &nbsp;&nbsp;
  <a href="#tout-ce-quil-fait">Fonctions</a> &nbsp;&nbsp;
  <a href="#construire">Construire</a> &nbsp;&nbsp;
  <a href="docs/GUIDE.md">Guide technique</a>
</p>

Re:Cord est un client Discord natif pour Windows. Il donne la main sur le son pendant l'appel : gain du micro, place de la voix, changement de voix, volume de chaque personne. Il s'occupe aussi du reste : messages, serveurs, diffusions, profils, plugins et thèmes.

> [!WARNING]
> **Client non officiel.** Discord interdit ces clients et peut bannir le compte utilisé. Préfère un compte secondaire.

## Le son

<img src="docs/images/gain.svg" width="100%" alt="Le gain du micro monte de 0 à +100 dB et le niveau envoyé suit.">

Le gain va de -60 à +100 dB et se règle en direct.

- **Réel** multiplie chaque échantillon, sans rien retenir. C'est le plus fort, mais la voix se déforme quand elle touche le plafond.
- **Propre** suit la voix. Les mots restent nets, un peu moins forts.

Un son numérique s'arrête à 0 dBFS, chez Discord comme partout. Re:Cord affiche le gain vraiment obtenu.

<img src="docs/images/trajet.svg" width="100%" alt="Trajet de la voix : micro, nettoyage, voix, gain, place, envoi.">

Le son est pris à l'origine, sans les effets du pilote. La réduction du bruit, l'écho et le niveau automatique viennent de WebRTC. Quinze voix sont prêtes, d'Homme à Grotte, et une seizième se règle à la main.

<img src="docs/images/place.svg" width="100%" alt="La voix tourne autour de la tête de l'auditeur et le volume de chaque oreille suit.">

La voix se pose autour de la tête de l'auditeur, à un ou deux endroits. Cela s'entend au casque, chez quelqu'un qui n'a pas coupé la stéréo, même avec un micro mono.

## Les plugins

<img src="docs/images/plugins.svg" width="100%" alt="MessageLogger garde en rouge un message supprimé.">

Les 71 plugins reprennent des idées de [Vencord](https://github.com/Vendicated/Vencord), d'[Equicord](https://github.com/Equicord/Equicord) et de Nightcord, réécrites en Rust. Les réglages de Vencord et d'Equicord s'importent.

## Tout ce qu'il fait

| Domaine | Fonctions |
|---|---|
| **Conversations** | Réponses, réactions, fils, forums, sondages, épingles, messages vocaux, fichiers, autocollants, GIF, export |
| **Applications** | Commandes, boutons, menus et formulaires |
| **Appels** | Diffusion d'écran, caméra, musique dans le micro, table de sons, appuyer pour parler, volume par personne |
| **Serveurs** | Dossiers, invitations, visite, paramètres, modération, accueil, conférences |
| **Comptes** | Plusieurs comptes ensemble, activité personnalisée, Spotify, quêtes faites pour de vrai, boutique en orbes |
| **Apparence** | Neuf thèmes, dégradés, image ou GIF en fond, animations |
| **Vie privée** | Jetons dans le coffre de Windows, conversations cachées pendant une diffusion |

### Ce qu'il ne fait pas

- Afficher la caméra des autres.
- Tourner sous macOS ou Linux, ou dans une autre langue que le français.
- Payer en argent réel, transférer un serveur, montrer la découverte ou les activités : cela reste au client officiel.
- Résoudre un captcha à ta place, ou faire avancer une quête sans que tu la fasses.

### Où il en est

La stéréo, les décibels et la hauteur de voix ont été confirmés en vrai. D'autres fonctions passent les tests automatiques mais attendent un essai sur le vrai Discord. La [feuille de route](docs/FEUILLE-DE-ROUTE.md) en donne la liste.

## Commencer

Re:Cord tient dans un seul fichier, sans installateur. Au premier lancement, il demande une clé. Elle ne sert qu'une fois : changer de PC ou de session Windows en demande une nouvelle.

La webcam, la diffusion d'une vidéo et la conversion en GIF demandent [ffmpeg](https://ffmpeg.org).

Pour voir l'interface sans compte :

```
ReCord.exe --demo
```

## Construire

Il faut Rust, les outils C++ de Visual Studio, CMake et NASM, les deux derniers dans le `PATH`.

```
winget install NASM.NASM
cargo build --release -p record-app
```

Le programme est `target/release/record-app.exe`. Sans NASM tout se construit, mais l'encodeur vidéo est environ quatre fois plus lent.

| Dossier | Rôle |
|---|---|
| `crates/record-audio` | Calcul du son |
| `crates/record-voice` | Micro, sortie et appels, avec Songbird et le chiffrement DAVE |
| `crates/record-discord` | Connexion, serveurs, messages, commandes |
| `crates/record-stream` | Capture, encodage H.264, diffusions |
| `crates/record-app` | Fenêtre et écrans, avec egui |
| `Site` | Site de présentation, à ouvrir avec `Site/index.html` |

Tests, données, raccourcis et détails de chaque réglage : [guide technique](docs/GUIDE.md).

## Crédits

Icônes [Lucide](https://lucide.dev) (ISC). Émojis Twemoji (CC-BY 4.0). Badges [discord-badges](https://github.com/mezotv/discord-badges) (MIT). Traitement de la voix [sonora](https://github.com/dignifiedquire/sonora) (BSD-3-Clause). Appels [Songbird](https://github.com/serenity-rs/songbird). Police Mona Sans (OFL).

Re:Cord n'est pas affilié à Discord. Discord est une marque de Discord Inc.
