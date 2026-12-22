/**
 * The line's words in each language it speaks. The line follows the language the store page
 * declares, and falls back to English. Every language says the same facts, no more and no less.
 */
import type { ItemKind } from "./stores.ts";

/** The line's words in one language. */
export interface LineWords {
  readonly license: string;
  readonly canTake: (owner: string) => string;
  readonly why: string;
  readonly rentals: (count: number) => string;
  readonly lookOn: (shop: string) => string;
  /** For a console's game: the copy is for a computer. */
  readonly lookForPcOn: (shop: string) => string;
  /** What Buy means here, by kind of item. */
  readonly meaning: Readonly<Record<ItemKind, (owner: string) => string>>;
  /** A real case of each kind leaving people's libraries, with its year. */
  readonly whatHappened: Readonly<Record<ItemKind, string>>;
  readonly drmFree: string;
  readonly mayDownload: (owner: string) => string;
  readonly drmFreeMeaning: string;
}

/** Build the four meanings from one sentence and what each kind lets you do. */
function meanings(
  sentence: (right: string, owner: string) => string,
  rights: Readonly<Record<ItemKind, string>>,
): LineWords["meaning"] {
  return {
    game: (owner) => sentence(rights.game, owner),
    film: (owner) => sentence(rights.film, owner),
    ebook: (owner) => sentence(rights.ebook, owner),
    audiobook: (owner) => sentence(rights.audiobook, owner),
  };
}

const ENGLISH: LineWords = {
  license: "License, not a copy.",
  canTake: (owner) => `${owner} can take this from your library.`,
  why: "Why?",
  rentals: (count) => `Buying costs about ${count} rentals.`,
  lookOn: (shop) => `Look for a DRM-free copy on ${shop}`,
  lookForPcOn: (shop) => `Look for a DRM-free PC copy on ${shop}`,
  meaning: meanings(
    (right, owner) =>
      `Buy here means a license to ${right} in ${owner}'s apps, for as long as ${owner} keeps the rights.`,
    { game: "play it", film: "watch it", ebook: "read it", audiobook: "listen to it" },
  ),
  whatHappened: {
    game: "Ubisoft took The Crew out of owners' libraries in 2024, after shutting its servers.",
    film: "In September 2026, 551 films and series left PlayStation libraries in parts of Europe when a studio deal ended, bought ones included.",
    ebook:
      "In 2025 Amazon stopped letting people save their Kindle books to a computer. Only books sold without DRM can be saved now.",
    audiobook:
      "Most stores' audiobooks play only in their own app, so you can't keep a copy outside it.",
  },
  drmFree: "Sold without DRM.",
  mayDownload: (owner) =>
    `The publisher asked for it. ${owner} may let you download a copy to keep.`,
  drmFreeMeaning:
    "DRM locks a book to one store's apps. Without it, a copy you download is yours to read anywhere, even if the store changes its terms.",
};

const GERMAN: LineWords = {
  license: "Eine Lizenz, keine eigene Kopie.",
  canTake: (owner) => `${owner} kann den Titel wieder aus der Bibliothek entfernen.`,
  why: "Warum?",
  rentals: (count) => `Kaufen kostet etwa so viel wie ${count}-mal Leihen.`,
  lookOn: (shop) => `Auf ${shop} nach einer Kopie ohne DRM suchen`,
  lookForPcOn: (shop) => `Auf ${shop} nach einer PC-Version ohne DRM suchen`,
  meaning: meanings(
    (right, owner) =>
      `Kaufen heißt hier: eine Lizenz, den Titel in den Apps von ${owner} zu ${right}, solange ${owner} die Rechte hat.`,
    { game: "spielen", film: "sehen", ebook: "lesen", audiobook: "hören" },
  ),
  whatHappened: {
    game: "Ubisoft hat The Crew 2024 aus den Bibliotheken der Käufer entfernt, nachdem die Server abgeschaltet waren.",
    film: "Im September 2026 verschwanden in Teilen Europas 551 Filme und Serien aus PlayStation-Bibliotheken, auch gekaufte, weil ein Vertrag mit einem Studio endete.",
    ebook:
      "Seit 2025 lassen sich Kindle-Bücher bei Amazon nicht mehr auf einem Computer speichern. Das geht nur noch mit Büchern, die ohne DRM verkauft werden.",
    audiobook:
      "Hörbücher der meisten Shops laufen nur in deren eigener App. Eine Kopie außerhalb davon ist nicht möglich.",
  },
  drmFree: "Ohne DRM verkauft.",
  mayDownload: (owner) =>
    `So wollte es der Verlag. Bei ${owner} lässt sich eventuell eine eigene Kopie herunterladen.`,
  drmFreeMeaning:
    "DRM bindet ein Buch an die Apps eines Shops. Ohne DRM lässt sich eine heruntergeladene Kopie überall lesen, auch wenn der Shop seine Bedingungen ändert.",
};

