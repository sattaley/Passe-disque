/* Passe-disque : logique pure (liens, générateur, partage). Aucun accès à la page ici. */
(function (root) {
  "use strict";

  const DUREE_INCONNUE = 210; // secondes, tant que la vraie durée n'est pas connue
  const MAX_TITRES = 200;

  /* ---------- Liens ----------
     La clé u d'un titre dit d'où il vient :
       yt:ID              vidéo YouTube
       yq:artiste-titre   titre connu de nom seulement, à chercher sur YouTube
       artiste/titre      SoundCloud (on/XXXX pour les liens courts) */

  const CLE = /^(yt:[\w-]{11}|yq:[\p{L}\p{N}-]{1,160}|[\w-]+\/[\w-]+(\/s-[\w-]+)?)$/u;
  const PAGES = new Set(["you", "discover", "search", "stream", "feed", "upload", "settings", "pages", "charts", "tags", "oembed", "messages", "notifications"]);

  // Renvoie { cle } pour un titre, { listeYT } pour une playlist YouTube, { erreur } sinon.
  function lireLien(texte) {
    const m = String(texte).match(/(?<![\w.-])(?:https?:\/\/)?(?:[a-z-]+\.)?(?:soundcloud\.com|youtube\.com|youtu\.be)\/[^\s"'<>]+/i);
    if (!m) return { erreur: "Colle un lien SoundCloud ou YouTube." };
    let u;
    try { u = new URL(/^http/i.test(m[0]) ? m[0] : "https://" + m[0]); }
    catch { return { erreur: "Ce lien est incomplet." }; }
    const hote = u.hostname.toLowerCase(), seg = u.pathname.split("/").filter(Boolean);
    if (/(^|\.)youtu\.be$|(^|\.)youtube\.com$/.test(hote)) {
      const id = hote.endsWith("youtu.be") ? seg[0] : u.searchParams.get("v") || (/^(shorts|embed|live)$/.test(seg[0]) ? seg[1] : "");
      if (/^[\w-]{11}$/.test(id || "")) return { cle: "yt:" + id };
      const l = u.searchParams.get("list");
      if (l && /^[\w-]{10,60}$/.test(l)) return { listeYT: l };
      return { erreur: "Ce lien YouTube ne mène ni à une vidéo ni à une playlist." };
    }
    if (!/(^|\.)soundcloud\.com$/.test(hote)) return { erreur: "Colle un lien SoundCloud ou YouTube." };
    if (hote === "on.soundcloud.com") return seg[0] && /^[\w-]+$/.test(seg[0]) ? { cle: "on/" + seg[0] } : { erreur: "Ce lien court est incomplet." };
    if (PAGES.has((seg[0] || "").toLowerCase())) return { erreur: "C'est une page SoundCloud, pas un titre." };
    if (seg[1] === "sets") return { erreur: "Les playlists SoundCloud ne s'importent pas encore. Ajoute les titres un par un." };
    if (seg.length < 2) return { erreur: "C'est un profil. Ouvre un titre et copie son lien." };
    const cle = seg[0] + "/" + seg[1] + (/^s-[\w-]+$/.test(seg[2] || "") ? "/" + seg[2] : "");
    return CLE.test(cle) ? { cle } : { erreur: "Ce lien ne mène pas à un titre." };
  }

  const genre = (t) => (t.u.startsWith("yt:") ? "yt" : t.u.startsWith("yq:") ? "yq" : "sc");
  const recherche = (t) => encodeURIComponent((t.a + " " + t.t).trim());
  function versUrl(t) {
    if (genre(t) === "yt") return "https://www.youtube.com/watch?v=" + t.u.slice(3);
    if (genre(t) === "yq") return "https://www.youtube.com/results?search_query=" + recherche(t);
    return t.u.startsWith("on/") ? "https://on.soundcloud.com/" + t.u.slice(3) : "https://soundcloud.com/" + t.u;
  }

  // « forss/funk-for-nerds » devient « Funk for nerds » quand on n'a pas le vrai titre.
  function titreDepuisCle(cle) {
    if (cle.startsWith("yt:")) return "Vidéo YouTube";
    if (cle.startsWith("yq:")) return cle.slice(3).replace(/-/g, " ");
    if (cle.startsWith("on/")) return "Titre SoundCloud";
    const s = cle.split("/")[1].replace(/[-_]+/g, " ").trim();
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  /* ---------- Validation : tout ce qui vient d'un lien passe par ici ---------- */

  const borne = (n, a, b, def) => (Number.isFinite(+n) ? Math.min(b, Math.max(a, Math.round(+n))) : def);

  function nettoyer(t) {
    if (!t || typeof t.u !== "string" || !CLE.test(t.u)) return null;
    const r = {
      u: t.u,
      t: String(t.t || titreDepuisCle(t.u)).slice(0, 160),
      a: String(t.a || "").slice(0, 120),
      d: borne(t.d, 0, 36000, 0),
      i: /^\d{1,20}$/.test(String(t.i || "")) ? String(t.i) : "",
    };
    if (/^https:\/\/i1\.sndcdn\.com\/[\w.-]+$/.test(String(t.p || ""))) r.p = t.p; // pochette
    if (t.v) r.v = borne(t.v, 0, 1e6, 0); // jour où YouTube a confirmé la vidéo
    return r;
  }

  const duree = (t) => t.d || DUREE_INCONNUE;
  const total = (l) => l.reduce((s, t) => s + duree(t), 0);

  /* ---------- Générateur : une IA propose des noms, YouTube les retrouve ---------- */

  const combien = (minutes) => Math.ceil(((minutes * 60) / DUREE_INCONNUE) * 1.25) + 1; // un peu de marge pour les titres introuvables

  function consigne({ envie, minutes, eviter }) {
    return `Tu composes une playlist pour quelqu'un qui connaît bien la musique.
Son envie, écrite par lui : ${JSON.stringify(String(envie).slice(0, 300))}

Propose ${combien(minutes)} titres.
Règles :
- Uniquement des morceaux qui existent vraiment, avec l'artiste et le titre exacts. Si tu as un doute sur un morceau, prends-en un autre dont tu es sûr.
- Respecte l'envie avant tout : style, langue, époque, énergie, artistes cités. Un artiste cité sert de repère : mets quelques titres de lui, puis des artistes proches.
- Si l'envie ne demande pas un seul artiste, pas plus de 2 titres par artiste, et jamais deux à la suite.
- Versions originales, pas de reprises, de lives ni de remix, sauf si l'envie le demande.
- Mélange des titres connus et quelques découvertes, dans un ordre agréable à écouter.
${eviter && eviter.length ? "- N'utilise pas ces titres, déjà proposés : " + eviter.slice(0, 80).join(" ; ") + "\n" : ""}- Donne à la playlist un nom court en français (4 mots au plus).

Réponds seulement avec ce JSON : {"nom": "...", "titres": [{"artiste": "...", "titre": "..."}]}`;
  }
  const SCHEMA = {
    type: "object", required: ["nom", "titres"],
    properties: { nom: { type: "string" }, titres: { type: "array", items: { type: "object", required: ["artiste", "titre"], properties: { artiste: { type: "string" }, titre: { type: "string" } } } } },
  };

  const plat = (s) => String(s).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const mots = (s) => plat(s).replace(/['’]/g, " ").match(/[\p{L}\p{N}]+/gu) || [];
  const cleNom = (a, t) => "yq:" + mots(a + " " + t).join("-").slice(0, 160);

  // Lit la réponse de l'IA, même entourée de texte. Renvoie { nom, titres: [titre "yq:"] }.
  function lireReponse(texte) {
    const s = String(texte), o = JSON.parse(s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1)), vus = new Set();
    const titres = (Array.isArray(o.titres) ? o.titres : []).slice(0, MAX_TITRES)
      .map((x) => x && x.titre && x.artiste && nettoyer({ u: cleNom(x.artiste, x.titre), a: x.artiste, t: x.titre }))
      .filter((t) => t && !vus.has(t.u) && vus.add(t.u));
    if (!titres.length) throw new Error("réponse vide");
    return { nom: String(o.nom || "Ma playlist").slice(0, 60), titres };
  }

  // Classe les vidéos trouvées pour un titre. Celles qui ne correspondent pas sont écartées.
  const PARASITES = ["live", "cover", "karaoke", "remix", "reaction", "nightcore", "slowed", "sped", "8d", "instrumental", "lyrics", "tutorial", "reprise", "mashup", "1h", "hour", "heure"];
  function classer(t, videos) {
    const vt = mots(t.t.replace(/[([](feat|ft|avec|with)\b[^)\]]*[)\]]/gi, "").replace(/\b(feat|ft)\.? .*$/i, "")), va = mots(t.a.split(/,|&| feat| ft/i)[0]), voulu = new Set(mots(t.t));
    const part = (l, dans) => (l.length ? l.filter((m) => dans.has(m)).length / l.length : 0);
    return videos.map((v, rang) => {
      const mt = new Set(mots(v.titre)), tout = new Set([...mt, ...mots(v.chaine)]), colle = plat(v.chaine).replace(/[^\p{L}\p{N}]/gu, "");
      const pt = part(vt, mt), pa = Math.max(part(va, tout), va.length && colle.includes(va.join("")) ? 1 : 0);
      if (pt < 0.6 || pa < 0.5) return null;
      let s = pt * 3 + pa * 2 - rang * 0.3;
      if (/ - topic$/i.test(v.chaine)) s += 1.5;                                   // audio officiel de l'artiste
      if (/offici|vevo/i.test(v.titre + v.chaine)) s += 0.7;
      for (const p of PARASITES) if (mt.has(p) && !voulu.has(p)) s -= p === "lyrics" ? 0.5 : 2.5;
      return { ...v, s };
    }).filter((v) => v && v.s > 1.5).sort((a, b) => b.s - a.s);
  }

  // « PT3M45S » donne 225.
  function dureeISO(s) {
    const m = String(s).match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
    return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0;
  }

  // « Artiste - Titre (Clip officiel) » sur une chaîne donne l'artiste et le titre.
  function lireNomVideo(titre, chaine) {
    const c = String(chaine || "").replace(/ - Topic$/i, "").replace(/VEVO$/i, "").trim();
    const net = String(titre || "").replace(/\s*[([][^)\]]*(offici|clip|video|audio|lyrics|paroles|visuali[sz]er)[^)\]]*[)\]]/gi, "").trim();
    const k = net.search(/ [-–—] /);
    return k > 0 && !/ - Topic$/i.test(chaine) ? { a: net.slice(0, k).trim(), t: net.slice(k + 3).trim() } : { a: c, t: net };
  }

  /* ---------- Partage : la playlist entière tient dans le lien ---------- */

  const b64 = (o) => { let s = ""; for (const c of o) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const deB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const passer = async (octets, flux) => new Uint8Array(await new Response(new Blob([octets]).stream().pipeThrough(flux)).arrayBuffer());

  async function emballer(objet) {
    const octets = new TextEncoder().encode(JSON.stringify(objet));
    if (typeof CompressionStream === "undefined") return "0" + b64(octets);
    return "1" + b64(await passer(octets, new CompressionStream("deflate")));
  }
  async function deballer(code) {
    if (!/^[01][\w-]+$/.test(code) || code.length > 400000) throw new Error("code invalide");
    let octets = deB64(code.slice(1));
    if (code[0] === "1") octets = await passer(octets, new DecompressionStream("deflate"));
    return JSON.parse(new TextDecoder().decode(octets));
  }

  const plier = (t) => [t.u, t.t, t.a, t.d, t.i];
  const deplier = (l) => (Array.isArray(l) ? nettoyer({ u: l[0], t: l[1], a: l[2], d: l[3], i: l[l.length > 5 ? 5 : 4] }) : null);
  const titres = (l) => {
    const vus = new Set();
    return (Array.isArray(l) ? l : []).slice(0, 5000).map(deplier).filter((t) => t && !vus.has(t.u) && vus.add(t.u));
  };

  const coderPlaylist = (p) => emballer({ v: 3, n: p.n, t: p.l.map(plier) });
  const coderSauvegarde = (e) => emballer({ v: 3, s: 1, b: e.biblio.map(plier), p: e.playlists.map((p) => ({ n: p.n, t: p.l.map(plier) })) });

  const nom = (n) => String(n || "Sans nom").slice(0, 80);
  async function decoder(code) {
    const o = await deballer(code);
    if (o && o.s) return { type: "sauvegarde", biblio: titres(o.b), playlists: (Array.isArray(o.p) ? o.p : []).slice(0, 500).map((p) => ({ n: nom(p.n), l: titres(p.t) })) };
    const l = titres(o && o.t).slice(0, MAX_TITRES);
    if (!l.length) throw new Error("playlist vide");
    return { type: "playlist", n: nom(o.n), l };
  }

  // Trouve un code dans un texte collé : lien complet (#p=...) ou code seul (PD...).
  function trouverCode(texte) {
    const m = String(texte).match(/#p=([01][\w-]+)/) || String(texte).match(/\bPD([01][\w-]{20,})/);
    return m ? m[1] : null;
  }

  // Durée dite à voix haute, ramenée au choix le plus proche. « à 2 h du matin » est un moment, pas une durée.
  function dureeDite(texte) {
    const N = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, trente: 30, quarante: 40, "quarante-cinq": 45, vingt: 20, soixante: 60 };
    const re = /(^|[^\s]+\s+)(?:(une\s+)?demi[e]?[-\s]heure|(\d+|une?|deux|trois|quatre|trente|vingt|quarante-cinq|quarante|soixante)\s*(heures?|h|minutes?|min)(?![a-zà-ÿ])\s*(\d+|et demie?)?)(\s+(?:du|de l)\s*['’]?\s*(?:matin|soir|aprem|après))?/gi;
    for (const m of String(texte).matchAll(re)) {
      if (m[6] || /^(à|a|vers|est|jusqu'à|dès)\s/i.test(m[1])) continue;
      let min = 30;
      if (m[3]) { const n = +m[3] || N[m[3].toLowerCase()]; min = /^h/i.test(m[4]) ? n * 60 + (/demi/.test(m[5]) ? 30 : +m[5] || 0) : n; }
      return min <= 40 ? 30 : min < 90 ? 60 : 120;
    }
    return 0;
  }

  const api = { dureeDite, DUREE_INCONNUE, SCHEMA, genre, recherche, lireLien, versUrl, titreDepuisCle, nettoyer, duree, total, combien, consigne, lireReponse, classer, dureeISO, lireNomVideo, mots, coderPlaylist, coderSauvegarde, decoder, trouverCode };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PD = api;
})(typeof self !== "undefined" ? self : this);
