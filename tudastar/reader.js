const page = document.getElementById("reader-page");
const toc = document.getElementById("toc");
const input = document.getElementById("search-input");
const searchResults = document.getElementById("search-results");
const clearSearch = document.getElementById("clear-search");
let totalChapters = 0;
let book = [];
let currentIndex = 0;
let currentSectionId = "";
let searchTimer;

function normalize(value) {
  return value.toLocaleLowerCase("hu").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}
function escapeAttr(value) {
  return String(value).replace(/[&"<>']/g, function(c) {
    return {"&":"&amp;","\"":"&quot;","<":"&lt;",">":"&gt;","'":"&#39;"}[c];
  });
}
function getLocation() {
  let value; try { value = decodeURIComponent(location.hash.slice(1)); } catch { value = ""; }
  const pieces = value.split("/");
  return {chapterId:pieces[0],sectionId:pieces[1] || ""};
}
function locationHash(chapter, sectionId) {
  return "#" + encodeURIComponent(chapter.id) + (sectionId ? "/" + encodeURIComponent(sectionId) : "");
}
function setLast(chapter, sectionId) {
  localStorage.setItem("km-book-reader-last", JSON.stringify({chapterId:chapter.id,sectionId:sectionId || ""}));
  document.getElementById("resume-button").hidden = false;
}
function getSaved(key) {
  try { return JSON.parse(localStorage.getItem(key) || "null"); }
  catch { return null; }
}
function pathLabel(chapter, section) {
  const number = chapter.number ? chapter.number + ". fejezet" : chapter.title;
  return chapter.part + " · " + number + (section ? " · " + section.title : "");
}
function buildToc() {
  toc.replaceChildren();
  const groups = [];
  book.forEach(function(chapter) {
    let group = groups.find(function(g) { return g.name === chapter.part; });
    if (!group) { group = {name:chapter.part,chapters:[]}; groups.push(group); }
    group.chapters.push(chapter);
  });
  groups.forEach(function(group) {
    const section = document.createElement("section");
    section.className = "toc-group";
    const heading = document.createElement("button");
    heading.type = "button"; heading.className = "toc-part";
    heading.innerHTML = "<span>" + escapeAttr(group.name) + "</span><span class=\"part-count\">" +
      (group.chapters.filter(function(c) { return c.number; }).length || "") + "</span>";
    const items = document.createElement("div"); items.className = "toc-items";
    group.chapters.forEach(function(chapter) {
      const row = document.createElement("div"); row.className = "toc-row"; row.dataset.chapter = chapter.id;
      const main = document.createElement("div"); main.className = "toc-row-main";
      const open = document.createElement("button"); open.type = "button"; open.className = "toc-open";
      const number = chapter.number ? "<span class=\"toc-number\">" + String(chapter.number).padStart(2,"0") + "</span>" : "";
      open.innerHTML = number + "<span class=\"toc-title\">" + escapeAttr(chapter.title) + "</span>";
      open.addEventListener("click",function() { navigate(chapter.id,"",true); });
      const toggle = document.createElement("button"); toggle.type = "button"; toggle.className = "toc-toggle";
      toggle.textContent = "⌄"; toggle.setAttribute("aria-label","Alfejezetek megjelenítése"); toggle.setAttribute("aria-expanded","false");
      toggle.addEventListener("click",function() {
        const expanded = row.classList.toggle("is-expanded");
        toggle.textContent = expanded ? "⌃" : "⌄";
        toggle.setAttribute("aria-expanded",String(expanded));
      });
      main.append(open,toggle); row.append(main);
      const sub = document.createElement("div"); sub.className = "toc-sections";
      chapter.sections.forEach(function(item) {
        const link = document.createElement("button"); link.type = "button"; link.className = "toc-section-link";
        link.textContent = item.title; link.dataset.section = item.id;
        link.addEventListener("click",function() { navigate(chapter.id,item.id,true); });
        sub.append(link);
      });
      row.append(sub); items.append(row);
    });
    heading.addEventListener("click",function() { items.hidden = !items.hidden; });
    section.append(heading,items); toc.append(section);
  });
}
function updateToc(chapter, sectionId) {
  document.querySelectorAll(".toc-row").forEach(function(row) {
    const active = row.dataset.chapter === chapter.id;
    row.classList.toggle("is-current",active);
    row.classList.toggle("is-expanded",active);
    row.querySelectorAll(".toc-section-link").forEach(function(link) {
      link.classList.toggle("is-current",link.dataset.section === sectionId);
    });
    const toggle = row.querySelector(".toc-toggle");
    if (toggle) { toggle.textContent = active ? "⌃" : "⌄"; toggle.setAttribute("aria-expanded",String(active)); }
  });
  toc.querySelectorAll(".toc-group").forEach(function(group) {
    const name = group.querySelector(".toc-part span").textContent;
    group.querySelector(".toc-items").hidden = name !== chapter.part;
  });
  const index = book.indexOf(chapter);
  const done = book.slice(0,index).filter(function(c) { return c.number; }).length + (chapter.number ? 1 : 0);
  const percent = Math.round(done / totalChapters * 100);
  document.getElementById("progress-fill").style.width = percent + "%";
  document.getElementById("progress-copy").textContent = chapter.number ?
    done + " / " + totalChapters + " fejezet · " + percent + "%" : chapter.part;
}
function renderChapter(chapter, sectionId) {
  const index = book.indexOf(chapter); currentIndex = index; currentSectionId = sectionId || "";
  const previous = book[index-1], next = book[index+1];
  const chapterNo = chapter.number ? String(chapter.number).padStart(2,"0") + " / " + totalChapters : "KÖNYV ELEJE";
  const chapterIntro = chapter.number ? "A fejezet témáinak áttekintése és teljes szövege." :
    (chapter.part === "Függelék" ? "A kötet forrásai és ellenőrzési megjegyzései." : "A kötet bevezetője és használati útmutatója.");
  const figure = chapter.illustration ?
    "<figure class=\"chapter-figure-wrap\"><img class=\"chapter-figure\" src=\"" + escapeAttr(chapter.illustration) +
    "\" alt=\"" + escapeAttr(chapter.illustrationAlt || chapter.title) + "\" loading=\"lazy\"><figcaption class=\"figure-caption\">" +
    escapeAttr(chapter.illustrationCaption || "Szakmai szemléltető ábra.") + "</figcaption></figure>" : "";
  const links = chapter.sections.map(function(s) {
    return "<button type=\"button\" data-jump=\"" + escapeAttr(s.id) + "\">" + escapeAttr(s.title) + "</button>";
  }).join("");
  const sections = chapter.sections.map(function(s) {
    return "<section class=\"book-section\" id=\"" + escapeAttr(s.id) + "\" data-section-id=\"" +
      escapeAttr(s.id) + "\">" + s.html + "</section>";
  }).join("");
  const previousLabel = previous ? (previous.number ? previous.number + ". fejezet" : previous.title) : "A könyv eleje";
  const nextLabel = next ? (next.number ? next.number + ". fejezet" : next.title) : "A könyv vége";
  page.innerHTML = "<div class=\"page-card\">" +
    "<div class=\"page-topline\"><span>" + escapeAttr(chapterNo) + "</span><div class=\"page-toolbar\">" +
    "<button type=\"button\" id=\"page-bookmark\">☆ Könyvjelző</button><button type=\"button\" id=\"page-top\">↑ Fejezet eleje</button></div></div>" +
    "<header class=\"chapter-heading\"><span class=\"part-label\">" + escapeAttr(chapter.part) + "</span>" +
    (chapter.number ? "<span class=\"chapter-number\">" + chapter.number + ". FEJEZET</span>" : "") +
    "<h1>" + escapeAttr(chapter.title) + "</h1><p class=\"chapter-subtitle\">" + chapterIntro + "</p></header>" +
    figure + "<section class=\"chapter-index\"><h2>Ugrás az alfejezethez</h2><div class=\"chapter-index-links\">" + links + "</div></section>" +
    "<div class=\"book-content\">" + (sections || "<p class=\"empty-chapter\">Ehhez a részhez nem található szöveg.</p>") + "</div>" +
    "<nav class=\"chapter-nav\" aria-label=\"Előző vagy következő fejezet\">" +
    "<button type=\"button\" id=\"previous-chapter\"" + (previous ? "" : " disabled") + ">← " + escapeAttr(previousLabel) + "</button>" +
    "<button type=\"button\" id=\"next-chapter\"" + (next ? "" : " disabled") + ">" + escapeAttr(nextLabel) + " →</button></nav></div>";
  // A teljes méretű vektoros rajz új lapon nyílik meg, így telefonon is nagyítható.
  page.querySelectorAll(".book-content img, .chapter-figure").forEach(function(img) {
    const description = (img.alt || "Szakmai ábra").trim();
    const fullSize = img.getAttribute("src").replace(/\.png(?=([?#]|$))/i, ".svg");
    const link = document.createElement("a");
    link.className = "figure-open-link";
    link.href = fullSize;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "↗ Ábra nagy méretben megnyitása";
    link.setAttribute("aria-label", "Nagy méretben megnyitás: " + description);
    link.title = "A megnyíló rajz a böngészőben tovább nagyítható";
    let after = img;
    if (!img.classList.contains("chapter-figure")) {
      const caption = document.createElement("span");
      caption.className = "inline-figure-caption";
      caption.textContent = description;
      img.insertAdjacentElement("afterend", caption);
      after = caption;
    } else {
      after = img.closest(".chapter-figure-wrap").querySelector(".figure-caption") || img;
    }
    after.insertAdjacentElement("afterend", link);
  });
  page.querySelectorAll("a[href^='http']").forEach(function(a) {
    a.target = "_blank"; a.rel = "noopener noreferrer";
  });
  page.querySelectorAll("[data-jump]").forEach(function(button) {
    button.addEventListener("click",function() { goToSection(button.dataset.jump,true); });
  });
  page.querySelector("#previous-chapter").addEventListener("click",function() { if (previous) navigate(previous.id,"",true); });
  page.querySelector("#next-chapter").addEventListener("click",function() { if (next) navigate(next.id,"",true); });
  page.querySelector("#page-top").addEventListener("click",function() { window.scrollTo({top:0,behavior:"smooth"}); });
  page.querySelector("#page-bookmark").addEventListener("click",toggleBookmark);
  updateToc(chapter,sectionId); updateBookmarkLabel(); setLast(chapter,sectionId);
  document.title = chapter.title + " – Kőművesmester";
  if (sectionId) requestAnimationFrame(function() { requestAnimationFrame(function() { goToSection(sectionId,true,false); }); });
  else window.scrollTo({top:0,behavior:"auto"});
  closeMobileToc();
}
function navigate(chapterId,sectionId,push) {
  const chapter = book.find(function(c) { return c.id === chapterId; }) || book[0];
  if (push) history.pushState({chapterId:chapter.id,sectionId:sectionId || ""},"",locationHash(chapter,sectionId));
  renderChapter(chapter,sectionId || "");
}
function goToSection(sectionId,scroll,updateHistory) {
  currentSectionId = sectionId || "";
  document.querySelectorAll(".toc-section-link").forEach(function(link) {
    link.classList.toggle("is-current",link.dataset.section === sectionId);
  });
  if (scroll && updateHistory !== false && book[currentIndex]) {
    const chapter = book[currentIndex];
    history.pushState({chapterId:chapter.id,sectionId:sectionId},"",locationHash(chapter,sectionId));
    setLast(chapter,sectionId); updateBookmarkLabel();
  }
  if (scroll && sectionId) {
    const element = document.getElementById(sectionId);
    if (element) element.scrollIntoView({behavior:"smooth",block:"start"});
  }
}
function updateBookmarkLabel() {
  const bookmark = getSaved("km-book-reader-bookmark");
  const same = bookmark && bookmark.chapterId === book[currentIndex]?.id && bookmark.sectionId === currentSectionId;
  const label = same ? "★ Könyvjelzőzve" : "☆ Könyvjelző";
  const side = document.getElementById("bookmark-button"); if (side) side.textContent = label;
  const inside = document.getElementById("page-bookmark"); if (inside) inside.textContent = label;
  document.getElementById("open-bookmark").hidden = !bookmark;
}
function toggleBookmark() {
  const key = "km-book-reader-bookmark";
  const existing = getSaved(key);
  const current = {chapterId:book[currentIndex].id,sectionId:currentSectionId};
  if (existing && existing.chapterId === current.chapterId && existing.sectionId === current.sectionId) localStorage.removeItem(key);
  else localStorage.setItem(key,JSON.stringify(current));
  updateBookmarkLabel();
}
function openBookmark() {
  const data = getSaved("km-book-reader-bookmark");
  if (data) navigate(data.chapterId,data.sectionId,true);
}
function resumeLast() {
  const data = getSaved("km-book-reader-last");
  if (data) navigate(data.chapterId,data.sectionId,true);
}
function foldSnippet(text,query) {
  const normalized = normalize(text), needle = normalize(query);
  const at = needle ? normalized.indexOf(needle) : -1;
  const start = at < 0 ? 0 : Math.max(0,at-82);
  const snippet = text.slice(start,start+210).trim();
  return (start > 0 ? "…" : "") + snippet + (start+210 < text.length ? "…" : "");
}
function performSearch(value) {
  const query = value.trim(), needle = normalize(query);
  clearSearch.hidden = !query;
  if (needle.length < 2) { searchResults.hidden = true; searchResults.replaceChildren(); return; }
  const terms = needle.split(" ").filter(function(term) { return term.length >= 2; });
  const found = [];
  book.forEach(function(chapter) {
    chapter.sections.forEach(function(section) {
      const title = normalize(section.title), body = normalize(section.text);
      const keywords = normalize((section.keywords || []).join(" "));
      const searchable = title + " " + keywords + " " + body;
      let score = 0, matched = 0;
      terms.forEach(function(term) {
        const inTitle = title.includes(term), inKeywords = keywords.includes(term), inBody = body.includes(term);
        if (inTitle || inKeywords || inBody) {
          matched++;
          if (inTitle) score += 12;
          if (inKeywords) score += 9;
          if (inBody) score += 3;
        }
      });
      if (matched === terms.length && matched > 0) {
        const exactAt = searchable.indexOf(needle);
        if (title.includes(needle)) score += 10;
        else if (exactAt >= 0) score += 5;
        found.push({chapter:chapter,section:section,score:score});
      }
    });
  });
  found.sort(function(a,b) { return b.score-a.score || book.indexOf(a.chapter)-book.indexOf(b.chapter); });
  searchResults.replaceChildren(); searchResults.hidden = false;
  const heading = document.createElement("div"); heading.className = "results-heading";
  heading.textContent = found.length + " találat a könyvben"; searchResults.append(heading);
  if (!found.length) {
    const empty = document.createElement("div"); empty.className = "no-results";
    empty.textContent = "Nincs találat. Próbálj rövidebb kifejezést, például: Ytong, kerítésalapozás vagy koszorú.";
    searchResults.append(empty); return;
  }
  found.slice(0,30).forEach(function(result) {
    const button = document.createElement("button"); button.type = "button"; button.className = "search-result";
    const title = document.createElement("span"); title.className = "search-result-title"; title.textContent = result.section.title;
    const path = document.createElement("span"); path.className = "search-result-path"; path.textContent = pathLabel(result.chapter,result.section);
    const snippet = document.createElement("span"); snippet.className = "search-result-snippet";
    snippet.textContent = foldSnippet(result.section.text,query);
    button.append(title,path,snippet);
    button.addEventListener("click",function() {
      input.blur(); searchResults.hidden = true; navigate(result.chapter.id,result.section.id,true);
    });
    searchResults.append(button);
  });
  if (found.length > 30) {
    const more = document.createElement("div"); more.className = "no-results";
    more.textContent = "További " + (found.length-30) + " találat van. Pontosítsd a keresést.";
    searchResults.append(more);
  }
}
function closeMobileToc() {
  document.body.classList.remove("body-toc-open");
  document.getElementById("drawer-shade").hidden = true;
  document.getElementById("mobile-toc-button").setAttribute("aria-expanded","false");
}
function openMobileToc() {
  document.body.classList.add("body-toc-open");
  document.getElementById("drawer-shade").hidden = false;
  document.getElementById("mobile-toc-button").setAttribute("aria-expanded","true");
}
async function start() {
  try {
    const response = await fetch("book.json");
    if (!response.ok) throw new Error("HTTP " + response.status);
    book = await response.json();
    totalChapters = book.filter(function(chapter) { return Boolean(chapter.number); }).length;
    buildToc();
    document.getElementById("mobile-toc-button").addEventListener("click",function() {
      document.body.classList.contains("body-toc-open") ? closeMobileToc() : openMobileToc();
    });
    document.getElementById("close-toc").addEventListener("click",closeMobileToc);
    document.getElementById("drawer-shade").addEventListener("click",closeMobileToc);
    document.getElementById("open-bookmark").addEventListener("click",openBookmark);
    document.getElementById("bookmark-button").addEventListener("click",toggleBookmark);
    document.getElementById("resume-button").addEventListener("click",resumeLast);
    document.getElementById("font-up").addEventListener("click",function() {
      document.body.classList.remove("reader-small"); document.body.classList.add("reader-large");
    });
    document.getElementById("font-down").addEventListener("click",function() {
      document.body.classList.remove("reader-large"); document.body.classList.add("reader-small");
    });
    document.getElementById("search-form").addEventListener("submit",function(event) {
      event.preventDefault(); performSearch(input.value); searchResults.querySelector(".search-result")?.focus();
    });
    input.addEventListener("input",function() {
      clearTimeout(searchTimer); searchTimer = setTimeout(function() { performSearch(input.value); },120);
    });
    clearSearch.addEventListener("click",function() { input.value = ""; performSearch(""); input.focus(); });
    document.getElementById("brand-home").addEventListener("click",function(event) {
      event.preventDefault(); navigate("bevezeto","",true);
    });
    document.addEventListener("click",function(event) {
      if (!event.target.closest(".search-wrap")) searchResults.hidden = true;
    });
    document.addEventListener("keydown",function(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault(); input.focus(); input.closest(".search-wrap").classList.add("is-mobile-open");
      }
      if (event.key === "Escape") {
        searchResults.hidden = true; closeMobileToc();
      }
    });
    window.addEventListener("popstate",function() {
      const loc = getLocation(); navigate(loc.chapterId || "bevezeto",loc.sectionId || "",false);
    });
    const loc = getLocation();
    const initial = loc.chapterId ? loc : getSaved("km-book-reader-last");
    const chapter = book.find(function(c) { return c.id === initial?.chapterId; }) || book[0];
    document.getElementById("resume-button").hidden = !getSaved("km-book-reader-last");
    renderChapter(chapter,initial?.sectionId || "");
    if (!location.hash) history.replaceState({chapterId:chapter.id,sectionId:initial?.sectionId || ""},"",locationHash(chapter,initial?.sectionId || ""));
  } catch (error) {
    page.innerHTML = "<div class=\"page-card empty-chapter\"><h1>Nem sikerült betölteni a könyvet</h1>" +
      "<p>Ellenőrizd, hogy az <code>index.html</code> és a <code>book.json</code> ugyanabban a feltöltött mappában van-e.</p>" +
      "<p class=\"technical-error\">" + escapeAttr(error.message) + "</p></div>";
  }
}
start();