const SPANISH: LineWords = {
  license: "Una licencia, no una copia.",
  canTake: (owner) => `${owner} puede quitar este título de tu biblioteca.`,
  why: "¿Por qué?",
  rentals: (count) => `Comprar cuesta como unos ${count} alquileres.`,
  lookOn: (shop) => `Buscar una copia sin DRM en ${shop}`,
  lookForPcOn: (shop) => `Buscar una copia para PC sin DRM en ${shop}`,
  meaning: meanings(
    (right, owner) =>
      `Aquí, comprar es obtener una licencia para ${right} en las aplicaciones de ${owner}, mientras ${owner} conserve los derechos.`,
    {
      game: "jugar",
      film: "ver el título",
      ebook: "leer el libro",
      audiobook: "escuchar el libro",
    },
  ),
  whatHappened: {
    game: "Ubisoft retiró The Crew de las bibliotecas de sus compradores en 2024, tras cerrar sus servidores.",
    film: "En septiembre de 2026, 551 películas y series desaparecieron de las bibliotecas de PlayStation en partes de Europa al terminar un acuerdo con un estudio, incluidas las compradas.",
    ebook:
      "En 2025, Amazon dejó de permitir guardar los libros de Kindle en una computadora. Ahora solo se pueden guardar los que se venden sin DRM.",
    audiobook:
      "Los audiolibros de la mayoría de las tiendas solo funcionan en su propia aplicación, así que no puedes guardar una copia fuera de ella.",
  },
  drmFree: "Se vende sin DRM.",
  mayDownload: (owner) =>
    `Así lo pidió la editorial. Puede que ${owner} te deje descargar una copia para guardarla.`,
  drmFreeMeaning:
    "El DRM ata un libro a las aplicaciones de una tienda. Sin él, puedes leer donde quieras la copia que descargues, aunque la tienda cambie sus condiciones.",
};

const FRENCH: LineWords = {
  license: "Une licence, pas une copie.",
  canTake: (owner) => `${owner} peut retirer ce titre de votre bibliothèque.`,
  why: "Pourquoi ?",
  rentals: (count) => `L'achat coûte environ ${count} locations.`,
  lookOn: (shop) => `Chercher une copie sans DRM sur ${shop}`,
  lookForPcOn: (shop) => `Chercher une copie PC sans DRM sur ${shop}`,
  meaning: meanings(
    (right, owner) =>
      `Ici, acheter donne une licence pour ${right} dans les applications de ${owner}, tant que ${owner} en garde les droits.`,
    {
      game: "jouer",
      film: "regarder ce titre",
      ebook: "lire ce livre",
      audiobook: "écouter ce livre",
    },
  ),
  whatHappened: {
    game: "Ubisoft a retiré The Crew des bibliothèques de ses acheteurs en 2024, après avoir fermé ses serveurs.",
    film: "En septembre 2026, 551 films et séries ont disparu des bibliothèques PlayStation dans une partie de l'Europe à la fin d'un accord avec un studio, y compris ceux qui avaient été achetés.",
    ebook:
      "En 2025, Amazon a cessé de permettre l'enregistrement des livres Kindle sur un ordinateur. Seuls les livres vendus sans DRM peuvent encore l'être.",
    audiobook:
      "Les livres audio de la plupart des boutiques ne s'écoutent que dans leur propre application : impossible d'en garder une copie ailleurs.",
  },
  drmFree: "Vendu sans DRM.",
  mayDownload: (owner) =>
    `L'éditeur l'a demandé. ${owner} peut vous laisser télécharger une copie à conserver.`,
  drmFreeMeaning:
    "Les DRM lient un livre aux applications d'une boutique. Sans eux, la copie que vous téléchargez se lit partout, même si la boutique change ses conditions.",
};

const ITALIAN: LineWords = {
  license: "Una licenza, non una copia.",
  canTake: (owner) => `${owner} può togliere questo titolo dalla tua libreria.`,
  why: "Perché?",
  rentals: (count) => `Acquistare costa circa come ${count} noleggi.`,
  lookOn: (shop) => `Cerca una copia senza DRM su ${shop}`,
  lookForPcOn: (shop) => `Cerca una copia per PC senza DRM su ${shop}`,
  meaning: meanings(
    (right, owner) =>
      `Qui acquistare significa avere una licenza per ${right} nelle app di ${owner}, finché ${owner} ne conserva i diritti.`,
    {
      game: "giocare",
      film: "guardare il titolo",
      ebook: "leggere il libro",
      audiobook: "ascoltare il libro",
    },
  ),
  whatHappened: {
    game: "Nel 2024 Ubisoft ha tolto The Crew dalle librerie di chi lo aveva acquistato, dopo aver chiuso i server.",
    film: "A settembre 2026, 551 film e serie sono spariti dalle librerie PlayStation in alcune parti d'Europa alla fine di un accordo con uno studio, compresi quelli acquistati.",
    ebook:
      "Dal 2025 Amazon non permette più di salvare i libri Kindle su un computer. Ora si possono salvare solo i libri venduti senza DRM.",
    audiobook:
      "Gli audiolibri della maggior parte dei negozi funzionano solo nella loro app, quindi non puoi conservarne una copia altrove.",
  },
  drmFree: "Venduto senza DRM.",
  mayDownload: (owner) =>
    `Lo ha chiesto l'editore. ${owner} potrebbe permetterti di scaricare una copia da conservare.`,
  drmFreeMeaning:
    "Il DRM lega un libro alle app di un negozio. Senza DRM, la copia che scarichi si legge ovunque, anche se il negozio cambia le condizioni.",
};

