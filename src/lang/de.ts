// German texts. Typed as Messages, so every key of en.ts must be here.
import { CONTACT } from '../ui/contact';
import { icon } from '../art/icons';
import { QUIRK, type Quirk, TRAIT, type Trait } from '../model/character';
import type { Illness } from '../model/health';
import type { GameDate } from '../model/messages';
import type { DangerType, TileType } from '../model/types';
import type { InsectLevel, LogTexts, Messages } from './en';

/** Grammatical gender, needed for articles: m/f/n, or pl for plural nouns. */
type Gender = 'm' | 'f' | 'n' | 'pl';

// \u00AD is a soft hyphen: invisible, but lets long compound words break at the join in narrow buttons.
const TILES: Record<TileType, { name: string; desc: string; g: Gender }> = {
  grass: { g: 'm', name: 'Rasen', desc: 'Kurzes Gras mit ein paar Würmern.' },
  fence: { g: 'm', name: 'Zaun', desc: 'Ein fester Zaun. Igel kommen nur durch Löcher hindurch.' },
  wall: { g: 'n', name: 'Dein Haus', desc: 'Hier wohnst du. Ein Zaunloch passt hier nicht hin.' },
  lightwell: {
    g: 'm',
    name: 'Lichtschacht',
    desc: 'Ein Schacht vor einem Kellerfenster. Sein Rost liegt nur auf dem Boden: Igel fallen durch die Lücke an der Wand.',
  },
  stairs: {
    g: 'f',
    name: 'Kellertreppe',
    desc: 'Steile Stufen in den Keller. Igel, die vorbeilaufen, können hinunterfallen.',
  },
  mower: {
    g: 'm',
    name: 'Mähroboter',
    desc: 'Seine Ladestation. Er mäht den Rasen, bemerkt Igel aber erst, wenn er sie berührt.',
  },
  pellets: {
    g: 'n',
    name: 'Schneckenkorn',
    desc: 'Es tötet die Beute der Igel im Umkreis. Räume es mit „Entfernen“ weg.',
  },
  snaptrap: {
    g: 'f',
    name: 'Schlagfalle',
    desc: 'Für Ratten gedacht, aber sie schnappt bei jedem zu, der am Köder schnuppert. Räume sie mit „Entfernen“ weg.',
  },
  ratpoison: {
    g: 'f',
    name: 'Köderbox mit Rattengift',
    desc: 'Kleine Igel passen durch das Loch und fressen das Gift. Räume die Box mit „Entfernen“ weg.',
  },
  flowers: { g: 'pl', name: 'Wild\u00ADblumen', desc: 'Heimische Blumen locken Käfer und Raupen an.' },
  shrub: { g: 'm', name: 'Wild\u00ADstrauch', desc: 'Dichtes Gebüsch, in dem sich Igel sicher fühlen.' },
  logs: { g: 'm', name: 'Totholz\u00ADhaufen', desc: 'Morsches Holz voller Käfer und Asseln.' },
  leaves: { g: 'm', name: 'Laub\u00ADhaufen', desc: 'Insekten und ein einfacher Nistplatz für einen Igel.' },
  compost: { g: 'm', name: 'Kompost\u00ADhaufen', desc: 'Würmer, Schnecken, Käfer und Asseln: ein Igel-Büfett.' },
  pond: { g: 'm', name: 'Teich', desc: 'Igel trinken am Ufer. Nur mit einer Rampe als Ausstieg ist er sicher.' },
  water: { g: 'f', name: 'Wasser\u00ADschale', desc: 'Eine flache Schale mit frischem Wasser. Niemals Milch geben!' },
  food: {
    g: 'f',
    name: 'Futter\u00ADstelle',
    desc: 'Wird jeden Abend mit 4 Portionen Igelfutter aufgefüllt. Je mehr Igel hier fressen, desto eher muss sie gereinigt werden.',
  },
  house: { g: 'n', name: 'Igel\u00ADhaus', desc: 'Der beste Nistplatz. Hier ziehen Igelmütter ihre Jungen groß.' },
  birdfeeder: {
    g: 'n',
    name: 'Vogel\u00ADfutter\u00ADhaus',
    desc: 'Spatzen und Eichhörnchen kommen öfter zu Besuch. Den Igeln ist es egal.',
  },
  hole: {
    g: 'n',
    name: 'Zaun\u00ADloch',
    desc: 'Eine 13 cm große Lücke, durch die Igel hereinkommen. Gehört in den Zaun.',
  },
};

const ARTICLES: Record<Gender, { inDat: string; acc: string; yourAcc: string }> = {
  m: { inDat: 'im', acc: 'den', yourAcc: 'deinen' },
  f: { inDat: 'in der', acc: 'die', yourAcc: 'deine' },
  n: { inDat: 'im', acc: 'das', yourAcc: 'dein' },
  pl: { inDat: 'in den', acc: 'die', yourAcc: 'deine' },
};

/** "im Laubhaufen", "in der Wasserschale". */
const inThe = (t: TileType): string => `${ARTICLES[TILES[t].g].inDat} ${TILES[t].name}`;
/** "den Laubhaufen", "das Igelhaus". */
const theAcc = (t: TileType): string => `${ARTICLES[TILES[t].g].acc} ${TILES[t].name}`;
/** "deinen Laubhaufen", "dein Igelhaus". */
const yourAcc = (t: TileType): string => `${ARTICLES[TILES[t].g].yourAcc} ${TILES[t].name}`;

const INSECT_LEVELS: Record<InsectLevel, string> = { scarce: 'kaum welche', some: 'einige', plenty: 'reichlich' };

const MONTHS = ['April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November'];
const date = (d: GameDate): string => `Jahr ${d.year} · ${MONTHS[d.month]} · Nacht ${d.night} von ${d.nights}`;

