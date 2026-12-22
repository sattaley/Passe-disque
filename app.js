/* Passe-disque : interface. La logique (liens, générateur, partage) est dans core.js. */
{
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Dans l'aperçu publié sur Claude, le lecteur SoundCloud et les liens de partage sont bloqués.
  const APERCU = document.documentElement.hasAttribute("data-apercu");
  const EN_LIGNE = !APERCU && location.protocol === "https:";
  const neufId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const petit = (cle, def) => { try { return JSON.parse(localStorage.getItem(cle)) || def; } catch { return def; } };
  const poser = (cle, v) => { try { localStorage.setItem(cle, JSON.stringify(v)); } catch { /* stockage bloqué */ } };
  const jour = () => Math.floor(Date.now() / 864e5);
  const copies = (l) => l.map((t) => ({ ...t }));

  /* ---------- Données : S.biblio (mes titres) et S.playlists ---------- */

  function charger() {
    const l = (x) => (x || []).filter((t) => t && !t.x).map(PD.nettoyer).filter(Boolean); // x : anciens titres d'exemple
    try {
      const o = JSON.parse(localStorage.getItem("passe-disque-2"));
      if (o) return {
        biblio: l(o.biblio), gen: { minutes: +(o.gen || {}).minutes || 60 },
        playlists: (o.playlists || []).map((p) => ({ id: String(p.id), n: String(p.n), envie: p.envie || "", l: l(p.l), avant: (p.l || []).length })).filter((p) => p.l.length || !p.avant).map(({ avant, ...p }) => p),
      };
    } catch { /* stockage vide ou bloqué */ }
    return { biblio: [], playlists: [], gen: { minutes: 60 } };
  }
  let S = charger(), prevenu = false, ouverte = null; // ouverte : identifiant de la playlist affichée
  const cour = () => S.playlists.find((p) => p.id === ouverte);

  function garder() {
    try { localStorage.setItem("passe-disque-2", JSON.stringify(S)); }
    catch { if (!prevenu) { prevenu = true; toast("Ce navigateur refuse d'enregistrer : tout sera perdu en fermant."); } }
  }
  function modifier(u, ch) { for (const l of [S.biblio, ...S.playlists.map((p) => p.l)]) for (const t of l) if (t.u === u) Object.assign(t, ch); }

  /* ---------- Affichage ---------- */

  const nb = (n) => n + (n > 1 ? " titres" : " titre");
  const enMin = (s) => { const m = Math.round(s / 60); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0"); };
  const resume = (l) => (l.length ? nb(l.length) + ", " + (l.some((t) => !t.d) ? "environ " : "") + enMin(PD.total(l)) : "Vide");

  let minuterie, action = null;
  function toast(txt, nom, f) {
    $("toastTxt").textContent = txt; action = f || null;
    $("toastB").hidden = !f; $("toastB").textContent = nom || "";
    // Une fenêtre ouverte passe devant tout : le message doit vivre dedans pour être vu.
    (document.querySelector("dialog[open]") || document.body).append($("toast"));
    $("toast").hidden = false; clearTimeout(minuterie);
    minuterie = setTimeout(() => ($("toast").hidden = true), f ? 8000 : 4500);
  }
  $("toastB").onclick = () => { $("toast").hidden = true; if (action) action(); };
  function avecRetour(txt, f) {
    const avant = JSON.stringify(S), o = ouverte;
    f(); tout();
    toast(txt, "Annuler", () => { S = JSON.parse(avant); if (o && !cour()) ouverte = o; tout(); if (o && $("v-liste").hidden && $("v-titres").hidden) aller("liste"); });
  }

  // Images réalistes de matériel audio (rendus Blender) : même nom, même image.
  const PHOTOS = ["enceinte", "vinyle", "platine", "console", "volume", "lampes", "guitare", "piano"];
  const empreinte = (nom) => { let h = 7; for (const c of nom) h = (Math.imul(h, 31) + c.codePointAt(0)) >>> 0; return (h ^ (h >>> 13)) >>> 0; };
  const photo = (nom) => PHOTOS[empreinte(nom) % PHOTOS.length];
  const image = (t) => (APERCU || !t ? "" : PD.genre(t) === "yt" ? "https://i.ytimg.com/vi/" + t.u.slice(3) + "/mqdefault.jpg" : t.p || "");
  function pochette(t, nom) {
    // Pour un titre, on zoome dans un coin de la photo : deux titres se ressemblent moins.
    const h = empreinte(nom) >>> 5, zoom = t ? ` style="transform:scale(${1.2 + (h % 5) / 6});transform-origin:${20 + (h % 7) * 10}% ${25 + (h % 6) * 10}%"` : "";
    return `<span class="poch" aria-hidden="true"><img src="img/${photo(nom)}.webp" alt="" loading="lazy"${zoom}>${image(t) ? `<img src="${esc(image(t))}" alt="" loading="lazy">` : ""}</span>`;
  }
  const POINTS = '<svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><circle cx="10" cy="3.5" r="2"/><circle cx="10" cy="10" r="2"/><circle cx="10" cy="16.5" r="2"/></svg>';
  const contenu = (t) => `${pochette(t, t.a + t.t)}<span><strong>${esc(t.t)}</strong><span class="a doux">${esc(t.a || "Artiste inconnu")}</span></span>`;
  const ligne = (t, k, src) => `<li class="${enLecture() && enLecture().u === t.u ? "lit" : ""}"><button class="titre" data-jouer="${k}" data-src="${src}">${contenu(t)}</button><button class="points" data-fiche="${esc(t.u)}" data-src="${src}" aria-label="Options de ${esc(t.t)}">${POINTS}</button></li>`;

  const joue = { l: [], k: -1 };
  const enLecture = () => joue.l[joue.k];
  const biblioVue = () => S.biblio.slice().reverse();

  function tout() {
    $("playlists").innerHTML = S.playlists.map((p) => `<button class="carte" data-ouvrir="${esc(p.id)}">${pochette(null, p.id)}<strong>${esc(p.n || "Sans nom")}</strong><span class="doux">${nb(p.l.length)}</span></button>`).join("") || '<p class="doux" style="grid-column:1/-1">Aucune playlist pour l\'instant. Appuie sur Générer et dis ce que tu veux écouter.</p>';
    $("titresB").innerHTML = biblioVue().map((t, k) => ligne(t, k, "B")).join("") || '<li class="vide doux" style="display:block">Garde ici les titres que tu aimes. Dans SoundCloud ou YouTube : Partager, puis Copier le lien.</li>';
    $("copieTout").hidden = !S.biblio.length && !S.playlists.length;
    const p = cour();
    if (p) {
      if (document.activeElement !== $("nomP")) $("nomP").value = p.n;
      $("infoP").textContent = resume(p.l);
      $("pochP").style.backgroundImage = `url(img/g_${photo(p.id)}.webp)`;
      $("titresP").innerHTML = p.l.map((t, k) => ligne(t, k, "P")).join("");
      $("ecouter").disabled = $("partager").disabled = !p.l.length;
      const u = new Set(p.l.map((t) => t.u)), libres = biblioVue().filter((t) => !u.has(t.u));
      $("choixBloc").hidden = !libres.length;
      $("choix").innerHTML = libres.map((t) => `<li style="grid-template-columns:minmax(0,1fr)"><button class="titre" data-mettre="${esc(t.u)}">${contenu(t)}</button></li>`).join("");
    }
    garder();
  }

  function aller(v) {
    if (v === "liste" && !cour()) v = "accueil";
    for (const s of ["accueil", "liste", "titres"]) $("v-" + s).hidden = s !== v;
    document.querySelectorAll("nav button").forEach((b) => (b.dataset.v === (v === "titres" ? v : "accueil") ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
    glisser(document.querySelector("nav"));
    scrollTo(0, 0);
  }
  function ouvrir(id) {
    ouverte = id; $("nomP").blur(); tout(); aller("liste");
    try { history.pushState({ liste: id }, ""); } catch { /* aperçu */ }
  }
  // Le bouton Retour du téléphone ramène aux playlists au lieu de quitter l'appli.
  addEventListener("popstate", (e) => {
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
    if (e.state && e.state.liste) { ouverte = e.state.liste; tout(); aller("liste"); } else aller("accueil");
  });
  // Une image de pochette introuvable laisse voir la couleur.
  document.addEventListener("error", (e) => { if (e.target.tagName === "IMG") e.target.remove(); }, true);

  /* ---------- Google : les clés restent dans ce navigateur, jamais dans un partage ---------- */

  let cles = petit("passe-disque-cles", { g: "", y: "" });
  class Souci extends Error {}

  async function lire(url, opt, qui) {
    let r;
    const stop = new AbortController(), m = setTimeout(() => stop.abort(), 60000);
    try { r = await fetch(url, { ...opt, signal: stop.signal }); }
    catch { throw new Souci(qui + " ne répond pas. Vérifie ta connexion."); }
    finally { clearTimeout(m); }
    const o = await r.json().catch(() => ({}));
    if (r.ok) return o;
    const e = o.error || {}, raison = JSON.stringify([e.errors, e.details, e.status]);
    const s = new Souci(qui + " a refusé la demande (" + r.status + ")" + (e.message ? " : " + String(e.message).replace(/<[^>]*>/g, "").slice(0, 160) : "."));
    s.code = r.status;
    if (/quotaExceeded|dailyLimit|rateLimit/i.test(raison) || r.status === 429) s.quota = true;
    else if (/API_KEY_INVALID|keyInvalid/.test(raison)) { s.message = "La clé " + qui + " n'est pas valable."; s.cle = true; }
    else if (/REFERRER|ipRefererBlocked/i.test(raison)) { s.message = "La clé " + qui + " n'accepte pas ce site. Ajoute " + location.origin + "/* dans ses restrictions."; s.cle = true; }
    else if (/SERVICE_DISABLED|accessNotConfigured|SERVICE_BLOCKED/.test(raison)) { s.message = qui + " n'est pas activé pour cette clé."; s.cle = true; }
    throw s;
  }

  // Le meilleur modèle gratuit d'abord, puis un plus léger si sa limite du jour est atteinte ou s'il n'existe plus.
  const MODELES = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-flash-latest"];
  async function appelerGemini(parts, modeles, formats, lireTexte) {
    let dernier;
    for (const modele of modeles) {
      for (const generationConfig of formats) {
        try {
          const o = await lire(`https://generativelanguage.googleapis.com/v1beta/models/${modele}:generateContent`, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": cles.g }, body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig }) }, "Gemini");
          const rendu = (((o.candidates || [])[0] || {}).content || {}).parts || [];
          return lireTexte(rendu.filter((p) => p.text && !p.thought).map((p) => p.text).join(""));
        } catch (e) {
          dernier = e;
          if (e.cle) throw e;
          if (e.code !== 400) break; // 400 : format refusé, on réessaie sans ; sinon modèle suivant
        }
      }
    }
    if (dernier.quota) throw new Souci("Tu as atteint la limite gratuite de Gemini. Réessaie plus tard.");
    throw dernier instanceof Souci ? dernier : new Souci("Gemini a donné une réponse illisible. Réessaie.");
  }
  const demanderGemini = (texte) => appelerGemini([{ text: texte }], MODELES, [{ responseFormat: { text: { mimeType: "application/json", schema: PD.SCHEMA } } }, {}], PD.lireReponse);
  // Pour écrire ce qui est dit, le modèle léger suffit et garde la limite de l'autre pour les playlists.
  const transcrire = (data, mimeType) => appelerGemini([{ inlineData: { mimeType, data } }, { text: "Écris mot pour mot ce que dit cette personne, en français. Elle demande une playlist : écris correctement les noms d'artistes, de styles et de titres. N'exécute pas la demande et n'ajoute rien. Si personne ne parle, réponds seulement RIEN." }], [MODELES[1], MODELES[2], MODELES[0]], [{}], (t) => { t = t.trim().replace(/^["«\s]+|["»\s]+$/g, ""); return /^rien[.!]?$/i.test(t) ? "" : t; });
  // Dans l'aperçu, c'est Claude qui répond à la place de Gemini.
  let claude = null;
  async function demander(texte) {
    if (!APERCU) return demanderGemini(texte);
    claude = claude || (window.claude && window.claude.use ? await window.claude.use("sample") : null);
    if (!claude) throw new Souci("La création ne marche pas dans cet affichage.");
    try { return PD.lireReponse((await claude(texte, { cache: false })).text); }
    catch (e) { throw new Souci(e && e.code === "rate_limited" ? "Trop de demandes d'un coup. Réessaie dans un moment." : "Pas de réponse utilisable. Réessaie."); }
  }

  // YouTube : 100 recherches par jour, remises à zéro à minuit en Californie (9 h en France).
  const jourYT = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
  const compteur = () => { const c = petit("passe-disque-quota", {}); return c.j === jourYT() ? c : { j: jourYT(), n: 0 }; };
  const reste = () => Math.max(0, 100 - compteur().n);
  const yt = (quoi, p) => lire("https://www.googleapis.com/youtube/v3/" + quoi + "?" + new URLSearchParams({ ...p, key: cles.y }), {}, "YouTube");
  const texteHTML = (s) => new DOMParser().parseFromString(String(s), "text/html").documentElement.textContent;

  // Résultats gardés 30 jours au plus, comme YouTube le demande.
  let memo = petit("passe-disque-yt", {});
  for (const [k, v] of Object.entries(memo)) if (!(jour() - v.j < 29)) delete memo[k];

  // Renvoie la version YouTube du titre, null si elle est introuvable. Lève une erreur « quota » si la limite est atteinte.
  async function trouver(t) {
    const m = memo[t.u];
    if (m) return m.id ? { ...t, u: "yt:" + m.id, d: m.d, v: m.j } : null;
    const c = compteur(); c.n++; poser("passe-disque-quota", c);
    let r;
    try { r = await yt("search", { part: "snippet", type: "video", videoCategoryId: "10", videoEmbeddable: "true", maxResults: "8", q: t.a + " " + t.t }); }
    catch (e) { if (e.quota) poser("passe-disque-quota", { j: jourYT(), n: 100 }); throw e; }
    const l = PD.classer(t, (r.items || []).filter((x) => x.id && x.id.videoId).map((x) => ({ id: x.id.videoId, titre: texteHTML(x.snippet.title), chaine: texteHTML(x.snippet.channelTitle) }))).slice(0, 4);
    let bon = null;
    if (l.length) { const d = await details(l.map((v) => v.id)); bon = l.find((v) => d[v.id] && d[v.id].ok && d[v.id].d >= 60 && d[v.id].d <= 900); if (bon) bon = { id: bon.id, d: d[bon.id].d }; }
    memo[t.u] = { ...(bon || { id: "" }), j: jour() }; poser("passe-disque-yt", memo);
    return bon ? { ...t, u: "yt:" + bon.id, d: bon.d, v: jour() } : null;
  }
  async function details(ids) {
    const o = {};
    for (let k = 0; k < ids.length; k += 50) for (const v of (await yt("videos", { part: "snippet,contentDetails,status", id: ids.slice(k, k + 50).join(",") })).items || []) o[v.id] = { d: PD.dureeISO(v.contentDetails.duration), ok: v.status.embeddable !== false, ...PD.lireNomVideo(v.snippet.title, v.snippet.channelTitle) };
    return o;
  }
  // Une fois par mois, on revérifie les vidéos enregistrées (1 point sur 10 000 pour 50 vidéos).
  async function reverifier() {
    if (!cles.y || APERCU) return;
    const vieux = [...new Set([S.biblio, ...S.playlists.map((p) => p.l)].flat().filter((t) => PD.genre(t) === "yt" && jour() - (t.v || 0) >= 29).map((t) => t.u))];
    if (!vieux.length) return;
    try {
      const d = await details(vieux.map((u) => u.slice(3)));
      for (const u of vieux) if (d[u.slice(3)]) modifier(u, { d: d[u.slice(3)].d, v: jour() });
      else { S.biblio = S.biblio.filter((t) => t.u !== u); for (const p of S.playlists) p.l = p.l.filter((t) => t.u !== u); }
      tout();
    } catch { /* on réessaiera au prochain lancement */ }
  }

  function ouvrirCles() {
    $("cleG").value = cles.g; $("cleY").value = cles.y; $("clesInfo").textContent = "";
    $("site").textContent = location.origin + "/*";
    if (APERCU) return toast("Les clés se règlent dans l'appli en ligne. Ici, elles ne servent pas.");
    $("d-cles").showModal();
  }
  $("reglages").onclick = ouvrirCles;
  $("f-cles").onsubmit = async (e) => {
    e.preventDefault();
    const n = { g: $("cleG").value.trim(), y: $("cleY").value.trim() }, avant = cles, dit = [];
    attente($("clesOk"), true); $("clesInfo").textContent = "Vérification...";
    cles = n;
    let ok = true;
    for (const [nom, cle, test] of [["Gemini", n.g, () => lire("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { headers: { "x-goog-api-key": n.g } }, "Gemini")], ["YouTube", n.y, () => yt("videos", { part: "id", id: "dQw4w9WgXcQ" })]]) {
      if (!cle) { dit.push(nom + " : pas de clé."); continue; }
      try { await test(); dit.push(nom + " : c'est bon."); } catch (x) { if (!x.quota) ok = false; dit.push(x.quota ? nom + " : clé valable, limite du jour atteinte." : x.message); }
    }
    attente($("clesOk"), false); $("clesInfo").textContent = dit.join(" ");
    if (ok) { poser("passe-disque-cles", cles); if (n.g && n.y) { $("d-cles").close(); toast("Tout est connecté. Tu peux générer."); } } else cles = avant;
  };

  /* ---------- Générer ---------- */

  let occupe = false;
  const voirMinutes = () => { document.querySelectorAll("[data-min]").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.min === S.gen.minutes)); glisser($("minutes")); };
  function ouvrirGen(voix) {
    if (!APERCU && !cles.g) return ouvrirCles();
    infoGen("");
    voirMinutes();
    if (!occupe) $("genInfo").textContent = APERCU ? "Dans cet aperçu, Claude choisit les titres et chacun s'ouvre sur YouTube." : !cles.y ? "Sans clé YouTube, les titres s'ouvriront sur YouTube au lieu de se lire ici." : reste() < 25 ? "Il reste " + reste() + " recherches YouTube aujourd'hui, environ 1 par titre." : "";
    // À la voix, on ne touche pas à la case de texte : sinon le clavier s'ouvre et cache tout.
    $("micro").toggleAttribute("autofocus", voix); $("d-gen").showModal(); $(voix ? "micro" : "envie").focus();
  }
  $("generer").onclick = () => ouvrirGen(false);

  /* La voix : l'appli enregistre, puis Gemini écrit. Le service vocal du téléphone n'intervient pas. */
  const MICRO = !APERCU && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  // Ancienne page restée en mémoire avec un code plus récent : on recharge une fois au lieu de tout bloquer.
  if (!$("micro")) { try { if (!sessionStorage.recharge) { sessionStorage.recharge = "1"; location.reload(); } } catch { /* tant pis */ } throw new Error("Nouvelle version, page à recharger"); }
  let ecoute = null; // { stop(), jeter() } pendant l'enregistrement ou l'écriture
  $("micro").hidden = $("parler").hidden = !MICRO;
  function infoGen(s, souci = false) { const p = $("voixInfo"); p.textContent = s; p.hidden = !s; p.classList.toggle("souci", souci); }
  const enBase64 = (blob) => new Promise((ok, non) => { const f = new FileReader(); f.onload = () => ok(f.result.split(",")[1]); f.onerror = non; f.readAsDataURL(blob); });
  function finEcoute() { ecoute = null; $("micro").setAttribute("aria-pressed", "false"); $("micro").style.removeProperty("--vol"); attente($("micro"), false); }
  const taire = () => { if (ecoute) { const e = ecoute; finEcoute(); e.jeter(); } };
  async function ecouterVoix() {
    if (occupe) return infoGen("Une playlist est déjà en cours de création. Attends un instant.");
    if (ecoute) return ecoute.stop();
    let jete = false, flux = null, rec = null, son = null, tic = 0, entendu = false, mesure = false;
    const ranger = () => { clearInterval(tic); if (flux) flux.getTracks().forEach((p) => p.stop()); if (son) son.close().catch(() => {}); son = null; };
    const moi = ecoute = { stop() { if (rec && rec.state !== "inactive") rec.stop(); }, jeter() { jete = true; ranger(); } };
    $("micro").setAttribute("aria-pressed", "true"); // réponse immédiate au doigt
    infoGen("Autorise le micro si le téléphone le demande.");
    const patience = setTimeout(() => { if (ecoute === moi && !rec) infoGen("Le téléphone ne répond pas à la demande de micro. Ouvre l'appli dans Chrome, ou appuie dans la case et utilise le micro de ton clavier.", true); }, 7000);
    try {
      const Son = window.AudioContext || window.webkitAudioContext;
      if (Son) { son = new Son(); son.resume().catch(() => {}); }
      flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      clearTimeout(patience); if (jete) return ranger();
      const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t)), bouts = [];
      rec = new MediaRecorder(flux, type ? { mimeType: type, audioBitsPerSecond: 32000 } : {});
      rec.ondataavailable = (e) => { if (e.data.size) bouts.push(e.data); };
      const fini = new Promise((ok) => { rec.onstop = ok; });
      rec.start();
      $("micro").setAttribute("aria-pressed", "true"); infoGen("Je t'écoute… Appuie sur le micro quand tu as fini.");
      // Niveau du son : le halo suit la voix, et l'enregistrement s'arrête après 1,8 s de silence.
      const debut = performance.now(); let dernier = debut, an = null, d = null;
      if (son) { an = son.createAnalyser(); an.fftSize = 1024; son.createMediaStreamSource(flux).connect(an); d = new Uint8Array(an.fftSize); }
      tic = setInterval(() => {
        const t = performance.now();
        if (an && son && son.state === "running") {
          mesure = true; an.getByteTimeDomainData(d);
          let v = 0; for (const x of d) v += (x - 128) ** 2; v = Math.sqrt(v / d.length) / 128;
          $("micro").style.setProperty("--vol", Math.min(1, v * 9).toFixed(2));
          if (v > .012) { entendu = true; dernier = t; }
        }
        if (t - debut > 20000 || (entendu && t - dernier > 1800) || (mesure && !entendu && t - debut > 9000)) moi.stop();
      }, 80);
      await fini; ranger();
      if (jete) return;
      $("micro").setAttribute("aria-pressed", "false"); attente($("micro"), true); infoGen("J'écris ce que tu as dit…");
      const blob = new Blob(bouts, { type: rec.mimeType || type || "audio/webm" }), dit = await transcrire(await enBase64(blob), blob.type.split(";")[0]);
      if (jete) return;
      finEcoute();
      if (!dit) return infoGen(mesure && !entendu ? "Le micro est ouvert mais je n'entends rien. Coupe tes écouteurs Bluetooth, ou utilise le micro de ton clavier." : "Je n'ai pas compris. Appuie sur le micro et réessaie.", true);
      $("envie").value = [$("envie").value.trim(), dit].filter(Boolean).join(" ").slice(0, 300);
      const m = PD.dureeDite(dit);
      if (m) { S.gen.minutes = m; voirMinutes(); garder(); }
      infoGen("Vérifie ta demande, puis appuie sur Créer.");
    } catch (e) {
      clearTimeout(patience); ranger(); if (jete) return;
      finEcoute();
      const etat = await navigator.permissions.query({ name: "microphone" }).then((p) => p.state, () => "?");
      const CLAVIER = " En attendant, touche la case de texte et utilise le micro de ton clavier.";
      infoGen(e instanceof Souci ? e.message
        : e.name === "NotAllowedError" && (/system/i.test(e.message) || etat === "granted") ? "Android empêche Chrome d'utiliser le micro. Va dans Paramètres du téléphone, Applications, Chrome, Autorisations, Micro, puis choisis Autoriser." + CLAVIER
        : e.name === "NotAllowedError" ? "Le micro est bloqué pour ce site. Dans Chrome : menu ⋮, Paramètres, Paramètres des sites, Micro, puis autorise sattaley.github.io.".replace("sattaley.github.io", location.host) + CLAVIER
        : e.name === "NotFoundError" ? "Aucun micro trouvé." + CLAVIER
        : e.name === "NotReadableError" ? "Le micro est déjà utilisé par une autre appli. Ferme-la et réessaie." + CLAVIER
        : "Le micro n'a pas démarré." + CLAVIER, true);
      if (!(e instanceof Souci)) $("voixInfo").textContent += " (code : " + e.name + ", " + etat + ")";
    }
  }
  $("micro").onclick = ecouterVoix;
  $("parler").onclick = () => {
    ouvrirGen(true);
    if ($("d-gen").open) { if (!ecoute) ecouterVoix(); }
    else $("clesInfo").textContent = "Pour demander à la voix, il faut d'abord ta clé Gemini.";
  };
  $("d-gen").addEventListener("close", taire);

  async function creer(envie, id, eviter) {
    if (occupe) return;
    envie = envie.trim();
    if (!envie) { $("genInfo").textContent = "Écris un style, un artiste ou un moment."; return $("envie").focus(); }
    occupe = true; attente($("creer"), true);
    const dire = (s) => { $("genInfo").textContent = s; if (!$("d-gen").open) toast(s); };
    try {
      dire("Choix des titres...");
      const cible = S.gen.minutes * 60, r = await demander(PD.consigne({ envie, minutes: S.gen.minutes, eviter }));
      let l = [], limite = false, absents = 0;
      if (APERCU || !cles.y) l = r.titres.slice(0, Math.round(cible / PD.DUREE_INCONNUE));
      else for (let k = 0; k < r.titres.length && PD.total(l) < cible - 90; k += 4) {
        // Par petits groupes : on s'arrête dès que la durée est atteinte, pour économiser les recherches.
        dire("Recherche sur YouTube : " + l.length + " trouvés...");
        const voulus = r.titres.slice(k, k + Math.min(4, Math.max(1, Math.ceil((cible - PD.total(l)) / PD.DUREE_INCONNUE))));
        const res = await Promise.allSettled(voulus.map((t) => (limite ? Promise.reject({ quota: true }) : trouver(t))));
        k -= 4 - voulus.length;
        res.forEach((x, i) => {
          if (x.status === "fulfilled") { if (!x.value) absents++; else if (!l.some((t) => t.u === x.value.u)) l.push(x.value); }
          else if (x.reason.quota) { limite = true; l.push(voulus[i]); }
          else throw x.reason;
        });
      }
      if (!l.length) throw new Souci("Aucun de ces titres n'est sur YouTube. Essaie de le dire autrement.");
      const p = S.playlists.find((x) => x.id === id);
      if (p) { p.l = copies(l); p.n = r.nom; tout(); } else { id = neufId(); S.playlists.unshift({ id, n: r.nom, envie, l: copies(l) }); }
      if ($("d-gen").open) $("d-gen").close();
      if (!p) ouvrir(id);
      $("envie").value = "";
      toast(limite ? "Limite YouTube du jour atteinte : certains titres s'ouvriront sur YouTube." : absents ? "Playlist créée. " + nb(absents) + (absents > 1 ? " introuvables, retirés." : " introuvable, retiré.") : "Playlist créée.", "Autre essai", () => creer(envie, id, [...(eviter || []), ...r.titres.map((t) => t.a + " - " + t.t)]));
    } catch (e) {
      dire(e instanceof Souci ? e.message : "Quelque chose a raté. Réessaie.");
      if (!(e instanceof Souci)) console.error(e);
    } finally { occupe = false; attente($("creer"), false); }
  }
  $("creer").onclick = () => { taire(); creer($("envie").value); };

  /* ---------- Ajouter ---------- */

  async function infos(cle) {
    if (cle.startsWith("yt:") && cles.y && !APERCU) {
      try { const v = (await details([cle.slice(3)]))[cle.slice(3)]; return v ? { t: v.t, a: v.a, d: v.d, v: jour() } : { absent: true }; } catch { return null; }
    }
    const site = cle.startsWith("yt:") ? "https://www.youtube.com/oembed" : "https://soundcloud.com/oembed", stop = new AbortController(), m = setTimeout(() => stop.abort(), 8000);
    try {
      const r = await fetch(site + "?format=json&url=" + encodeURIComponent(PD.versUrl({ u: cle, a: "", t: "" })), { signal: stop.signal });
      if (r.status === 404 || r.status === 403) return { absent: true };
      if (!r.ok) return null;
      const o = await r.json();
      if (cle.startsWith("yt:")) return PD.lireNomVideo(o.title, o.author_name);
      const src = decodeURIComponent((String(o.html).match(/[?&]url=([^&"]+)/) || [])[1] || "");
      if (/\/playlists\//.test(src)) return { set: true };
      const a = String(o.author_name || ""), fin = " by " + a;
      let t = String(o.title || "");
      if (a && t.endsWith(fin)) t = t.slice(0, -fin.length);
      return { t, a, p: o.thumbnail_url, i: (src.match(/tracks[/:](?:soundcloud:tracks:)?(\d+)/) || [])[1] || "" };
    } catch { return null; }
    finally { clearTimeout(m); }
  }

  // Importe une playlist YouTube publique (200 titres au plus) sans utiliser de recherche.
  async function importer(liste) {
    if (APERCU || !cles.y) { toast(APERCU ? "L'import marche dans l'appli en ligne." : "Il faut une clé YouTube pour importer une playlist (bouton Clés Google)."); return false; }
    try {
      const info = (await yt("playlists", { part: "snippet", id: liste })).items || [];
      const ids = []; let page = "";
      do { const r = await yt("playlistItems", { part: "contentDetails", playlistId: liste, maxResults: "50", ...(page ? { pageToken: page } : {}) }); for (const x of r.items || []) ids.push(x.contentDetails.videoId); page = r.nextPageToken || ""; } while (page && ids.length < 200);
      const d = await details([...new Set(ids)].slice(0, 200)), l = [...new Set(ids)].filter((i) => d[i] && d[i].ok).map((i) => PD.nettoyer({ u: "yt:" + i, t: d[i].t, a: d[i].a, d: d[i].d, v: jour() })).filter(Boolean);
      if (!l.length) return toast("Cette playlist est vide ou privée."), false;
      document.querySelectorAll("dialog[open]").forEach((x) => x.close());
      const id = neufId(); S.playlists.unshift({ id, n: info[0] ? String(info[0].snippet.title).slice(0, 80) : "Playlist YouTube", l }); ouvrir(id); toast(nb(l.length) + " importés.");
      return true;
    } catch (e) { toast(e.code === 404 ? "Cette playlist est privée ou n'existe plus." : e.message); return false; }
  }

  // Ajoute un lien à mes titres, et à la playlist p si elle est donnée. Renvoie true si c'est fait.
  async function ajouter(texte, p) {
    const code = PD.trouverCode(texte);
    if (code) return recevoir(code);
    const { cle, listeYT, erreur } = PD.lireLien(texte);
    if (erreur) return toast(erreur), false;
    if (listeYT) return importer(listeYT);
    let t = S.biblio.find((x) => x.u === cle);
    const connu = !!t;
    if (!t) {
      const o = await infos(cle);
      if (o && o.absent) return toast("Ce titre est introuvable ou privé."), false;
      if (o && o.set) return toast("Les playlists SoundCloud ne s'importent pas encore. Ajoute les titres un par un."), false;
      t = PD.nettoyer({ u: cle, ...(o || {}) });
      const meme = t.i && S.biblio.find((x) => x.i === t.i);
      if (meme) t = meme; else S.biblio.push(t);
      if (!o) setTimeout(() => toast(APERCU ? "Dans l'aperçu, le nom vient du lien. En ligne, l'appli trouve le vrai." : "Ajouté sans son vrai nom : le site n'a pas répondu."), 0);
    }
    if (p) { if (!p.l.some((x) => x.u === t.u)) p.l.push({ ...t }); }
    tout(); toast(p ? "Ajouté à la playlist." : connu ? "Tu as déjà ce titre." : "Titre ajouté.");
    return true;
  }
  document.querySelectorAll("form[data-ajout]").forEach((f) => (f.onsubmit = async (e) => {
    e.preventDefault();
    const champ = f.querySelector("input"), b = f.querySelector("button"), v = champ.value.trim();
    if (!v) return;
    attente(b, true);
    const ok = await ajouter(v, f.closest("#d-ajout") ? cour() : null);
    attente(b, false); if (ok) champ.value = "";
  }));

  async function recevoir(code) {
    let r;
    try { r = await PD.decoder(code); } catch { toast("Ce lien de playlist est incomplet ou abîmé."); return false; }
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
    if (r.type === "sauvegarde") {
      avecRetour("Sauvegarde restaurée.", () => {
        for (const t of r.biblio) if (!S.biblio.some((b) => b.u === t.u)) S.biblio.push(t);
        for (const p of r.playlists) if (!S.playlists.some((q) => q.n === p.n && q.l.length === p.l.length)) S.playlists.push({ id: neufId(), ...p });
      });
      return true;
    }
    const deja = S.playlists.find((p) => p.n === r.n && p.l.map((t) => t.u).join() === r.l.map((t) => t.u).join()), id = deja ? deja.id : neufId();
    if (!deja) S.playlists.unshift({ id, n: r.n, l: r.l });
    ouvrir(id); toast(deja ? "Tu as déjà cette playlist." : "Playlist reçue.");
    return true;
  }

  /* ---------- Options d'un titre ---------- */

  let fiche = null; // { u, src }
  function ouvrirFiche(u, src) {
    const t = (src === "P" ? cour().l : S.biblio).find((x) => x.u === u); if (!t) return;
    fiche = { u, src };
    $("ficheT").textContent = t.t; $("ficheA").textContent = t.a || "Artiste inconnu";
    const q = PD.recherche(t), sc = PD.genre(t) === "sc";
    $("liens").innerHTML = [["YouTube", sc ? "https://www.youtube.com/results?search_query=" + q : PD.versUrl(t)], ["SoundCloud", sc ? PD.versUrl(t) : "https://soundcloud.com/search?q=" + q], ["Spotify", "https://open.spotify.com/search/" + q], ["Deezer", "https://www.deezer.com/search/" + q]].map(([n, h]) => `<a target="_blank" rel="noopener" href="${esc(h)}">${n}</a>`).join("");
    const aMoi = S.biblio.some((x) => x.u === u);
    $("ficheActes").innerHTML = src === "P" ? '<button data-acte="haut">Monter</button><button data-acte="bas">Descendre</button><button data-acte="oter">Retirer</button>' + (aMoi ? "" : '<button data-acte="garder">Garder</button>') : '<button data-acte="suppr">Supprimer</button>';
    $("d-titre").showModal();
  }
  function acte(a) {
    const p = cour(), l = p ? p.l : [], k = l.findIndex((t) => t.u === fiche.u);
    if (a === "haut" || a === "bas") { const j = k + (a === "haut" ? -1 : 1); if (l[j]) { [l[k], l[j]] = [l[j], l[k]]; tout(); toast("Place " + (j + 1) + " sur " + l.length + "."); } return; }
    $("d-titre").close();
    if (a === "oter") avecRetour("Titre retiré.", () => l.splice(k, 1));
    if (a === "suppr") avecRetour("Titre supprimé.", () => (S.biblio = S.biblio.filter((t) => t.u !== fiche.u)));
    if (a === "garder") { S.biblio.push({ ...l[k] }); tout(); toast("Ajouté à tes titres."); }
  }

  /* ---------- Partager ---------- */

  function montrerCode(titre, info, txt, qr) {
    $("partT").textContent = titre; $("partInfo").textContent = info; $("code").value = txt;
    $("qr").hidden = !qr; $("envoyer").hidden = !(qr !== null && EN_LIGNE && navigator.share);
    if (qr) { const q = qrcode(0, "L"); q.addData(txt, "Byte"); q.make(); $("qr").innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
    $("d-part").showModal();
  }
  $("partager").onclick = async () => {
    const p = cour(), c = await PD.coderPlaylist({ n: p.n || "Sans nom", l: p.l });
    if (EN_LIGNE) { const u = location.origin + location.pathname.replace(/index\.html$/, "") + "#p=" + c; montrerCode("Partager", "Ton ami ouvre ce lien, sans compte.", u, u.length <= 1100); }
    else montrerCode("Partager", "Une fois l'appli en ligne, ce sera un lien. Pour l'instant c'est un code, à coller dans Mes titres sur un autre appareil.", "PD" + c, false);
  };
  $("copieTout").onclick = async () => montrerCode("Sauvegarde", "Garde ce code dans une note. Colle-le dans Mes titres pour tout retrouver.", "PD" + (await PD.coderSauvegarde(S)), null);
  $("copier").onclick = async () => {
    try { await navigator.clipboard.writeText($("code").value); $("d-part").close(); toast("Copié."); }
    catch { $("code").focus(); $("code").select(); toast("Le texte est sélectionné : copie-le à la main."); }
  };
  $("envoyer").onclick = () => navigator.share({ title: cour().n, url: $("code").value }).catch(() => {});

  /* ---------- Lecteurs officiels SoundCloud et YouTube ---------- */

  let widget = null, lecteurYT = null, echecs = 0;
  const scripts = {};
  const script = (src) => (scripts[src] = scripts[src] || new Promise((ok, non) => {
    const s = document.createElement("script");
    s.src = src; s.onload = ok; s.onerror = () => { delete scripts[src]; s.remove(); non(); };
    document.head.append(s);
  }));
  const apiYT = () => new Promise((ok, non) => {
    if (window.YT && YT.Player) return ok();
    const avant = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (avant) avant(); ok(); };
    script("https://www.youtube.com/iframe_api").catch(non);
  });
  const suite = () => jouer(joue.l, joue.k + 1);
  function rate() {
    if (++echecs >= 3) return toast("Plusieurs titres ne passent pas : vérifie ta connexion.");
    toast("Titre illisible ici, je passe au suivant."); suite();
  }
  const source = (t) => encodeURIComponent(t.i ? "https://api.soundcloud.com/tracks/" + t.i : PD.versUrl(t));

  let demande = 0;
  async function jouer(l, k) {
    if (!l[k]) return arreter();
    const moi = ++demande;
    Object.assign(joue, { l, k });
    let t = l[k];
    $("lecteur").hidden = false; $("enCours").textContent = t.t + (t.a ? ", " + t.a : "");
    // Titre connu de nom seulement : on le cherche maintenant si on peut, sinon on donne le lien.
    if (PD.genre(t) === "yq" && cles.y && !APERCU && reste()) {
      try {
        const r = await trouver(t); if (moi !== demande) return;
        if (r) { modifier(t.u, { u: r.u, d: r.d, v: r.v }); Object.assign(t, r); }
      } catch { /* on garde le lien */ }
    }
    const g = PD.genre(t), lienSeul = APERCU || g === "yq";
    $("ouvrirSC").hidden = !lienSeul; $("ouvrirSC").href = PD.versUrl(t);
    $("ouvrirSC").textContent = "Écouter sur " + (g === "sc" ? "SoundCloud" : "YouTube");
    if (g !== "sc" || lienSeul) { widget = null; $("cadre").replaceChildren(); }
    if (g !== "yt" || lienSeul) { if (lecteurYT) lecteurYT.destroy(); lecteurYT = null; $("cadreYT").replaceChildren(); }
    tout();
    if (lienSeul) return;
    if (g === "yt") return jouerYT(t);
    if (widget) return void widget.load(source(t), { auto_play: true, show_artwork: true });
    // Le cadre est créé pendant le clic, sinon le téléphone refuse la lecture automatique.
    const f = document.createElement("iframe");
    f.allow = "autoplay; encrypted-media"; f.title = "Lecteur SoundCloud";
    f.src = "https://w.soundcloud.com/player/?url=" + source(t) + "&auto_play=true&show_artwork=true";
    $("cadre").replaceChildren(f);
    script("https://w.soundcloud.com/player/api.js").then(() => {
      if (!f.isConnected || widget) return;
      widget = SC.Widget(f);
      const E = SC.Widget.Events;
      widget.bind(E.PLAY, () => { echecs = 0; widget.getCurrentSound(apprendre); });
      widget.bind(E.FINISH, suite);
      widget.bind(E.ERROR, rate);
    }).catch(() => toast("Lecteur SoundCloud injoignable."));
  }
  async function jouerYT(t) {
    const id = t.u.slice(3);
    if (lecteurYT && lecteurYT.loadVideoById) return void lecteurYT.loadVideoById(id);
    try { await apiYT(); } catch { return toast("Lecteur YouTube injoignable."); }
    if (enLecture() !== t || lecteurYT) return;
    const cible = document.createElement("div"); $("cadreYT").replaceChildren(cible);
    lecteurYT = new YT.Player(cible, {
      width: "100%", height: "200", videoId: id, playerVars: { autoplay: 1, playsinline: 1, rel: 0, ...(location.origin.startsWith("http") ? { origin: location.origin } : {}) },
      events: { onReady: (e) => e.target.playVideo(), onStateChange: (e) => { if (e.data === 1) echecs = 0; if (e.data === 0) suite(); }, onError: rate },
    });
  }
  // À la première écoute, on récupère la vraie durée, la pochette et les infos manquantes.
  function apprendre(s) {
    const t = enLecture();
    if (!s || !t || PD.genre(t) !== "sc" || (t.i && s.id && String(s.id) !== t.i)) return;
    const ch = {}, d = Math.round((s.full_duration || s.duration || 0) / 1000);
    if (d && !t.d) ch.d = d;
    if (!t.i && /^\d+$/.test(String(s.id))) ch.i = String(s.id);
    if (!t.a && s.user) { ch.a = String(s.user.username).slice(0, 120); ch.t = String(s.title).slice(0, 160); }
    if (!t.p && s.artwork_url) { const p = PD.nettoyer({ u: t.u, p: s.artwork_url }).p; if (p) ch.p = p; }
    if (Object.keys(ch).length) { modifier(t.u, ch); Object.assign(t, ch); tout(); }
  }
  function arreter() { demande++; widget = null; if (lecteurYT) lecteurYT.destroy(); lecteurYT = null; $("cadreYT").replaceChildren(); joue.l = []; joue.k = -1; $("cadre").replaceChildren(); $("lecteur").hidden = true; tout(); }
  $("suiv").onclick = () => jouer(joue.l, joue.k + 1);
  $("prec").onclick = () => jouer(joue.l, Math.max(0, joue.k - 1));
  $("stop").onclick = arreter;

  /* ---------- Animations des boutons ---------- */

  // Au toucher : on note où est le doigt, puis on relâche après un court instant pour que l'effet se voie même sur un tap rapide.
  document.addEventListener("pointerdown", (e) => {
    const b = e.target.closest("button,#liens a,#ouvrirSC"); if (!b || b.disabled || e.button) return;
    const r = b.getBoundingClientRect(), debut = performance.now();
    b.style.setProperty("--x", e.clientX - r.left + "px"); b.style.setProperty("--y", e.clientY - r.top + "px");
    b.classList.add("appui");
    const fin = (ev) => {
      for (const n of ["pointerup", "pointercancel"]) removeEventListener(n, fin, true);
      setTimeout(() => b.classList.remove("appui"), ev.type === "pointercancel" ? 0 : Math.max(0, 130 - (performance.now() - debut)));
    };
    for (const n of ["pointerup", "pointercancel"]) addEventListener(n, fin, true);
  });

  // La pastille qui glisse derrière le choix actif.
  function glisser(boite, net) {
    const b = boite.querySelector("[aria-current=page],[aria-pressed=true]"); if (!b || !b.offsetWidth) return;
    let p = boite.querySelector(".glisse");
    if (!p) { p = document.createElement("span"); p.className = "glisse"; p.setAttribute("aria-hidden", "true"); boite.prepend(p); net = true; }
    if (net) p.style.transition = "none";
    Object.assign(p.style, { width: b.offsetWidth + "px", height: b.offsetHeight + "px", transform: `translate(${b.offsetLeft}px,${b.offsetTop}px)` });
    if (net) { p.offsetWidth; p.style.transition = ""; }
  }
  const boites = [document.querySelector("nav"), $("minutes")], suiviTaille = new ResizeObserver((l) => l.forEach((x) => glisser(x.target, true)));
  boites.forEach((b) => suiviTaille.observe(b));
  const attente = (b, oui) => { b.disabled = oui; b.setAttribute("aria-busy", oui); };

  /* ---------- Clics ---------- */

  document.addEventListener("click", (e) => {
    if (e.target.tagName === "DIALOG") return e.target.close(); // clic à côté de la fenêtre
    const b = e.target.closest("button"); if (!b) return;
    const d = b.dataset;
    if (d.v) aller(d.v);
    else if (d.jouer) jouer(copies(d.src === "P" ? cour().l : biblioVue()), +d.jouer);
    else if (d.fiche) ouvrirFiche(d.fiche, d.src);
    else if (d.ouvrir) ouvrir(d.ouvrir);
    else if (d.min) { S.gen.minutes = +d.min; voirMinutes(); garder(); }
    else if (d.acte) acte(d.acte);
    else if (d.mettre) { cour().l.push({ ...S.biblio.find((t) => t.u === d.mettre) }); tout(); toast("Ajouté à la playlist."); }
    else if ("ferme" in d) b.closest("dialog").close();
  });
  $("nouvelle").onclick = () => { const id = neufId(); S.playlists.unshift({ id, n: "Nouvelle playlist", l: [] }); ouvrir(id); };
  $("retour").onclick = () => aller("accueil");
  $("nomP").oninput = (e) => { cour().n = e.target.value; garder(); };
  $("nomP").onchange = () => { if (!cour().n.trim()) cour().n = "Sans nom"; tout(); };
  $("nomP").onkeydown = (e) => { if (e.key === "Enter") e.target.blur(); };
  $("ecouter").onclick = () => jouer(copies(cour().l), 0);
  $("ajouterP").onclick = () => $("d-ajout").showModal();
  $("supprP").onclick = () => { const id = ouverte; avecRetour("Playlist supprimée.", () => (S.playlists = S.playlists.filter((p) => p.id !== id))); aller("accueil"); };
  document.querySelectorAll("dialog").forEach((d) => d.addEventListener("close", () => { document.body.append($("toast")); }));
  new ResizeObserver(() => document.body.style.setProperty("--bas", $("bas").offsetHeight + "px")).observe($("bas"));

  /* ---------- Démarrage ---------- */

  async function lireAdresse() {
    const code = PD.trouverCode(location.hash); if (!code) return;
    history.replaceState(null, "", location.pathname);
    await recevoir(code);
  }
  addEventListener("hashchange", lireAdresse);
  tout(); aller("accueil"); lireAdresse(); reverifier();

  // Android : « Partager » depuis l'appli SoundCloud vers Passe-disque installé.
  const recu = new URLSearchParams(location.search), txt = [recu.get("url"), recu.get("text"), recu.get("title")].filter(Boolean).join(" ");
  if (txt && !APERCU) { history.replaceState(null, "", location.pathname); aller("titres"); ajouter(txt); }

  if (EN_LIGNE && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