const PORTUGUESE: LineWords = {
  license: "Uma licença, não uma cópia.",
  canTake: (owner) => `${owner} pode remover este título da sua biblioteca.`,
  why: "Por quê?",
  rentals: (count) => `Comprar custa cerca de ${count} aluguéis.`,
  lookOn: (shop) => `Procurar uma cópia sem DRM em ${shop}`,
  lookForPcOn: (shop) => `Procurar uma cópia para PC sem DRM em ${shop}`,
  meaning: meanings(
    (right, owner) =>
      `Aqui, comprar é obter uma licença para ${right} nos aplicativos de ${owner}, enquanto ${owner} mantiver os direitos.`,
    { game: "jogar", film: "assistir ao título", ebook: "ler o livro", audiobook: "ouvir o livro" },
  ),
  whatHappened: {
    game: "Em 2024, a Ubisoft removeu The Crew das bibliotecas de quem tinha comprado o jogo, depois de desligar os servidores.",
    film: "Em setembro de 2026, 551 filmes e séries saíram das bibliotecas do PlayStation em partes da Europa com o fim de um acordo com um estúdio, inclusive os comprados.",
    ebook:
      "Em 2025, a Amazon deixou de permitir salvar os livros do Kindle em um computador. Agora só é possível salvar os vendidos sem DRM.",
    audiobook:
      "Os audiolivros da maioria das lojas só tocam no aplicativo da própria loja, então não dá para guardar uma cópia fora dele.",
  },
  drmFree: "Vendido sem DRM.",
  mayDownload: (owner) =>
    `A editora pediu assim. ${owner} pode permitir que você baixe uma cópia para guardar.`,
  drmFreeMeaning:
    "O DRM prende um livro aos aplicativos de uma loja. Sem ele, a cópia que você baixar pode ser lida em qualquer lugar, mesmo que a loja mude as condições.",
};

const JAPANESE: LineWords = {
  license: "コピーではなく、ライセンスです。",
  canTake: (owner) => `${owner}はこの商品をライブラリから削除できます。`,
  why: "なぜ？",
  rentals: (count) => `購入価格はレンタル約${count}回分です。`,
  lookOn: (shop) => `DRMフリー版を${shop}で探す`,
  lookForPcOn: (shop) => `DRMフリーのPC版を${shop}で探す`,
  meaning: meanings(
    (right, owner) =>
      `ここでの「購入」は、${owner}が権利を持つ間、${owner}のアプリで${right}ライセンスを得ることです。`,
    { game: "プレイする", film: "視聴する", ebook: "読む", audiobook: "聴く" },
  ),
  whatHappened: {
    game: "2024年、Ubisoftは「The Crew」のサーバーを終了した後、購入者のライブラリからゲームを削除しました。",
    film: "2026年9月、スタジオとの契約終了により、ヨーロッパの一部で映画やシリーズ551本がPlayStationのライブラリから消えました。購入済みの作品も含まれます。",
    ebook:
      "2025年、AmazonはKindle本をパソコンに保存する機能を終了しました。現在保存できるのは、DRMなしで販売されている本だけです。",
    audiobook:
      "ほとんどのストアのオーディオブックは専用アプリでしか再生できず、アプリの外にコピーを残せません。",
  },
  drmFree: "DRMなしで販売されています。",
  mayDownload: (owner) =>
    `出版社の希望によるものです。${owner}から、手元に残せるコピーをダウンロードできる場合があります。`,
  drmFreeMeaning:
    "DRMは、本を特定のストアのアプリに縛るものです。DRMがなければ、ダウンロードしたコピーは、ストアが規約を変えてもどこでも読めます。",
};

/** The languages the line speaks, by the code a page declares. */
const WORDS = {
  en: ENGLISH,
  de: GERMAN,
  es: SPANISH,
  fr: FRENCH,
  it: ITALIAN,
  ja: JAPANESE,
  pt: PORTUGUESE,
} as const satisfies Record<string, LineWords>;

/** A language the line speaks. */
export type LineLanguage = keyof typeof WORDS;

/** Every language the line speaks. */
export const LINE_LANGUAGES = Object.keys(WORDS) as readonly LineLanguage[];

/**
 * The language to write the line in on a page.
 *
 * @param declared - What the page's `lang` attribute says, such as "de-DE".
 * @returns That language when the line speaks it, or English.
 */
export function lineLanguageFor(declared: string): LineLanguage {
  const code = declared.trim().toLowerCase().split(/[-_]/, 1)[0];
  return LINE_LANGUAGES.find((language) => language === code) ?? "en";
}

/**
 * The line's words in a language.
 *
 * @param language - A language the line speaks.
 * @returns Its words.
 */
export function wordsIn(language: LineLanguage): LineWords {
  return WORDS[language];
}