const list = (names: string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}`;

const FELL_INTO = { pond: 'in den Teich', lightwell: 'in den Lichtschacht', stairs: 'die Kellertreppe hinunter' };
const ADVICE: Record<DangerType, string> = {
  pond: 'Eine Rampe macht den Teich sicher.',
  lightwell: 'Ein Gitter, das auch das Fenster abdeckt, macht den Lichtschacht sicher.',
  stairs: 'Ziegelsteine auf den Stufen machen die Kellertreppe sicher.',
  mower: 'Mit einer Zeitschaltung fährt der Mähroboter nur am Tag.',
  snaptrap: 'Auf dem Boden ist eine Schlagfalle für Igel nie sicher. Räume sie weg.',
};

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** An amount with the drawn coin: only for texts that are shown as HTML. */
const coins = (n: number): string => `${icon('coin', 'Münzen')}\u00a0${n}`;

/** Each completes the sentence “Bramble is …”. */
const TRAITS: Record<Trait, string> = {
  [TRAIT.bolts]: 'schnell auf der Flucht',
  [TRAIT.standsFirm]: 'nicht leicht zu erschrecken',
  [TRAIT.huffs]: 'schnell am Fauchen',
  [TRAIT.calm]: 'ruhig',
  [TRAIT.staysCurled]: 'beim Einigeln besonders gründlich',
  [TRAIT.uncurlsSoon]: 'nie lange eingerollt',
  [TRAIT.climber]: 'beim Klettern wie ein Bergsteiger',
  [TRAIT.grounded]: 'am liebsten am Boden unterwegs',
  [TRAIT.shoves]: 'beim Wegschieben nicht zimperlich',
  [TRAIT.careful]: 'behutsam',
  [TRAIT.curious]: 'neugierig',
  [TRAIT.gourmet]: 'wählerisch beim Fressen',
  [TRAIT.greedy]: 'verfressen',
  [TRAIT.sleepy]: 'verschlafen',
  [TRAIT.lively]: 'lebhaft',
  [TRAIT.leisurely]: 'gemächlich',
  [TRAIT.noisy]: 'laut',
  [TRAIT.persistent]: 'hartnäckig',
  [TRAIT.clumsy]: 'tollpatschig',
};

/** What is special about it, as a sentence. */
const QUIRKS: Record<Quirk, (name: string) => string> = {
  [QUIRK.sniffsTheWind]: (name) => `${name} bleibt oft mitten im Laufen stehen und hält die Nase in den Wind.`,
  [QUIRK.rain]: (name) => `Nach dem Regen sucht ${name} besonders lange nach Regenwürmern.`,
  [QUIRK.earwigs]: (name) => `Für einen Ohrwurm läuft ${name} quer durch den ganzen Garten.`,
  [QUIRK.leafOnSpines]: (name) => `${name} hat oft ein Blatt an den Stacheln hängen.`,
  [QUIRK.sneezes]: (name) => `${name} niest oft, wenn beim Wühlen Erde an die Nase kommt.`,
  [QUIRK.smacks]: (name) => `${name} schmatzt so laut, dass alle wissen, wer da frisst.`,
  [QUIRK.sameWay]: (name) => `${name} geht jede Nacht denselben Weg, Schritt für Schritt.`,
  [QUIRK.secretPaths]: (name) => `${name} kennt jeden Schleichweg unter den Sträuchern.`,
  [QUIRK.rustles]: (name) => `${name} raschelt im Laub so laut, dass man ein viel größeres Tier erwartet.`,
  [QUIRK.flowers]: (name) => `${name} schiebt sich mitten durch die Blumen, statt außen herum zu gehen.`,
  [QUIRK.snores]: (name) => `${name} schnarcht. Man hört es durch das Laub.`,
  [QUIRK.drinksLong]: (name) => `${name} trinkt oft lange, bevor es weitergeht.`,
  [QUIRK.compost]: (name) => `${name} stochert ausgiebig am Komposthaufen herum.`,
  [QUIRK.hides]: (name) => `${name} versteckt sich manchmal so gut, dass niemand mehr sucht.`,
  [QUIRK.blackbird]: (name) => `${name} ist manchmal noch unterwegs, wenn die erste Amsel singt.`,
  [QUIRK.hearsBeetles]: (name) => `${name} hört einen Käfer schon, bevor er zu sehen ist.`,
  [QUIRK.sniffsTwice]: (name) => `${name} beschnuppert alles zweimal, sicher ist sicher.`,
  [QUIRK.stretches]: (name) => `${name} streckt sich erst einmal ausgiebig, bevor es losgeht.`,
  [QUIRK.nestLeaves]: (name) => `${name} trägt immer noch ein paar Blätter mehr ins Nest.`,
};

const SIGNS: Record<Illness, (name: string) => string> = {
  worms: (name) =>
    `${name} hustet: zu viele Würmer. Sie kommen mit Schnecken und Regenwürmern, und ein Igel wird davon mit der Zeit dünner. Wo es reichlich Insekten gibt, erholt er sich oft von selbst.`,
  germs: (name) =>
    `${name} hat Durchfall und hinterlässt grünen Kot. Solche Keime verbreiten sich, wo viele Igel an einer schmutzigen Futterstelle fressen.`,
  poison: (name) =>
    `${name} hat Rattengift gefressen. Es löst innere Blutungen aus, und das zeigt sich erst nach Tagen.`,
};

const FORECAST = {
  rain: 'Heute Nacht regnet es. Das lockt Regenwürmer und Schnecken heraus.',
  dry: 'Eine trockene Nacht steht bevor. Die Würmer bleiben tief im Boden, und die Igel werden sehr durstig: Gibt es Wasser im Garten?',
};

const log: LogTexts = {
  newHog: (p) => `Ein neuer Igel ist durch den Zaun geschlüpft. Wir nennen ${p.sex === 'f' ? 'sie' : 'ihn'} ${p.name}.`,
  visitor: (p) => `${p.name} kommt wieder zu Besuch.`,
  hogletOut: (p) => `Igelbaby ${p.name} tapst aus dem Nest.`,
  familyOut: (p) => `${p.mother} führt ${list(p.names)} hinaus in den Garten.`,
  wakesUp: (p) => `${p.name} wacht ${inThe(p.item)} auf.`,
  thirstyLeft: (p) => `${p.name} findet hier nichts zu trinken und sucht anderswo nach Wasser.`,
  thirstyHome: (p) => `${p.name} findet hier nichts zu trinken und geht früher nach Hause.`,
  quarrel: (p) => `${p.winner} und ${p.loser} streiten sich ums Futter. ${p.loser} gibt nach.`,
  quarrelMet: (p) => `${p.winner} und ${p.loser} begegnen sich und streiten. ${p.loser} gibt nach.`,
  quarrels: (p) =>
    `${p.count} Streitereien an den Futterstellen. Igel fressen lieber allein. Damit sie sich seltener treffen, helfen mehrere Futterstellen mit viel Abstand und vor allem viel natürliche Nahrung: Insekten leben in Totholz, Laub, Kompost, Wildblumen und unter Sträuchern.`,
  movedIn: (p) => `${p.name} ist in ${yourAcc(p.item)} eingezogen!`,
  grownUp: (p) => `${p.name} ist erwachsen (${p.weight} g) und hat das Nest verlassen.`,
  courting: (p) => `${p.male} umkreist ${p.female}, und sie faucht ihn an: ein Igelkarussell!`,
  mated: (p) => `${p.male} hat ${p.female} für sich gewonnen. Sie paaren sich, dann geht jeder wieder seiner Wege.`,
  litter: (p) =>
    `${p.mother} hat ${p.names.length} Igelbabys bekommen: ${list(p.names)}!${p.father ? ` Der Vater ist ${p.father}.` : ''}`,
  fellIn: (p) =>
    `${p.name} ist ${FELL_INTO[p.danger ?? 'pond']} gefallen und kommt nicht heraus. Die Rettungsdrohne ist unterwegs!`,
  mowerHurt: (p) => `Der Mähroboter hat ${p.name} verletzt. Die Rettungsdrohne ist unterwegs!`,
  trapHurt: (p) => `${p.name} ist in eine Schlagfalle geraten und schwer verletzt. Die Rettungsdrohne ist unterwegs!`,
  ateBait: (p) => `${p.name} zwängt sich in die Köderbox für Ratten und frisst davon. Noch ist nichts zu merken …`,
  passedSafely: (p) =>
    `${p.name} spaziert ${p.danger === 'stairs' ? 'an der Kellertreppe' : 'am Lichtschacht'} vorbei. Gut, dass dort ${p.danger === 'stairs' ? 'Ziegelsteine liegen' : 'ein Gitter liegt'}!`,
  searchYoung: (p) => `${p.mother} hat Igelbabys im Garten! Die Drohne sucht in den Häusern nach ihnen.`,
  foundYoung: (p) => `Gefunden! Die Drohne bringt ${list(p.names)} zu ihrer Mutter.`,
  droneRescue: (p) =>
    `Die Drohne hat ${list(p.names)} für einen Monat in die Igelstation gebracht. ${p.nextCost ? `Das hat nichts gekostet, weil es hier der erste Unfall dieser Art war. Beim nächsten kostet jeder Flug ${coins(p.nextCost)}.` : `Das hat ${coins(p.coins)} gekostet.`} ${ADVICE[p.danger ?? 'pond']}`,
  youngRescue: (p) =>
    `Die Drohne ist noch einmal geflogen, um ${list(p.names)} zur Mutter ${p.mother} zu bringen. ${p.free ? 'Dieser Flug hat nichts gekostet.' : `Das hat ${coins(p.coins)} gekostet.`}`,
  signs: (p) => SIGNS[p.illness](p.name),
  fellIll: (p) =>
    `${p.illness === 'poison' ? `${SIGNS.poison(p.name)} ` : ''}${p.name} liegt am hellen Tag im Garten, zu krank, um sich zu verstecken. Klicke oder tippe auf ${p.name}, um die Igelstation zu rufen!`,
  centreCalled: (p) =>
    `Die Igelstation hat ${list([p.name, ...p.young])} abgeholt und kümmert sich gut um ${p.young.length ? 'alle' : 'das Tier'}. Gut, dass du hingesehen hast!${p.poisoned ? ` Es gibt ein Gegengift, und ${p.name} hatte Glück: Igelstationen berichten, dass für die meisten vergifteten Igel jede Hilfe zu spät kommt.` : ''}`,
  sickFound: (p) => `${p.name} liegt noch immer im Garten und ist sehr krank. Die Rettungsdrohne ist unterwegs!`,
  sickRescue: (p) =>
    `Die Drohne hat ${list(p.names)} in die Igelstation gebracht. Nach so langer Zeit ohne Hilfe dauert die Pflege zwei Monate. Das hat ${coins(p.coins)} gekostet. Wenn du tagsüber anrufst, kommt die Station kostenlos.`,
  feederDirty: () =>
    'Eine Futterstelle ist sehr schmutzig, und dort verbreiten sich Keime. Klicke oder tippe mit „Ansehen“ darauf, um sie zu reinigen.',
  feederCleaned: () => 'Die Futterstelle ist wieder sauber.',
  backAgain: (p) => `${p.name} ist wieder gesund und zurück aus der Igelstation.`,
  allBackAgain: (p) => `${list(p.names)} sind wieder gesund und zurück aus der Igelstation.`,
  evicted: (p) => `${p.name} hat kein Zuhause mehr, weil du ${theAcc(p.item)} entfernt hast.`,
  dusk: (p) => `Die Dämmerung bricht herein. ${date(p.date)}.`,
  quiet: () => '…im Garten ist es still. Ohne Zaunloch kann kein Igel herein.',
  morning: (p) => `Morgen: Du hast ${coins(p.coins)} verdient.`,
  forecast: (p) => FORECAST[p.weather],
  freshGarden: () =>
    'Ein neuer Garten. Schaffe Lebensraum und beginne dann die Nacht, um deine ersten Igel kennenzulernen.',
  dangers: () => 'Noch ist hier nicht alles sicher für Igel. Sieh dich in deinem Garten um!',
  insectsDying: (p) =>
    `Die Insekten ${inThe(p.item)} sterben, und das liegt nicht nur an den Igeln. Sieh nach, was dort in der Nähe liegt.`,
  pelletsGone: () => 'Das Schneckenkorn ist weg. Die Insekten im Umkreis können sich erholen.',
  trapGone: () => 'Die Schlagfalle ist weg. Gegen Ratten hilft am meisten, nichts Fressbares herumliegen zu lassen.',
  ratPoisonGone: () => 'Das Rattengift ist weg. Es gehört in den Sondermüll, nicht in die Tonne.',
  houseSafe: (p) =>
    `Geschafft: Rund ums Haus ist jetzt alles sicher für Igel! Dafür bekommst du ${coins(p.coins)}. ${p.plaque ? 'Am Haus hängt nun die Plakette „Igelfreundlicher Garten“.' : 'Sobald auch jeder Teich eine Rampe hat, hängt am Haus die Plakette „Igelfreundlicher Garten“.'}`,
  plaqueGone: () => 'Die Plakette ist abgenommen: Ein Teich hat keine Rampe, und Igel könnten hineinfallen.',
  plaqueUp: () => 'Alles sicher: Am Haus hängt die Plakette „Igelfreundlicher Garten“!',
  firstTasksDone: () =>
    'Geschafft: Die ersten Schritte sind getan! Jetzt zählt, dass deine Igel bis zum Winter schwer genug werden.',
  welcome: () => 'Willkommen! Tagsüber gestaltest du deinen Garten, nachts schaust du, wer zu Besuch kommt.',
  tip: () =>
    'Igel brauchen einen Weg hinein (Zaunlöcher), Insekten (Totholz, Kompost, Laub, Blumen), Wasser und einen Platz zum Nisten.',
};

export const de: Messages = {
  langName: 'Deutsch',

  page: {
    appTitle: 'Igelgarten',
    gardens: 'Gärten',
    fullscreen: 'Vollbild',
    sound: 'Ton',
    soundOff: 'Ton ausschalten',
    soundOn: 'Ton einschalten',
    show3d: 'Garten in 3D zeigen',
    showFlat: 'Garten flach zeigen',
    no3d: 'Der Garten lässt sich hier nicht in 3D zeigen. Vielleicht fehlt dem Browser WebGL, oder die Verbindung war gestört.',
    dayHeading: 'Tagsüber: Pflege deinen Garten',
    firstTasks: 'Erste Schritte',
    startNight: 'Nacht beginnen',
    dangerHint:
      'Manches in deinem Garten schadet Igeln. Zeige auf alles, was verdächtig aussieht: Dort steht, was zu tun ist.',
    nightHeading: 'Nacht',
    pause: 'Pause (P)',
    playOn: 'Weiterspielen (P)',
    skip: 'Bis zum Morgen vorspulen',
    winterHeading: 'Winter',
    skipWinter: 'Zum Frühling springen',
    yourHedgehogs: 'Deine Igel',
    album: 'Album',
    overview: 'Alle Fotos',
    back: '← Zurück',
    previous: '‹ Voriger Igel',
    next: 'Nächster Igel ›',
    goodMorning: 'Guten Morgen!',
    yourGardens: 'Deine Gärten',
    newGarden: 'Neuer Garten',
    importGarden: 'Datei importieren',
    close: 'Schließen',
    saveWarning: 'Dein Garten wird nicht gespeichert!',
    saveAgain: 'Noch einmal speichern',
    exportUnsaved: 'Diesen Garten exportieren',
    help: 'Hilfe',
    showTour: 'Tour zeigen',
    tourNext: 'Weiter',
    tourBack: 'Zurück',
    tourSkip: 'Überspringen',
    tourEnd: 'Los geht’s!',
    about: 'Kontakt & Datenschutz',
  },

  tiles: TILES,

  states: {
    waiting: 'noch nicht da',
    idle: 'schaut sich um',
    wander: 'erkundet',
    sniff: 'schnuppert',
    toInsect: 'jagt einen Happen',
    eat: 'frisst',
    toFood: 'läuft zur Futterstelle',
    feed: 'an der Futterstelle',
    toWater: 'geht trinken',
    drink: 'trinkt',
    atBait: 'frisst Rattengift',
    avoid: 'geht aus dem Weg',
    quarrel: 'streitet sich',
    rolledUp: 'hat sich eingerollt',
    follow: 'folgt der Mutter',
    toMate: 'folgt dem Duft eines Weibchens',
    courting: 'wirbt um ein Weibchen',
    courted: 'wird umworben und faucht',
    paired: 'paart sich',
    toNest: 'geht schlafen',
    toHole: 'macht sich auf den Weg',
    sleeping: 'schläft',
    gone: 'hat den Garten verlassen',
    inPond: 'im Teich, wartet auf die Drohne',
    trapped: 'gefangen, wartet auf die Drohne',
    hurt: 'verletzt, wartet auf die Drohne',
    sick: 'krank, wartet auf die Drohne',
    airlift: 'fliegt zur Igelstation',
    curledUp: 'eingerollt, wartet',
  },

  date,
  temperature: (p) => `${p.degrees} °C`,
  temperatureHint:
    'Die Temperatur dieser Nacht. Je kälter die Nacht, desto mehr Gewicht kostet sie die Igel und desto weniger Insekten sind unterwegs.',
  weather: { rain: 'Regen', dry: 'Trocken' },
  weatherHint: FORECAST,

  place: {
    notOnFence: 'Zaunlöcher gehören in den Zaun.',
    cornerPost: 'Nicht auf einen Eckpfosten.',
    isFence: 'Das ist der Zaun.',
    occupied: 'Hier ist schon etwas. Entferne es zuerst.',
    isHouse: 'Das gehört zu deinem Haus.',
    nothingToFix: 'Hier ist keine Gefahr.',
    needsBank: 'Die Rampe muss ans Ufer reichen. Setze sie an den Rand des Teichs.',
    alreadySafe: 'Hier ist es schon sicher.',
    justRemove: 'Das lässt sich nicht absichern. Entferne es.',
  },

  guests: {
    cat: {
      name: 'Katze',
      states: {
        arrive: 'kommt über den Zaun',
        walk: 'erkundet den Garten',
        sit: 'sitzt und schaut',
        watch: 'traut dem Igel nicht',
        ride: 'fährt auf dem Mähroboter mit',
        leave: 'macht sich davon',
      },
    },
    blackbird: {
      name: 'Amsel',
      states: {
        arrive: 'kommt angeflogen',
        walk: 'hüpft umher',
        sit: 'lauscht nach Würmern',
        watch: 'passt auf',
        ride: 'fährt mit',
        leave: 'fliegt davon',
      },
    },
    squirrel: {
      name: 'Eichhörnchen',
      states: {
        arrive: 'kommt über den Zaun',
        walk: 'huscht durch den Garten',
        sit: 'hält Ausschau',
        watch: 'passt auf',
        ride: 'fährt mit',
        leave: 'huscht davon',
      },
    },
    sparrow: {
      name: 'Haussperling',
      states: {
        arrive: 'kommt angeflogen',
        walk: 'hüpft umher',
        sit: 'sucht Körner',
        watch: 'passt auf',
        ride: 'fährt mit',
        leave: 'fliegt davon',
      },
    },
  },
  guestActs: {
    sing: 'singt',
    feed: 'frisst am Vogelfutterhaus',
    bury: 'vergräbt eine Nuss',
  },

  tooltip: {
    homeOf: (p) => `Zuhause von ${p.names}`,
    emptyNest: 'Leer: wartet auf Bewohner',
    hoglet: '(Igelbaby)',
    portions: (p) => `${p.left} von ${p.total} Portionen übrig`,
    dirty: 'Schmutzig: Hier verbreiten sich Keime.',
    clickToClean: 'Klicke oder tippe mit „Ansehen“ darauf, um sie zu reinigen.',
    safe: {
      pond: 'Sicher: Eine Rampe führt hinaus',
      lightwell: 'Sicher: Ein Gitter deckt Schacht und Fenster lückenlos ab',
      stairs: 'Sicher: Ziegelsteine machen die Stufen niedriger',
      mower: 'Sicher: Eine Zeitschaltung lässt ihn nur am Tag fahren',
    },
    unsafe: {
      pond: 'Steile Wände: Ein Igel, der hineinfällt, kommt nicht mehr heraus. Baue mit „Absichern“ eine Rampe.',
      lightwell:
        'An der Wand offen: Ein Igel, der hineinfällt, kommt nicht mehr heraus. Schließe die Lücke mit „Absichern“.',
      stairs:
        'Zu hohe Stufen: Ein Igel, der hinunterfällt, kommt nicht mehr herauf. Lege mit „Absichern“ Ziegelsteine hin.',
      mower: 'Er fährt auch nachts und verletzt Igel. Gib ihm mit „Absichern“ eine Zeitschaltung.',
    },
    plaque: 'Igelfreundlicher Garten: Hier lauert keine Gefahr mehr auf Igel.',
    poisoned: 'Schneckenkorn in der Nähe tötet die Insekten.',
    insects: (p) => `Insekten: ${INSECT_LEVELS[p.level]} (${p.left} von ${p.total})`,
  },

  tools: {
    inspect: {
      name: 'Ansehen',
      desc: 'Zeige oder tippe auf etwas, um mehr zu erfahren. Ein Klick auf eine schmutzige Futterstelle reinigt sie.',
    },
    remove: { name: 'Entfernen', desc: 'Räumt ein Feld. Für Gekauftes bekommst du die Hälfte der Kosten zurück.' },
    fix: {
      name: 'Absichern',
      desc: 'Macht eine Gefahr für Igel sicher. Zeige auf etwas, um zu erfahren, ob es gefährlich ist.',
    },
  },
  tasks: {
    insects: 'Locke Insekten an: mit Totholz, Laub, Kompost oder Blumen',
    water: 'Stelle Wasser bereit',
    nest: 'Schaffe einen Platz zum Nisten: Laubhaufen oder Igelhaus',
    danger: 'Sieh dich um und beseitige eine Gefahr',
    night: 'Beginne die erste Nacht und schau, wer kommt',
    resident: 'Warte, bis ein Igel einzieht',
  },
  dangerCount: (p) => `Gefahren beseitigt: ${p.done} von ${p.total}`,
  notEnoughCoins: 'Nicht genug Münzen.',

  gardens: {
    coins: 'Münzen',
    hedgehogs: 'Igel',
    unnamed: (p) => `Garten ${p.id}`,
    copyOf: (p) => `${p.name} (Kopie)`,
    open: 'Öffnen',
    backToEvening: 'Zurück zum Abend',
    rename: 'Umbenennen',
    duplicate: 'Kopieren',
    exportFile: 'Exportieren',
    remove: 'Löschen',
    newName: 'Name des Gartens:',
    confirmRemove: (p) => `„${p.name}“ löschen? Der Garten und seine Igel gehen verloren.`,
    nightNote:
      'Die Nacht ist angehalten. Wenn du jetzt einen Garten öffnest, geht sie verloren, und dieser Garten ist wieder am Abend davor.',
    unreadable: 'Dieser Garten lässt sich nicht lesen.',
    unsaved:
      'Der Garten, in dem du gerade spielst, wird nicht gespeichert. Der Browser hat keinen Platz dafür, oder er wurde in einem anderen Tab gelöscht. Lösche einen Garten, den du nicht brauchst, und speichere noch einmal, oder exportiere diesen in eine Datei.',
    noStorage:
      'In diesem Browser kann das Spiel nichts speichern. Dein Garten geht verloren, wenn du die Seite schließt, außer du exportierst ihn in eine Datei.',
    confirmLeave:
      'Der Garten, in dem du gerade spielst, konnte nicht gespeichert werden. Trotzdem verlassen und verlieren, was nicht gespeichert ist?',
    badFile: 'Diese Datei ist kein Garten, den das Spiel lesen kann.',
    full: 'Das hat nicht geklappt: Der Browser hat keinen Platz für einen weiteren Garten. Lösche zuerst einen.',
  },

  tour: {
    welcome: {
      heading: 'Willkommen in deinem Igelgarten!',
      text: 'Tagsüber machst du deinen Garten igelfreundlich, nachts schaust du, wer zu Besuch kommt. Das Ziel: Bis zum Winter soll jeder Igel schwer genug für den Winterschlaf sein.',
    },
    garden: {
      heading: 'Dein Garten',
      text: 'Durch das Loch im Zaun kommen die Igel herein. Zeige oder tippe auf etwas, um mehr darüber zu erfahren. Sieh dich gut um: Noch ist hier nicht alles sicher für Igel.',
    },
    tools: {
      heading: 'Bauen',
      text: 'Wähle hier etwas aus und klicke oder tippe dann in den Garten. Durch Ziehen baust du auf mehreren Feldern. Die Zahl ist der Preis in Münzen.',
    },
    tasks: {
      heading: 'Erste Schritte',
      text: 'Du weißt nicht, womit du anfangen sollst? Die Liste zeigt, was Igel zuerst brauchen. Erledigtes bekommt einen Haken.',
    },
    night: {
      heading: 'Die Nacht',
      text: 'Wenn du so weit bist, beginne die Nacht. Dann schaust du nur zu und kannst sie anhalten oder beschleunigen. Besuche bringen Münzen für den nächsten Tag.',
    },
    help: {
      heading: 'Noch Fragen?',
      text: 'Hier findest du die ganze Steuerung, wie das Spiel funktioniert, und auch diese Tour. Viel Spaß!',
    },
  },

  help: {
    controls: [
      {
        heading: 'Maus',
        keys: [
          ['Zeigen', 'erklärt, was dort ist'],
          ['Klicken oder ziehen', 'benutzt tagsüber das gewählte Werkzeug'],
          [
            'Klick auf einen Igel',
            'folgt ihm nachts, im Garten oder in der Liste. Tagsüber öffnet die Liste seine Seite im Album',
          ],
        ],
      },
      {
        heading: 'Touchscreen',
        keys: [
          ['Tippen oder ziehen', 'benutzt tagsüber das gewählte Werkzeug'],
          ['Tippen mit „Ansehen“', 'erklärt, was dort ist'],
          ['Auf einen Igel tippen', 'folgt ihm nachts'],
          ['Ein Finger', 'scrollt die Seite, mit „Ansehen“ und nachts'],
          ['Zwei Finger', 'zoomen. In 3D drehen und verschieben sie den Garten auch'],
        ],
      },
      {
        heading: 'Tastatur',
        keys: [
          ['P', 'hält die Nacht oder den Winter an und spielt weiter'],
          ['Esc', 'legt das Werkzeug weg und schließt Fenster'],
          ['Pfeiltasten', 'drehen und neigen den Garten in 3D'],
        ],
      },
      {
        heading: '3D-Ansicht mit der Maus',
        keys: [
          ['Mausrad', 'zoomt'],
          ['Rechte Taste + ziehen', 'dreht und neigt den Garten'],
          [
            'Mittlere Taste + ziehen oder Strg + rechte Taste + ziehen',
            'verschiebt den Garten, wenn er herangezoomt ist',
          ],
          ['Umschalt + Maus bewegen', 'dreht und neigt ohne Maustaste, praktisch am Touchpad'],
        ],
      },
    ],
    topics: [
      {
        heading: 'Was Igel brauchen',
        text: 'Einen Weg durch den Zaun, Insekten zum Fressen, Wasser und einen Platz zum Nisten. Insekten leben in Totholz, Laub, Kompost, Blumen und Sträuchern. Neuer Lebensraum braucht ein paar Nächte, bis er sich füllt, und je mehr es davon gibt, desto langsamer ist er leer gefressen. Eine Futterstelle hilft, wird aber schmutzig: Klicke mit „Ansehen“ darauf, um sie zu reinigen.',
      },
      {
        heading: 'Gefahren',
        text: 'Manches in und um den Garten schadet Igeln. Zeige auf alles, was verdächtig aussieht: Dort steht, ob „Absichern“ oder „Entfernen“ hilft. Nach einem Unfall bringt eine Drohne den Igel in die Igelstation, und er kommt später zurück. Beim ersten Mal an jeder Gefahr ist das kostenlos, danach kostet der Flug Münzen.',
      },
      {
        heading: 'Münzen',
        text: 'Igel, die zu Besuch kommen, bringen Münzen, und mehr, wenn sie satt gehen und Wasser gefunden haben. Auch wer einzieht und jedes Igelbaby bringt welche.',
      },
      {
        heading: 'Wetter',
        text: 'Neben dem Datum steht tagsüber, wie die kommende Nacht wird. Kalte Nächte kosten mehr Gewicht. Regen lockt Würmer und Schnecken hervor. Bei Trockenheit ist Wasser am wichtigsten.',
      },
      {
        heading: 'Gewicht und Winter',
        text: 'Eine Saison dauert von April bis November. Bis dahin braucht jeder Igel ein Gewicht, das zu Alter und Körperbau passt; die Balken in der Liste zeigen, wie weit er ist. Wer zu leicht ist, verbringt den Winter in der Igelstation.',
      },
      {
        heading: 'Bewohner und Nachwuchs',
        text: 'Igel, die den Garten kennen, ziehen manchmal in einen Laubhaufen oder ein Igelhaus ein. Ein gut genährtes Weibchen in einem Igelhaus kann im Sommer Junge bekommen, wenn ein Männchen es für sich gewonnen hat.',
      },
      {
        heading: 'Krankheit',
        text: 'Liegt ein Igel tagsüber im Garten, ist er krank. Klicke auf ihn, dann holt ihn die Igelstation kostenlos ab.',
      },
      {
        heading: 'Speichern',
        text: 'Dein Garten speichert sich in diesem Browser von selbst, tagsüber nach jeder Änderung und nach jeder Nacht. Eine laufende Nacht wird nicht gespeichert. Unter „Gärten“ kannst du weitere Gärten anlegen, kopieren oder in eine Datei exportieren.',
      },
    ],
  },

  /** Worded without "du" or "Sie", unlike the rest of the game. */
  about: {
    maker: {
      heading: 'Wer das Spiel macht',
      text: `Igelgarten ist ein kostenloses Hobbyprojekt von ${CONTACT.name}.`,
    },
    contact: 'Fragen, auch zum Datenschutz, gern an:',
    ai: {
      heading: 'Mit KI entwickelt',
      text: 'Dieses Spiel wurde mit Hilfe von KI entwickelt. Im Spiel selbst läuft keine KI.',
    },
    software: {
      heading: 'Software von anderen',
      text: 'Die 3D-Ansicht zeichnet Three.js, das unter der MIT-Lizenz frei verfügbar ist. Die Schriften Nunito, Fredoka und Caveat sind unter der SIL Open Font License frei verfügbar.',
    },
    licences: {
      three: 'Lizenz von Three.js (englisch)',
      nunito: 'Lizenz von Nunito (englisch)',
      fredoka: 'Lizenz von Fredoka (englisch)',
      caveat: 'Lizenz von Caveat (englisch)',
    },
    storage: {
      heading: 'Die Gärten bleiben im Browser',
      text: 'Gärten, gewählte Sprache, ob der Ton an ist und ob der Garten in 3D gezeigt wird, werden nur in diesem Browser gespeichert und nirgendwohin gesendet. Es gibt keine Cookies, keine Werbung und kein Tracking. Löschen geht unter „Gärten“ oder über die Websitedaten im Browser.',
    },
    hosting: {
      heading: 'Beim Aufruf der Seite',
      text: 'Die Seite liegt bei GitHub. Beim Öffnen speichert GitHub aus Sicherheitsgründen die IP-Adresse, möglicherweise auch in den USA. Ich habe darauf keinen Zugriff. Mehr dazu, auch zur Speicherdauer:',
    },
    githubPrivacy: 'Datenschutzerklärung von GitHub (englisch)',
    mail: {
      heading: 'E-Mails',
      text: 'Nachrichten verwende ich nur zum Antworten und lösche sie, wenn sie nicht mehr gebraucht werden. Das Postfach liegt bei GMX.',
    },
    rights: {
      heading: 'Rechte bei IP-Adressen und E-Mails',
      text: 'Der Verarbeitung kann jederzeit widersprochen werden, eine kurze Mail genügt. Bei den IP-Adressen geht das am besten direkt bei GitHub.',
      others:
        'Außerdem gibt es ein Recht auf Auskunft, Berichtigung, Löschung und Einschränkung sowie auf Beschwerde bei einer Datenschutzbehörde. Rechtsgrundlage ist das berechtigte Interesse, die Seite sicher bereitzustellen und Mails zu beantworten (Art. 6 Abs. 1 lit. f DSGVO).',
    },
    asOf: 'Stand: Dezember 2026',
  },

  hogs: {
    none: 'Noch keine Igel. Mach den Garten einladend und beginne die Nacht!',
    hoglet: 'Igelbaby',
    livesIn: (p) => `wohnt ${inThe(p.item)}`,
    visitor: 'zu Besuch',
    elsewhere: 'heute Nacht woanders',
    outNow: 'Unterwegs im Garten',
    notOut: 'Im Nest oder woanders',
    atCentre: (p) => `noch ${plural(p.nights, 'Nacht', 'Nächte')} in der Igelstation`,
    visits: (p) => plural(p.n, 'Besuch', 'Besuche'),
    weight: (p) => `${p.weight} von ${p.goal} g`,
    age: (p) => (p.winters ? plural(p.winters, 'Jahr alt', 'Jahre alt') : 'dieses Jahr geboren'),
    build: { small: 'zierlich', medium: 'mittelgroß', large: 'groß' },
    food: 'Nahrung',
    water: 'Wasser',
    foodNeeds: ['satt', 'hungrig', 'sehr hungrig'],
    waterNeeds: ['gut', 'durstig', 'sehr durstig'],
    family: (p) => `Familie von ${p.name}`,
    signs: { worms: 'hustet', germs: 'hat Durchfall', poison: 'vergiftet' },
    lyingIll: 'liegt krank im Garten',
    callCentre: 'Zu krank, um sich zu verstecken. Klicke oder tippe, um die Igelstation zu rufen: Sie kommt kostenlos.',
  },

  album: {
    here: 'In deinem Garten',
    former: 'Ehemalige',
    day: (d) => `Nacht ${d.night} · ${MONTHS[d.month]} · Jahr ${d.year}`,
    leftIn: (p) => `bis Jahr ${p.year}`,
    sex: { f: 'Weibchen', m: 'Männchen' },
    character: (p) => `${p.name} ist ${list(p.traits.map((trait) => TRAITS[trait]))}. ${QUIRKS[p.quirk](p.name)}`,
    birthday: 'Geboren',
    firstSeen: 'Zuerst gesehen',
    left: 'Ausgezogen',
    leftFor: (p) => `November im Jahr ${p.year}, lebt jetzt in einer Igelstation`,
    home: 'Zuhause',
    visits: 'Besuche',
    weight: 'Gewicht',
    grams: (p) => `${p.weight} g`,
    weightSoFar: 'Gewicht im Lauf des Lebens',
    notWeighed: 'Noch nicht gewogen.',
    goal: (p) => `Winterziel, zuletzt ${p.goal} g`,
    year: (p) => `Jahr ${p.year}`,
    months: MONTHS,
    familyTree: 'Stammbaum',
    unknown: 'unbekannt',
    cameFromOutside: 'Die Eltern kennt hier niemand.',
    mother: 'Mutter',
    father: 'Vater',
    grandmother: 'Oma',
    grandfather: 'Opa',
    siblings: 'Geschwister',
    children: 'Kinder',
  },

  follow: {
    hint: 'Klicke oder tippe auf einen Igel im Garten oder in der Liste, um ihm zu folgen.',
    tonight: (p) =>
      `Heute Nacht: ${plural(p.bugs, 'Insekt', 'Insekten')}, ${plural(p.meals, 'Mahlzeit', 'Mahlzeiten')}${p.drank ? ', hat getrunken' : ''}`,
  },

  log,

  plaque: {
    title: 'Igelfreundlicher Garten',
    text: 'Du hast alle Gefahren in deinem Garten beseitigt. Igel können sich hier nun ohne Fallen bewegen. Die Plakette hängt an deinem Haus, solange auch jeder Teich eine Rampe hat.',
    coins: (p) => `Du bekommst <b>${coins(p.coins)}</b>.`,
    ok: 'Weiter gärtnern',
  },

  report: {
    title: (p) => `Der Morgen nach Nacht ${p.night}`,
    hedgehog: 'Igel',
    bugs: 'Insekten',
    meals: 'Mahlzeiten',
    water: 'Wasser',
    weight: 'Gewicht',
    noVisitors:
      'Letzte Nacht kam kein Igel. Versuch es mit mehr Lebensraum, Futter, Wasser oder einem weiteren Zaunloch.',
    earned: (p) => `Du hast <b>${coins(p.coins)}</b> für die Pflege deiner Besucher verdient.`,
    winter: 'Der Winter naht',
    ready: (p) =>
      `Bereit für den Winterschlaf, jeder mit dem Gewicht, das zu Alter und Körperbau passt: <b>${p.names}</b>. Bonus ${coins(p.bonus)}.`,
    noneReady: 'Dieses Jahr war kein Igel schwer genug für einen sicheren Winterschlaf.',
    wintering: (p) =>
      `Zu leicht oder zu krank für den Winterschlaf, aber in der Igelstation gut versorgt und im Frühling zurück: ${p.names}.`,
    leaving: (p) => `Zu leicht für den Winter, in eine Igelstation gebracht: ${p.names}.`,
    asleep: (p) => `Bis zum Frühling im Winterschlaf in deinem Garten: ${p.names}.`,
  },

  winter: {
    enter: 'In den Winter',
    months: { december: 'Dezember', newYearsEve: 'Silvester', january: 'Januar', march: 'März' },
    notes: {
      sleep: 'Igel schlafen jetzt tief. Ihr Herz schlägt nur noch wenige Male pro Minute.',
      weak: 'Ein magerer Igel torkelt am hellen Tag umher. Er braucht Hilfe.',
      stirs: 'Kurz wach, einmal umgeschaut, weitergeschlafen. Das ist ganz normal.',
      fireworks: 'Prost Neujahr! Das Knallen kann Igel aus dem Schlaf reißen.',
      calm: 'Wieder Ruhe. So ein Schreck kostet Fett, das bis zum Frühling reichen muss.',
      newYear: 'Ein neues Jahr, und noch jemand, der die Drohne braucht.',
      thaw: 'Der Schnee schmilzt. Bald kommen die Schläfer heraus, dünn und hungrig.',
    },
    stranger: 'Ein fremder Igel',
    states: {
      stagger: 'Zu dünn und am Tag unterwegs',
      stir: 'Schaut sich kurz um',
      scared: 'Vom Knallen erschreckt',
      home: 'Auf dem Weg zurück ins Bett',
      weak: 'Kann nicht mehr. Die Drohne kommt',
      airlift: 'Auf dem Weg in die Igelstation',
    },
    asleep: (p) => `${p.names}: im Tiefschlaf. Bitte nicht stören.`,
    tiles: {
      leaves: 'Bleibt am besten bis zum Frühling liegen: Darunter schläft vielleicht jemand.',
      shrub: 'Trockenes Laub unter einem Strauch gibt ein gutes Winternest.',
      house: 'Trocken und dick mit Laub gepolstert.',
      logs: 'Hier überwintern Käfer und Asseln.',
      flowers: 'In den alten Stängeln überwintern Insekten.',
      pond: 'Kalt und still.',
    },
    spring: 'Der Frühling kommt',
    awake: (p) => `In deinem Garten aufgewacht, dünn und hungrig: ${p.names}.`,
    newYear: (p) => `Willkommen im Jahr ${p.year}!`,
  },

  hogNames: [
    'Brombeere',
    'Haselnuss',
    'Kastanie',
    'Distel',
    'Muskat',
    'Gürkchen',
    'Heidelbeere',
    'Salbei',
    'Stachel',
    'Klee',
    'Eichel',
    'Pfeffer',
    'Trüffel',
    'Weide',
    'Farn',
    'Pünktchen',
    'Sauerampfer',
    'Wacholder',
    'Moos',
    'Krümel',
    'Gerste',
    'Borste',
    'Hagebutte',
    'Karde',
    'Klette',
    'Nessel',
    'Malve',
    'Weißdorn',
    'Schlehe',
    'Glockenblume',
    'Pastinake',
    'Streusel',
    'Keks',
    'Hopfen',
    'Eberesche',
    'Zwetschge',
  ],
};
